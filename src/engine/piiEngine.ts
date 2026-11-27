import type {
  AuditSummary,
  CategoryModeOverride,
  DetectedEntity,
  EntityType,
  KeyMapEntry,
  RedactionMode,
  RedactionOptions,
  RedactionResult,
  RejectedCounts,
} from './types.ts';
import {
  ENTITY_META,
  ENTITY_ORDER,
} from './types.ts';
import {
  normalizeIP,
  validateAadhaar,
  validateIPv4,
  validateIPv6,
  validateLuhn,
  validatePAN,
} from './validators.ts';

interface RawCandidate {
  type: EntityType;
  start: number;
  end: number;
  value: string;
  normalized: string;
  validationStatus: string;
}

const PRIORITY_TIERS: readonly EntityType[] = [
  'card',
  'pan',
  'aadhaar',
  'email',
  'ip',
  'phone',
];

// Non-backtracking, boundary-safe regexes for each PII category
const CARD_REGEX =
  /(?<!\d)(?:\d{13,19}|\d{4}([- ])\d{4}\1\d{4}\1\d{1,4}(?:\1\d{1,3})?|\d{4}([- ])\d{6}\2\d{4,5})(?!\d)/g;

const PAN_REGEX = /(?<![A-Za-z0-9])[A-Z]{5}[0-9]{4}[A-Z](?![A-Za-z0-9])/g;

const AADHAAR_REGEX =
  /(?<!\d)(?<!\d{4}[ -])(?:\d{4}([- ])\d{4}\1\d{4}|\d{12})(?!\d)(?![ -]\d{4})/g;

const IPV4_REGEX =
  /(?<![A-Za-z0-9.])\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}(?![A-Za-z0-9.])/g;

const IPV6_REGEX =
  /(?<![A-Za-z0-9:])(?:[0-9A-Fa-f]{0,4}:){2,7}(?:[0-9A-Fa-f]{0,4}|(?:\d{1,3}\.){3}\d{1,3})(?:%[A-Za-z0-9_.-]+)?(?![A-Za-z0-9:.])/g;

const PHONE_REGEX =
  /(?<![\dA-Za-z+])(?<!\d[ -])(?:\+\d{1,3}(?:[ -]?\(\d{2,5}\)|[ -]?\d{2,10}){1,4}|\(\d{3}\)[ -]?\d{3}[ -]?\d{4}|0[6-9]\d{4}[ -]?\d{5}|0\d{2,4}[ -]\d{6,8}|[6-9]\d{4}[ -]?\d{5})(?!\d)/g;

const DOMAIN_VALIDATION_RE =
  /^(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/;

function isEmailLocalChar(code: number): boolean {
  return (
    (code >= 48 && code <= 57) || // 0-9
    (code >= 65 && code <= 90) || // A-Z
    (code >= 97 && code <= 122) || // a-z
    code === 46 || // .
    code === 95 || // _
    code === 37 || // %
    code === 43 || // +
    code === 45 // -
  );
}

function isEmailDomainChar(code: number): boolean {
  return (
    (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    code === 46 || // .
    code === 45 // -
  );
}

function normalizePhone(value: string): string {
  const stripped = value.replace(/[\s().-]/g, '');
  const indianMatch = stripped.match(/^(?:\+91|0)?([6-9]\d{9})$/);
  if (indianMatch) {
    return `+91${indianMatch[1]}`;
  }
  return stripped;
}

function normalizeEntity(type: EntityType, value: string): string {
  switch (type) {
    case 'email':
      return value.trim().toLowerCase();
    case 'card':
    case 'aadhaar':
      return value.replace(/\D/g, '');
    case 'pan':
      return value.trim().toUpperCase();
    case 'ip':
      return normalizeIP(value);
    case 'phone':
      return normalizePhone(value);
  }
}

function maskDigitsKeepLast4(value: string): string {
  const digitIndices: number[] = [];
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code >= 48 && code <= 57) {
      digitIndices.push(i);
    }
  }
  const cutoff = Math.max(0, digitIndices.length - 4);
  const toMask = new Set(digitIndices.slice(0, cutoff));
  let out = '';
  for (let i = 0; i < value.length; i++) {
    out += toMask.has(i) ? 'X' : value[i];
  }
  return out;
}

