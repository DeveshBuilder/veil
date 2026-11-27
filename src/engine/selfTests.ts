import {
  buildAuditLogJSON,
  formatPartialMask,
  redactText,
} from './piiEngine.ts';
import type { RedactionOptions } from './types.ts';
import { DEFAULT_OPTIONS } from './types.ts';
import {
  computeVerhoeffCheckDigit,
  validateAadhaar,
  validateIPv4,
  validateIPv6,
  validateLuhn,
  validatePAN,
} from './validators.ts';

export interface SelfTestCase {
  name: string;
  passed: boolean;
  details: string;
}

function makeOptions(overrides?: Partial<RedactionOptions>): RedactionOptions {
  return {
    ...DEFAULT_OPTIONS,
    enabledTypes: { ...DEFAULT_OPTIONS.enabledTypes },
    categoryOverrides: { ...DEFAULT_OPTIONS.categoryOverrides },
    ...overrides,
  };
}

export function runSelfTests(): SelfTestCase[] {
  const results: SelfTestCase[] = [];

  const check = (name: string, condition: boolean, details: string) => {
    results.push({ name, passed: condition, details });
  };

  // 1. Luhn valid & invalid
  check(
    'Luhn accepts 4111 1111 1111 1111',
    validateLuhn('4111111111111111') === true,
    'Expected 4111111111111111 to pass Luhn check'
  );
  check(
    'Luhn rejects 1234 5678 9012 3456',
    validateLuhn('1234567890123456') === false,
    'Expected 1234567890123456 to fail Luhn check'
  );

  // 2. IPv4 / IPv6 validation
  check(
    'IPv4 rejects 192.168.1.999',
    validateIPv4('192.168.1.999') === false,
    'Octet 999 > 255 must be rejected'
  );
  check(
    'IPv4 rejects 999.999.999.999',
    validateIPv4('999.999.999.999') === false,
    'Out-of-range octets must be rejected'
  );
  check(
    'IPv6 accepts compressed fe80::1ff:fe23:4567:890a',
    validateIPv6('fe80::1ff:fe23:4567:890a') === true,
    'Compressed IPv6 should validate'
  );
  check(
    'IPv6 rejects timestamp 12:34:56',
    validateIPv6('12:34:56') === false,
    'HH:MM:SS timestamps must not match IPv6'
  );

  // 3. Aadhaar Verhoeff & prefix rules
  const validAadhaar = `23456789012${computeVerhoeffCheckDigit('23456789012')}`;
  const badVerhoeffDigit = String((Number(validAadhaar[11]) + 1) % 10);
  const badAadhaar = `${validAadhaar.slice(0, 11)}${badVerhoeffDigit}`;

  check(
    'Aadhaar rejects numbers starting with 0 or 1',
    !validateAadhaar('012345678901').valid && !validateAadhaar('123456789012').valid,
    'Leading 0 and 1 must fail UIDAI prefix rule'
  );
  check(
    'Aadhaar validates generated Verhoeff number and rejects corrupted digit',
    validateAadhaar(validAadhaar).valid && !validateAadhaar(badAadhaar).valid,
    `Valid=${validAadhaar}, Corrupted=${badAadhaar}`
  );

  // 4. PAN 4th character entity rule
  check(
    'PAN rejects invalid 4th char (ABCDE1234F)',
    validatePAN('ABCDE1234F').valid === false &&
      validatePAN('ABCPK7842M').valid === true,
    'D is not in {P,C,H,A,B,G,J,L,F,T}; P is valid'
  );

  // 5. End-to-end engine false-positive rejection & priority resolution
  const fpRes = redactText(
    'Valid 4111 1111 1111 1111, Fake 1234 5678 9012 3456, BadIP 192.168.1.999, BadAadhaar 0123 4567 8901, BadPAN ABCDE1234F',
    makeOptions()
  );
  check(
    'Engine redacts valid card & counts 4 rejected false positives',
    fpRes.audit.totalEntities === 1 &&
      fpRes.entities[0].type === 'card' &&
      fpRes.audit.rejected.card === 1 &&
      fpRes.audit.rejected.ip === 1 &&
      fpRes.audit.rejected.aadhaar === 1 &&
      fpRes.audit.rejected.pan === 1,
    `Detected=${fpRes.audit.totalEntities}, Rejected=${JSON.stringify(fpRes.audit.rejected)}`
  );

  // 6. Consistent pseudonymization across casing & separators
  const pseudoRes = redactText(
    'Mail1: John@Example.com, Mail2: john@example.com, Card1: 4111-1111-1111-1111, Card2: 4111 1111 1111 1111',
    makeOptions({ globalMode: 'pseudonym' })
  );
  check(
    'Consistent pseudonymization normalizes case & card separators',
    pseudoRes.sanitizedText ===
      'Mail1: EMAIL_01, Mail2: EMAIL_01, Card1: CARD_01, Card2: CARD_01' &&
      pseudoRes.keyMap.length === 2,
    `Output=${pseudoRes.sanitizedText}`
  );

  // 7. Partial masking formats
  check(
    'Partial mask formats match specification',
    formatPartialMask('email', 'john@domain.com') === 'j***@domain.com' &&
      formatPartialMask('card', '4111-1111-1111-1111') === 'XXXX-XXXX-XXXX-1111' &&
      formatPartialMask('pan', 'ABCDE1234Z') === 'ABXXX1234Z' &&
      formatPartialMask('ip', '192.168.1.42') === '192.168.XXX.XXX',
    'Email, Card, PAN, and IPv4 partial masks match spec'
  );

  // 8. CSV structural preservation & zero raw PII in audit JSON
  const csvIn = 'id,email,note\n1,"John@Example.com","Paid 4111-1111-1111-1111"\n';
  const csvOut = redactText(csvIn, makeOptions({ globalMode: 'full' }));
  const auditJson = buildAuditLogJSON(csvOut.audit, makeOptions());
  check(
    'CSV preserves delimiters/quotes and Audit JSON omits raw PII',
    csvOut.sanitizedText ===
      'id,email,note\n1,"[REDACTED_EMAIL]","Paid [REDACTED_CARD]"\n' &&
      !auditJson.includes('John@Example.com') &&
      !auditJson.includes('4111'),
    'Quotes, commas, newlines preserved; audit JSON clean'
  );

  // 9. Aadhaar & phone partial masking
  const spacedAadhaar = `${validAadhaar.slice(0, 4)} ${validAadhaar.slice(4, 8)} ${validAadhaar.slice(8)}`;
  const aadhaarLast4 = validAadhaar.slice(8);
  check(
    'Aadhaar & phone partial masking preserve last 4 digits and country code',
    formatPartialMask('aadhaar', spacedAadhaar) === `XXXX XXXX ${aadhaarLast4}` &&
      formatPartialMask('phone', '+91 9876543210') === '+91 XXXXXX3210',
    'Aadhaar and +91 phone partial masks match expected formats'
  );

  // 10. IPv6 detection & partial masking
  const ipv6Res = redactText(
    'Host fe80::1ff:fe23:4567:890a connected',
    makeOptions({ globalMode: 'partial' })
  );
  check(
    'IPv6 is detected and partially masked',
    ipv6Res.audit.countsByType.ip === 1 &&
      ipv6Res.sanitizedText === 'Host fe80:1ff:XXXX:XXXX connected',
    `IPv6 partial output=${ipv6Res.sanitizedText}`
  );

  // 11. Empty & whitespace-only input handling
  const emptyRes = redactText('', makeOptions());
  const wsRes = redactText('   \n\t  ', makeOptions());
  check(
    'Empty and whitespace-only inputs return clean zero-entity results',
    emptyRes.sanitizedText === '' &&
      emptyRes.audit.totalEntities === 0 &&
      wsRes.sanitizedText === '   \n\t  ' &&
      wsRes.audit.totalEntities === 0,
    'Zero entities and exact input preservation on empty/whitespace'
  );

  return results;
}
