import { computeVerhoeffCheckDigit } from './validators.ts';

// Precompute Verhoeff-valid 12-digit synthetic Aadhaar values deterministically
const AADHAAR_1_PREFIX = '23456789012';
const AADHAAR_1_DIGITS = `${AADHAAR_1_PREFIX}${computeVerhoeffCheckDigit(AADHAAR_1_PREFIX)}`;
const AADHAAR_1_SPACED = `${AADHAAR_1_DIGITS.slice(0, 4)} ${AADHAAR_1_DIGITS.slice(4, 8)} ${AADHAAR_1_DIGITS.slice(8, 12)}`;

const AADHAAR_2_PREFIX = '54329876123';
const AADHAAR_2_DIGITS = `${AADHAAR_2_PREFIX}${computeVerhoeffCheckDigit(AADHAAR_2_PREFIX)}`;
const AADHAAR_2_SPACED = `${AADHAAR_2_DIGITS.slice(0, 4)} ${AADHAAR_2_DIGITS.slice(4, 8)} ${AADHAAR_2_DIGITS.slice(8, 12)}`;

// Create an explicitly corrupted Verhoeff digit for false-positive testing
const BAD_CHECK_DIGIT = String((Number(AADHAAR_1_DIGITS[11]) + 1) % 10);
const BAD_VERHOEFF_AADHAAR = `${AADHAAR_1_DIGITS.slice(0, 4)} ${AADHAAR_1_DIGITS.slice(4, 8)} ${AADHAAR_1_DIGITS.slice(8, 11)}${BAD_CHECK_DIGIT}`;

export const SAMPLE_EXPORT_ADHAAR_TOKENS = {
  aadhaar1Spaced: AADHAAR_1_SPACED,
  aadhaar1Compact: AADHAAR_1_DIGITS,
  aadhaar2Spaced: AADHAAR_2_SPACED,
  badVerhoeffAadhaar: BAD_VERHOEFF_AADHAAR,
};

export const SAMPLE_NOISY_DATA = `# === SUPPORT ESCALATION LOG (TICKET #INC-48291) ===
[2026-11-27T09:14:22Z] Customer: Priya.Sharma@FinServe.in reported billing retry failure.
[2026-11-27T09:15:08Z] Follow-up reply sent to priya.sharma@finserve.in and alt contact dev+alerts@cloud.finserve.in.
[2026-11-27T09:16:40Z] Callback requested on +91 9876543210 (fallback landline: 098765-43210, US toll-free: +1-800-555-0199).
[2026-11-27T09:17:02Z] Secondary mobile on file: 9876543210 (matches primary India contact).

# === INDIAN KYC VERIFICATION EXPORT ===
Record 01 | Applicant: Aarav Mehta | PAN: ABCDE1234F (Wait—invalid 4th char 'D' rejected!) | Valid PAN: ABCPK7842M
Record 01 | Aadhaar (spaced): ${AADHAAR_1_SPACED} | Aadhaar (contiguous duplicate): ${AADHAAR_1_DIGITS}
Record 02 | Company PAN: AABCC9012K | Secondary Aadhaar: ${AADHAAR_2_SPACED}
False-Positive Check | Invalid Aadhaar (starts with 0): 0123 4567 8901
False-Positive Check | Invalid Aadhaar (starts with 1): 1999 8888 7777
False-Positive Check | Bad Verhoeff checksum: ${BAD_VERHOEFF_AADHAAR}

# === EDGE GATEWAY SERVER LOGS ===
2026-11-27 09:18:11 INFO  auth-proxy src_ip=192.168.1.42 dst_ip=10.24.88.14 latency=12ms
2026-11-27 09:18:14 WARN  ipv6-ingress client=2001:0db8:85a3:0000:0000:8a2e:0370:7334 compressed=fe80::1ff:fe23:4567:890a
2026-11-27 09:18:19 ERROR parser-test malformed_ip=192.168.1.999 bogus_ip=999.999.999.999 release=v2.14.0.9

# === BILLING & SETTLEMENT NOTES ===
Primary card charged: 4111-1111-1111-1111 (Visa test, retry ref without hyphens: 4111 1111 1111 1111)
Backup corporate Amex: 3782-822463-10005 | Merchant settlement card: 4532015112830366
Non-PII Order IDs (must NOT redact via Luhn): ORD-1234 5678 9012 3456, batch_ref=9876-5432-1098-7654`;

export const HERO_PREVIEW_RAW =
  '2026-11-27 KYC: priya.sharma@finserve.in | PAN ABCPK7842M | Card 4111-1111-1111-1111 | +91 9876543210 | IP 192.168.1.42 | Aadhaar ' +
  AADHAAR_1_SPACED +
  ' | alt dev+ops@acme.io';