export function formatPartialMask(type: EntityType, value: string): string {
  switch (type) {
    case 'email': {
      const atIdx = value.indexOf('@');
      if (atIdx <= 0) return '[REDACTED_EMAIL]';
      const local = value.slice(0, atIdx);
      const domain = value.slice(atIdx + 1);
      return `${local[0]}***@${domain}`;
    }
    case 'phone': {
      const ccMatch = value.match(/^(\+\d{1,3}[ -]?)(.+)$/);
      if (ccMatch) {
        return `${ccMatch[1]}${maskDigitsKeepLast4(ccMatch[2])}`;
      }
      return maskDigitsKeepLast4(value);
    }
    case 'card':
      return maskDigitsKeepLast4(value);
    case 'aadhaar':
      return maskDigitsKeepLast4(value);
    case 'pan':
      // ABXXX1234Z style middle-masking (preserves prefix & last 5 structural chars)
      return `${value.slice(0, 2)}XXX${value.slice(5)}`;
    case 'ip': {
      if (value.includes('.')) {
        const parts = value.split('.');
        if (parts.length === 4) {
          return `${parts[0]}.${parts[1]}.XXX.XXX`;
        }
      }
      const [addr] = value.split('%');
      const segs = addr.split(':').filter(Boolean);
      const head = segs.slice(0, 2);
      if (head.length === 0) return 'XXXX::XXXX';
      if (head.length === 1) return `${head[0]}::XXXX:XXXX`;
      return `${head[0]}:${head[1]}:XXXX:XXXX`;
    }
  }
}

function collectCards(text: string, rejected: RejectedCounts): RawCandidate[] {
  const results: RawCandidate[] = [];
  CARD_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = CARD_REGEX.exec(text)) !== null) {
    const value = match[0];
    const digits = value.replace(/\D/g, '');
    if (digits.length < 13 || digits.length > 19) continue;

    if (validateLuhn(digits)) {
      results.push({
        type: 'card',
        start: match.index,
        end: match.index + value.length,
        value,
        normalized: digits,
        validationStatus: 'Luhn valid',
      });
    } else {
      rejected.card += 1;
    }
  }
  return results;
}

function collectPANs(text: string, rejected: RejectedCounts): RawCandidate[] {
  const results: RawCandidate[] = [];
  PAN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = PAN_REGEX.exec(text)) !== null) {
    const value = match[0];
    const check = validatePAN(value);
    if (check.valid) {
      results.push({
        type: 'pan',
        start: match.index,
        end: match.index + value.length,
        value,
        normalized: value.toUpperCase(),
        validationStatus: `Entity rule (${value[3]}: ${check.entityType})`,
      });
    } else {
      rejected.pan += 1;
    }
  }
  return results;
}

function collectAadhaar(text: string, rejected: RejectedCounts): RawCandidate[] {
  const results: RawCandidate[] = [];
  AADHAAR_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = AADHAAR_REGEX.exec(text)) !== null) {
    const value = match[0];
    const digits = value.replace(/\D/g, '');
    const check = validateAadhaar(digits);
    if (check.valid) {
      results.push({
        type: 'aadhaar',
        start: match.index,
        end: match.index + value.length,
        value,
        normalized: digits,
        validationStatus: 'Verhoeff valid',
      });
    } else {
      rejected.aadhaar += 1;
    }
  }
  return results;
}

function collectEmails(text: string): RawCandidate[] {
  const results: RawCandidate[] = [];
  let atIdx = text.indexOf('@');
  while (atIdx !== -1) {
    // Walk backward across local-part characters
    let start = atIdx;
    while (
      start > 0 &&
      atIdx - start < 65 &&
      isEmailLocalChar(text.charCodeAt(start - 1))
    ) {
      start--;
    }
    // Trim leading dots from local part only if preceded by non-local char
    while (start < atIdx && text.charCodeAt(start) === 46) {
      start++;
    }

    // Walk forward across domain characters
    let end = atIdx + 1;
    while (
      end < text.length &&
      end - atIdx < 254 &&
      isEmailDomainChar(text.charCodeAt(end))
    ) {
      end++;
    }
    // Trim trailing dots/hyphens (sentence punctuation like "a@b.com.")
    while (
      end > atIdx + 1 &&
      (text.charCodeAt(end - 1) === 46 || text.charCodeAt(end - 1) === 45)
    ) {
      end--;
    }

    const localLen = atIdx - start;
    if (localLen >= 1 && localLen <= 64 && end > atIdx + 3) {
      const prevOk =
        start === 0 || !isEmailLocalChar(text.charCodeAt(start - 1));
      const nextCode = end < text.length ? text.charCodeAt(end) : 0;
      const nextOk =
        end === text.length ||
        (nextCode !== 95 && nextCode !== 37 && nextCode !== 43);
      if (prevOk && nextOk) {
        const local = text.slice(start, atIdx);
        const domain = text.slice(atIdx + 1, end);
        if (
          !local.startsWith('.') &&
          !local.endsWith('.') &&
          !local.includes('..') &&
          DOMAIN_VALIDATION_RE.test(domain)
        ) {
          const value = text.slice(start, end);
          results.push({
            type: 'email',
            start,
            end,
            value,
            normalized: value.toLowerCase(),
            validationStatus: 'RFC 5322 syntax',
          });
        }
      }
    }

    atIdx = text.indexOf('@', Math.max(atIdx + 1, end));
  }
  return results;
}

