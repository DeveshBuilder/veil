/**
 * Pure checksum and format validators for client-side PII detection.
 * Runs synchronously without side effects or network dependencies.
 */

const VERHOEFF_D: readonly (readonly number[])[] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];

const VERHOEFF_P: readonly (readonly number[])[] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

const VERHOEFF_INV: readonly number[] = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9];

export const PAN_ENTITY_LABELS: Record<string, string> = {
  P: 'Individual',
  C: 'Company',
  H: 'HUF',
  A: 'AOP',
  B: 'BOI',
  G: 'Government',
  J: 'Artificial Juridical Person',
  L: 'Local Authority',
  F: 'Firm / LLP',
  T: 'Trust',
};

/**
 * Validates payment card numbers using the Luhn (mod 10) checksum.
 * Rejects non-digit inputs, lengths outside 13..19, and all-zero sequences.
 */
export function validateLuhn(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits)) return false;
  if (/^0+$/.test(digits)) return false;

  let sum = 0;
  let shouldDouble = false;

  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = digits.charCodeAt(i) - 48;
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }

  return sum % 10 === 0;
}

/**
 * Validates an arbitrary digit string using the Verhoeff dihedral group D5 checksum.
 */
export function validateVerhoeff(digits: string): boolean {
  if (!/^\d+$/.test(digits) || digits.length < 2) return false;

  let c = 0;
  for (let i = 0; i < digits.length; i++) {
    const digit = digits.charCodeAt(digits.length - 1 - i) - 48;
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][digit]];
  }
  return c === 0;
}

/**
 * Computes the Verhoeff check digit for a numeric prefix (used in tests and fixtures).
 */
export function computeVerhoeffCheckDigit(prefix: string): string {
  if (!/^\d+$/.test(prefix)) {
    throw new Error('Verhoeff prefix must contain digits only.');
  }
  let c = 0;
  for (let i = 0; i < prefix.length; i++) {
    const digit = prefix.charCodeAt(prefix.length - 1 - i) - 48;
    c = VERHOEFF_D[c][VERHOEFF_P[(i + 1) % 8][digit]];
  }
  return String(VERHOEFF_INV[c]);
}

/**
 * Validates an Indian Aadhaar number: 12 digits, cannot start with 0 or 1,
 * and must pass the Verhoeff checksum.
 */
export function validateAadhaar(digits: string): {
  valid: boolean;
  reason?: string;
} {
  if (!/^\d{12}$/.test(digits)) {
    return { valid: false, reason: 'Expected 12 digits' };
  }
  if (digits[0] === '0' || digits[0] === '1') {
    return { valid: false, reason: 'Cannot start with 0 or 1' };
  }
  if (!validateVerhoeff(digits)) {
    return { valid: false, reason: 'Verhoeff checksum failed' };
  }
  return { valid: true };
}

/**
 * Validates an Indian PAN: AAAAA9999A structure with allowed 4th entity-type letter.
 */
export function validatePAN(pan: string): {
  valid: boolean;
  entityType?: string;
  reason?: string;
} {
  if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) {
    return { valid: false, reason: 'Invalid PAN structure' };
  }
  const fourthChar = pan[3];
  const entityType = PAN_ENTITY_LABELS[fourthChar];
  if (!entityType) {
    return { valid: false, reason: `Invalid 4th character '${fourthChar}'` };
  }
  return { valid: true, entityType };
}

/**
 * Validates an IPv4 dotted-quad string with strict 0..255 octets and no leading zeros.
 */
export function validateIPv4(ip: string): boolean {
  const parts = ip.split('.');
  if (parts.length !== 4) return false;
  for (const part of parts) {
    if (part.length === 0 || part.length > 3) return false;
    if (part.length > 1 && part[0] === '0') return false;
    const num = Number(part);
    if (!Number.isInteger(num) || num < 0 || num > 255) return false;
  }
  return true;
}

/**
 * Validates full and compressed IPv6 addresses (including IPv4-mapped tails).
 * Distinguishes real IPv6 addresses from timestamps (12:34:56) and MAC addresses.
 */
export function validateIPv6(ip: string): boolean {
  const clean = ip.split('%')[0];
  if (!clean.includes(':') || clean.includes(':::')) return false;

  const doubleColonParts = clean.split('::');
  if (doubleColonParts.length > 2) return false;

  const hasDoubleColon = doubleColonParts.length === 2;

  const validateGroups = (
    segment: string,
    allowTrailingIPv4: boolean
  ): { count: number; valid: boolean } => {
    if (segment === '') return { count: 0, valid: true };
    const parts = segment.split(':');
    let count = 0;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (allowTrailingIPv4 && i === parts.length - 1 && part.includes('.')) {
        if (!validateIPv4(part)) return { count: 0, valid: false };
        count += 2;
      } else {
        if (!/^[0-9A-Fa-f]{1,4}$/.test(part)) return { count: 0, valid: false };
        count += 1;
      }
    }
    return { count, valid: true };
  };

  if (!hasDoubleColon) {
    const res = validateGroups(clean, true);
    return res.valid && res.count === 8;
  }

  const left = validateGroups(doubleColonParts[0], false);
  const right = validateGroups(doubleColonParts[1], true);
  if (!left.valid || !right.valid) return false;

  const totalGroups = left.count + right.count;
  if (totalGroups === 0 || totalGroups >= 8) return false;

  // Guard against bare two-word hex expressions like "cafe::babe" without any digit or multiple colons
  const colonCount = (clean.match(/:/g) ?? []).length;
  if (colonCount === 2 && !/\d/.test(clean)) return false;

  return true;
}

/**
 * Expands a valid IPv6 address to full 8-hextet lowercase form for consistent normalization.
 */
export function normalizeIP(ip: string): string {
  const trimmed = ip.trim().toLowerCase();
  if (!trimmed.includes(':')) return trimmed;

  const [addr] = trimmed.split('%');
  const [leftRaw, rightRaw] = addr.split('::');
  const left = leftRaw ? leftRaw.split(':').filter(Boolean) : [];
  const right = rightRaw ? rightRaw.split(':').filter(Boolean) : [];

  const expandPart = (parts: string[]): string[] => {
    const out: string[] = [];
    for (const p of parts) {
      if (p.includes('.')) {
        const octets = p.split('.').map(Number);
        const hi = ((octets[0] << 8) | octets[1]).toString(16).padStart(4, '0');
        const lo = ((octets[2] << 8) | octets[3]).toString(16).padStart(4, '0');
        out.push(hi, lo);
      } else {
        out.push(p.padStart(4, '0'));
      }
    }
    return out;
  };

  const leftExp = expandPart(left);
  const rightExp = expandPart(right);

  if (rightRaw === undefined) {
    return leftExp.join(':');
  }

  const missing = 8 - (leftExp.length + rightExp.length);
  const zeros = Array.from({ length: Math.max(0, missing) }, () => '0000');
  return [...leftExp, ...zeros, ...rightExp].join(':');
}
