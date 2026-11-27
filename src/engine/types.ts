export type EntityType = 'email' | 'phone' | 'ip' | 'card' | 'pan' | 'aadhaar';

export type RedactionMode = 'full' | 'partial' | 'pseudonym';

export type CategoryModeOverride = RedactionMode | 'global';

export interface EntityMeta {
  type: EntityType;
  label: string;
  shortLabel: string;
  color: string;
  priority: number;
  fullMaskToken: string;
  pseudonymPrefix: string;
}

export interface DetectedEntity {
  id: number;
  type: EntityType;
  start: number;
  end: number;
  value: string;
  normalized: string;
  validationStatus: string;
  replacement: string;
  modeUsed: RedactionMode;
}

export interface RejectedCounts {
  card: number;
  aadhaar: number;
  pan: number;
  ip: number;
}

export interface KeyMapEntry {
  token: string;
  type: EntityType;
  normalized: string;
  originalSamples: string[];
  occurrences: number;
}

export interface RedactionOptions {
  globalMode: RedactionMode;
  useGenericFullMask: boolean;
  enabledTypes: Record<EntityType, boolean>;
  categoryOverrides: Record<EntityType, CategoryModeOverride>;
}

export interface AuditSummary {
  totalEntities: number;
  countsByType: Record<EntityType, number>;
  rejected: RejectedCounts;
  totalRejected: number;
  processingMs: number;
  inputBytes: number;
  inputChars: number;
  lineCount: number;
}

export interface RedactionResult {
  sanitizedText: string;
  entities: DetectedEntity[];
  keyMap: KeyMapEntry[];
  audit: AuditSummary;
}

export interface WorkerRequest {
  id: number;
  text: string;
  options: RedactionOptions;
}

export interface WorkerProgressMessage {
  id: number;
  kind: 'progress';
  percent: number;
  stage: string;
}

export interface WorkerResultMessage {
  id: number;
  kind: 'result';
  result: RedactionResult;
}

export interface WorkerErrorMessage {
  id: number;
  kind: 'error';
  message: string;
}

export type WorkerResponse =
  | WorkerProgressMessage
  | WorkerResultMessage
  | WorkerErrorMessage;

export const ENTITY_META: Record<EntityType, EntityMeta> = {
  card: {
    type: 'card',
    label: 'Credit Card',
    shortLabel: 'Card',
    color: '#F472B6',
    priority: 0,
    fullMaskToken: '[REDACTED_CARD]',
    pseudonymPrefix: 'CARD',
  },
  pan: {
    type: 'pan',
    label: 'PAN',
    shortLabel: 'PAN',
    color: '#FBBF24',
    priority: 1,
    fullMaskToken: '[REDACTED_PAN]',
    pseudonymPrefix: 'PAN',
  },
  aadhaar: {
    type: 'aadhaar',
    label: 'Aadhaar',
    shortLabel: 'Aadhaar',
    color: '#FB923C',
    priority: 2,
    fullMaskToken: '[REDACTED_AADHAAR]',
    pseudonymPrefix: 'AADHAAR',
  },
  email: {
    type: 'email',
    label: 'Email',
    shortLabel: 'Email',
    color: '#38BDF8',
    priority: 3,
    fullMaskToken: '[REDACTED_EMAIL]',
    pseudonymPrefix: 'EMAIL',
  },
  ip: {
    type: 'ip',
    label: 'IP Address',
    shortLabel: 'IP',
    color: '#34D399',
    priority: 4,
    fullMaskToken: '[REDACTED_IP]',
    pseudonymPrefix: 'IP',
  },
  phone: {
    type: 'phone',
    label: 'Phone',
    shortLabel: 'Phone',
    color: '#A78BFA',
    priority: 5,
    fullMaskToken: '[REDACTED_PHONE]',
    pseudonymPrefix: 'PHONE',
  },
};

export const ENTITY_ORDER: EntityType[] = [
  'email',
  'phone',
  'ip',
  'card',
  'pan',
  'aadhaar',
];

export const DEFAULT_OPTIONS: RedactionOptions = {
  globalMode: 'full',
  useGenericFullMask: false,
  enabledTypes: {
    email: true,
    phone: true,
    ip: true,
    card: true,
    pan: true,
    aadhaar: true,
  },
  categoryOverrides: {
    email: 'global',
    phone: 'global',
    ip: 'global',
    card: 'global',
    pan: 'global',
    aadhaar: 'global',
  },
};
