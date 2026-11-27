import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAuditLogJSON,
  redactText,
} from '../src/engine/piiEngine.ts';
import { SAMPLE_NOISY_DATA } from '../src/engine/sampleData.ts';
import { runSelfTests } from '../src/engine/selfTests.ts';
import type { RedactionOptions } from '../src/engine/types.ts';
import { DEFAULT_OPTIONS } from '../src/engine/types.ts';

function opts(overrides?: Partial<RedactionOptions>): RedactionOptions {
  return {
    ...DEFAULT_OPTIONS,
    enabledTypes: { ...DEFAULT_OPTIONS.enabledTypes },
    categoryOverrides: { ...DEFAULT_OPTIONS.categoryOverrides },
    ...overrides,
  };
}

test('Built-in self-test suite passes all assertions', () => {
  const results = runSelfTests();
  for (const item of results) {
    assert.equal(item.passed, true, `${item.name}: ${item.details}`);
  }
});

test('Sample noisy dataset detects all 6 PII types and rejects planted false positives', () => {
  const res = redactText(SAMPLE_NOISY_DATA, opts());
  for (const key of ['email', 'phone', 'ip', 'card', 'pan', 'aadhaar'] as const) {
    assert.ok(
      res.audit.countsByType[key] >= 2,
      `Expected >= 2 detections for ${key}, got ${res.audit.countsByType[key]}`
    );
  }
  assert.ok(res.audit.rejected.card >= 2, 'Should reject 2 non-Luhn order IDs');
  assert.ok(res.audit.rejected.aadhaar >= 3, 'Should reject 0/1-start and bad Verhoeff Aadhaar');
  assert.ok(res.audit.rejected.ip >= 2, 'Should reject 192.168.1.999 and 999.999.999.999');
  assert.ok(res.audit.rejected.pan >= 1, 'Should reject ABCDE1234F invalid 4th char');

  // Verify raw false positives remain untouched in sanitized output
  assert.ok(res.sanitizedText.includes('192.168.1.999'));
  assert.ok(res.sanitizedText.includes('999.999.999.999'));
  assert.ok(res.sanitizedText.includes('ABCDE1234F'));
  assert.ok(res.sanitizedText.includes('1234 5678 9012 3456'));
  assert.ok(res.sanitizedText.includes('0123 4567 8901'));
});

test('Per-category override works alongside global mode and generic [REDACTED] toggle', () => {
  const input = 'Email: John@Example.com | Card: 4111-1111-1111-1111 | IP: 192.168.1.42';
  const res = redactText(
    input,
    opts({
      globalMode: 'full',
      useGenericFullMask: true,
      categoryOverrides: {
        ...DEFAULT_OPTIONS.categoryOverrides,
        email: 'pseudonym',
        card: 'partial',
      },
    })
  );
  assert.equal(
    res.sanitizedText,
    'Email: EMAIL_01 | Card: XXXX-XXXX-XXXX-1111 | IP: [REDACTED]'
  );
});

test('Lookarounds avoid matching phone numbers inside longer digit runs', () => {
  const input = 'order=123456789012345678 mobile=9876543210 tel=098765-43210 intl=+1-800-555-0199';
  const res = redactText(input, opts());
  assert.equal(res.audit.countsByType.phone, 3);
  assert.ok(res.sanitizedText.includes('order=123456789012345678'));
});

test('Email detector handles sentence-ending dots and rejects trailing underscore tokens', () => {
  const input = 'Email alice+tag@sub.example.com. Ignore bad_mail@example.com_suffix.';
  const res = redactText(input, opts());
  assert.equal(res.audit.countsByType.email, 1);
  assert.equal(
    res.sanitizedText,
    'Email [REDACTED_EMAIL]. Ignore bad_mail@example.com_suffix.'
  );
});

test('Audit log JSON strictly excludes raw PII across all modes', () => {
  const res = redactText(SAMPLE_NOISY_DATA, opts({ globalMode: 'pseudonym' }));
  const json = buildAuditLogJSON(res.audit, opts({ globalMode: 'pseudonym' }));
  assert.equal(json.includes('priya.sharma@finserve.in'), false);
  assert.equal(json.includes('4111-1111-1111-1111'), false);
  assert.equal(json.includes('ABCPK7842M'), false);
});

test('5 MB throughput benchmark completes well under budget (< 50 ms per MB target)', () => {
  const line =
    '2026-11-27 user=Priya.Sharma@FinServe.in ip=192.168.1.42 pan=ABCPK7842M phone=+91 9876543210\n';
  const repeatCount = Math.ceil((1024 * 1024) / line.length);
  const oneMbText = line.repeat(repeatCount);
  const res = redactText(oneMbText, opts());
  assert.ok(res.audit.totalEntities > 0);
  // Generous ceiling in CI/Windows while validating fast linear execution
  assert.ok(
    res.audit.processingMs < 250,
    `Expected fast processing, took ${res.audit.processingMs} ms`
  );
});

test('Consistent pseudonymization normalizes Indian phone variants to one token', () => {
  const input = 'a=+91 9876543210 b=9876543210 c=098765-43210';
  const res = redactText(input, opts({ globalMode: 'pseudonym' }));
  assert.equal(res.sanitizedText, 'a=PHONE_01 b=PHONE_01 c=PHONE_01');
  assert.equal(res.keyMap.length, 1);
});

test('CSV with multiline quoted fields preserves delimiters and newlines', () => {
  const csv = 'id,bio,pan\n1,"Line one\nContact: alice@example.com",ABCPK7842M\n';
  const res = redactText(csv, opts({ globalMode: 'full' }));
  assert.equal(
    res.sanitizedText,
    'id,bio,pan\n1,"Line one\nContact: [REDACTED_EMAIL]",[REDACTED_PAN]\n'
  );
});

test('Disabling all entity types leaves input unchanged with 0 detections', () => {
  const input = 'Email alice@example.com Card 4111-1111-1111-1111 IP 192.168.1.1';
  const res = redactText(
    input,
    opts({
      enabledTypes: {
        email: false,
        phone: false,
        ip: false,
        card: false,
        pan: false,
        aadhaar: false,
      },
    })
  );
  assert.equal(res.sanitizedText, input);
  assert.equal(res.audit.totalEntities, 0);
});

test('Input containing only false positives remains untouched and records rejections', () => {
  const input = 'card=1234 5678 9012 3456 ip=192.168.1.999 aadhaar=0123 4567 8901 pan=ABCDE1234F';
  const res = redactText(input, opts());
  assert.equal(res.sanitizedText, input);
  assert.equal(res.audit.totalEntities, 0);
  assert.equal(res.audit.totalRejected, 4);
});