function collectIPs(text: string, rejected: RejectedCounts): RawCandidate[] {
  const results: RawCandidate[] = [];

  if (text.indexOf('.') !== -1) {
    IPV4_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = IPV4_REGEX.exec(text)) !== null) {
      const value = match[0];
      if (validateIPv4(value)) {
        results.push({
          type: 'ip',
          start: match.index,
          end: match.index + value.length,
          value,
          normalized: value,
          validationStatus: 'IPv4 octets 0–255',
        });
      } else {
        rejected.ip += 1;
      }
    }
  }

  // Only invoke IPv6 regex if there are at least two colons in the text
  const firstColon = text.indexOf(':');
  if (firstColon !== -1 && text.indexOf(':', firstColon + 1) !== -1) {
    IPV6_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = IPV6_REGEX.exec(text)) !== null) {
      const value = match[0];
      if (validateIPv6(value)) {
        results.push({
          type: 'ip',
          start: match.index,
          end: match.index + value.length,
          value,
          normalized: normalizeIP(value),
          validationStatus: 'IPv6 syntax valid',
        });
      }
    }
  }

  if (results.length > 1) {
    results.sort(
      (a, b) => a.start - b.start || b.end - b.start - (a.end - a.start)
    );
  }
  return results;
}

function collectPhones(text: string): RawCandidate[] {
  const results: RawCandidate[] = [];
  PHONE_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = PHONE_REGEX.exec(text)) !== null) {
    const value = match[0];
    const digits = value.replace(/\D/g, '');
    const minDigits = value.startsWith('+') ? 8 : 10;
    if (digits.length < minDigits || digits.length > 15) continue;

    results.push({
      type: 'phone',
      start: match.index,
      end: match.index + value.length,
      value,
      normalized: normalizePhone(value),
      validationStatus: value.startsWith('+')
        ? 'E.164 / Intl format'
        : 'Regional phone format',
    });
  }
  return results;
}

/**
 * Merges a sorted candidate tier into the disjoint accepted list in O(N + M) time,
 * guaranteeing strict priority order (Card > PAN > Aadhaar > Email > IP > Phone)
 * and tie-breaking overlaps within the same tier by longest match.
 */
function mergeTier(
  accepted: RawCandidate[],
  candidates: RawCandidate[]
): RawCandidate[] {
  if (candidates.length === 0) return accepted;

  // First filter out any candidate overlapping higher-priority accepted spans
  const nonOverlappingWithAccepted: RawCandidate[] = [];
  let accIdx = 0;
  for (let i = 0; i < candidates.length; i++) {
    const cand = candidates[i];
    while (accIdx < accepted.length && accepted[accIdx].end <= cand.start) {
      accIdx++;
    }
    if (accIdx < accepted.length && accepted[accIdx].start < cand.end) {
      continue;
    }
    nonOverlappingWithAccepted.push(cand);
  }

  if (nonOverlappingWithAccepted.length === 0) return accepted;

  // Resolve any intra-tier overlaps by preferring longer span, then earlier start
  const tierResolved: RawCandidate[] = [];
  for (const cand of nonOverlappingWithAccepted) {
    const prev = tierResolved[tierResolved.length - 1];
    if (!prev || cand.start >= prev.end) {
      tierResolved.push(cand);
    } else if (cand.end - cand.start > prev.end - prev.start) {
      tierResolved[tierResolved.length - 1] = cand;
    }
  }

  // Linear sorted merge
  const merged: RawCandidate[] = new Array(accepted.length + tierResolved.length);
  let i = 0;
  let j = 0;
  let k = 0;
  while (i < accepted.length && j < tierResolved.length) {
    if (accepted[i].start <= tierResolved[j].start) {
      merged[k++] = accepted[i++];
    } else {
      merged[k++] = tierResolved[j++];
    }
  }
  while (i < accepted.length) merged[k++] = accepted[i++];
  while (j < tierResolved.length) merged[k++] = tierResolved[j++];

  return merged;
}

function resolveModeForType(
  type: EntityType,
  options: RedactionOptions
): RedactionMode {
  const override: CategoryModeOverride | undefined =
    options.categoryOverrides[type];
  if (override && override !== 'global') {
    return override;
  }
  return options.globalMode;
}

export function countLines(text: string): number {
  if (text.length === 0) return 0;
  let count = 1;
  let idx = text.indexOf('\n');
  while (idx !== -1) {
    count++;
    idx = text.indexOf('\n', idx + 1);
  }
  return count;
}

export function utf8ByteLength(text: string): number {
  if (text.length === 0) return 0;
  return new Blob([text]).size;
}

export function redactText(
  text: string,
  options: RedactionOptions,
  onProgress?: (percent: number, stage: string) => void
): RedactionResult {
  const t0 = performance.now();

  if (!text) {
    onProgress?.(100, 'Ready');
    return {
      sanitizedText: '',
      entities: [],
      keyMap: [],
      audit: {
        totalEntities: 0,
        countsByType: {
          email: 0,
          phone: 0,
          ip: 0,
          card: 0,
          pan: 0,
          aadhaar: 0,
        },
        rejected: { card: 0, aadhaar: 0, pan: 0, ip: 0 },
        totalRejected: 0,
        processingMs: 0,
        inputBytes: 0,
        inputChars: 0,
        lineCount: 0,
      },
    };
  }

  const rejected: RejectedCounts = { card: 0, aadhaar: 0, pan: 0, ip: 0 };
  const byType: Record<EntityType, RawCandidate[]> = {
    card: [],
    pan: [],
    aadhaar: [],
    email: [],
    ip: [],
    phone: [],
  };

  onProgress?.(15, 'Validating checksums (Card, PAN, Aadhaar)');
  if (options.enabledTypes.card) byType.card = collectCards(text, rejected);
  if (options.enabledTypes.pan) byType.pan = collectPANs(text, rejected);
  if (options.enabledTypes.aadhaar) byType.aadhaar = collectAadhaar(text, rejected);

  onProgress?.(55, 'Scanning network & contact identifiers');
  if (options.enabledTypes.email) byType.email = collectEmails(text);
  if (options.enabledTypes.ip) byType.ip = collectIPs(text, rejected);
  if (options.enabledTypes.phone) byType.phone = collectPhones(text);

  onProgress?.(75, 'Resolving overlapping spans');
  let accepted: RawCandidate[] = [];
  for (const tier of PRIORITY_TIERS) {
    accepted = mergeTier(accepted, byType[tier]);
  }

  onProgress?.(88, 'Applying redaction transforms');
  const countsByType: Record<EntityType, number> = {
    email: 0,
    phone: 0,
    ip: 0,
    card: 0,
    pan: 0,
    aadhaar: 0,
  };

  // In-memory pseudonymization map (never persisted to storage)
  const pseudonymMaps: Record<EntityType, Map<string, string>> = {
    email: new Map(),
    phone: new Map(),
    ip: new Map(),
    card: new Map(),
    pan: new Map(),
    aadhaar: new Map(),
  };
  const pseudonymCounters: Record<EntityType, number> = {
    email: 0,
    phone: 0,
    ip: 0,
    card: 0,
    pan: 0,
    aadhaar: 0,
  };
  const keyMapRecords = new Map<
    string,
    {
      token: string;
      type: EntityType;
      normalized: string;
      originalSamples: Set<string>;
      occurrences: number;
    }
  >();

  const entities: DetectedEntity[] = new Array(accepted.length);
  const outputChunks: string[] = [];
  let cursor = 0;

  for (let i = 0; i < accepted.length; i++) {
    const item = accepted[i];
    const mode = resolveModeForType(item.type, options);
    const meta = ENTITY_META[item.type];
    countsByType[item.type] += 1;

    let replacement: string;
    if (mode === 'full') {
      replacement = options.useGenericFullMask
        ? '[REDACTED]'
        : meta.fullMaskToken;
    } else if (mode === 'partial') {
      replacement = formatPartialMask(item.type, item.value);
    } else {
      const normalized = item.normalized || normalizeEntity(item.type, item.value);
      const typeMap = pseudonymMaps[item.type];
      let token = typeMap.get(normalized);
      if (!token) {
        pseudonymCounters[item.type] += 1;
        const numStr = String(pseudonymCounters[item.type]).padStart(2, '0');
        token = `${meta.pseudonymPrefix}_${numStr}`;
        typeMap.set(normalized, token);
      }
      replacement = token;

      const mapKey = `${item.type}:${token}`;
      let rec = keyMapRecords.get(mapKey);
      if (!rec) {
        rec = {
          token,
          type: item.type,
          normalized,
          originalSamples: new Set([item.value]),
          occurrences: 1,
        };
        keyMapRecords.set(mapKey, rec);
      } else {
        rec.originalSamples.add(item.value);
        rec.occurrences += 1;
      }
    }

    outputChunks.push(text.slice(cursor, item.start));
    outputChunks.push(replacement);
    cursor = item.end;

    entities[i] = {
      id: i + 1,
      type: item.type,
      start: item.start,
      end: item.end,
      value: item.value,
      normalized: item.normalized,
      validationStatus: item.validationStatus,
      replacement,
      modeUsed: mode,
    };
  }

  outputChunks.push(text.slice(cursor));
  const sanitizedText = outputChunks.join('');

  const keyMap: KeyMapEntry[] = Array.from(keyMapRecords.values()).map(
    (rec) => ({
      token: rec.token,
      type: rec.type,
      normalized: rec.normalized,
      originalSamples: Array.from(rec.originalSamples),
      occurrences: rec.occurrences,
    })
  );

  const t1 = performance.now();
  const totalRejected =
    rejected.card + rejected.aadhaar + rejected.pan + rejected.ip;

  onProgress?.(100, 'Complete');

  return {
    sanitizedText,
    entities,
    keyMap,
    audit: {
      totalEntities: entities.length,
      countsByType,
      rejected,
      totalRejected,
      processingMs: Math.round((t1 - t0) * 100) / 100,
      inputBytes: utf8ByteLength(text),
      inputChars: text.length,
      lineCount: countLines(text),
    },
  };
}

/**
 * Generates a privacy-safe JSON audit report containing counts, configuration,
 * and timestamps only — never raw PII values.
 */
export function buildAuditLogJSON(
  audit: AuditSummary,
  options: RedactionOptions
): string {
  const modeSummary: Record<string, string> = {};
  for (const type of ENTITY_ORDER) {
    modeSummary[type] =
      options.categoryOverrides[type] === 'global'
        ? options.globalMode
        : `${options.categoryOverrides[type]} (override)`;
  }

  const payload = {
    schema: 'veil.audit.v1',
    generatedAt: new Date().toISOString(),
    processingEnvironment: 'client-side-browser-local',
    bytesUploaded: 0,
    inputMetrics: {
      bytes: audit.inputBytes,
      characters: audit.inputChars,
      lines: audit.lineCount,
      processingTimeMs: audit.processingMs,
    },
    redactionConfig: {
      globalMode: options.globalMode,
      useGenericFullMask: options.useGenericFullMask,
      enabledEntities: options.enabledTypes,
      effectiveModes: modeSummary,
    },
    detections: {
      totalRedacted: audit.totalEntities,
      byCategory: audit.countsByType,
    },
    falsePositivesRejected: {
      totalRejected: audit.totalRejected,
      byValidator: {
        cardLuhnFailed: audit.rejected.card,
        aadhaarPrefixOrVerhoeffFailed: audit.rejected.aadhaar,
        panInvalidEntityChar: audit.rejected.pan,
        ipOutOfRangeOctet: audit.rejected.ip,
      },
    },
  };

  return JSON.stringify(payload, null, 2);
}

export function buildKeyMapJSON(keyMap: KeyMapEntry[]): string {
  return JSON.stringify(
    {
      warning:
        'SENSITIVE KEY MAP: CONTAINS RAW PII ORIGINALS. DO NOT SHARE OR COMMIT TO SOURCE CONTROL.',
      generatedAt: new Date().toISOString(),
      entries: keyMap,
    },
    null,
    2
  );
}

function escapeCsvCell(cell: string): string {
  if (/[",\n\r]/.test(cell)) {
    return `"${cell.replace(/"/g, '""')}"`;
  }
  return cell;
}

export function buildKeyMapCSV(keyMap: KeyMapEntry[]): string {
  const header = 'token,category,normalized_value,original_variants,occurrences';
  const rows = keyMap.map((entry) =>
    [
      escapeCsvCell(entry.token),
      escapeCsvCell(entry.type),
      escapeCsvCell(entry.normalized),
      escapeCsvCell(entry.originalSamples.join(' | ')),
      String(entry.occurrences),
    ].join(',')
  );
  return [header, ...rows].join('\n');
}
