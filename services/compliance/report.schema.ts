// services/compliance/report.schema.ts
// GDPR Article 30 Record of Processing Activities fields + CCPA extensions

import Ajv, { JSONSchemaType } from 'ajv';
import addFormats from 'ajv-formats';

// ---------------------------------------------------------------------------
// Enums / Union Types
// ---------------------------------------------------------------------------

export type DataCategory =
  | 'identity'
  | 'contact'
  | 'behavioral'
  | 'professional'
  | 'health'
  | 'political'
  | 'religious'
  | 'relationship'
  | 'financial'
  | 'other';

export type LegalBasis =
  | 'consent'
  | 'legitimate_interest'
  | 'contractual_necessity'
  | 'legal_obligation'
  | 'not_determined';

export type RegulatoryFramework = 'GDPR' | 'CCPA';

export type ReportFormat = 'pdf' | 'json' | 'both';

// ---------------------------------------------------------------------------
// Sub-record interfaces
// ---------------------------------------------------------------------------

export interface DeletionRecord {
  /** UUID of the deleted context element */
  elementId: string;
  /** ISO 8601 timestamp of deletion */
  deletedAt: string;
  /** userId who triggered deletion, or 'system' for automated purges */
  deletedBy: string;
  /** Human-readable reason for deletion (e.g., 'user_request', 'retention_expired') */
  reason: string;
  /** Names of AI models from which the element was propagated/deleted */
  propagatedToModels: string[];
}

export interface ConsentRecord {
  /** UUID of the data subject */
  userId: string;
  /** AI model name (e.g., 'ChatGPT', 'Claude') */
  modelName: string;
  /** Whether consent is currently active */
  consentGiven: boolean;
  /** ISO 8601 timestamp when consent was given, null if never given */
  consentTimestamp: string | null;
  /** ISO 8601 timestamp when consent was withdrawn, null if not withdrawn */
  consentWithdrawnAt: string | null;
  /** List of data types/fields shared under this consent */
  dataShared: string[];
}

export interface DataSubjectRecord {
  /** UUID of the user / data subject */
  userId: string;
  /** Email address (pseudonymised in exports if required) */
  userEmail: string;
  /** LMEF-derived categories of personal data held */
  dataCategories: DataCategory[];
  /** Purposes for which this subject's data is processed */
  processingPurposes: string[];
  /** Legal basis under which data is processed */
  legalBasis: LegalBasis;
  /** ISO 8601 timestamp of most recent consent, or null */
  consentTimestamp: string | null;
  /** ISO 8601 timestamp when consent was withdrawn, or null */
  consentWithdrawnAt: string | null;
  /** Human-readable retention period, e.g. "2 years" */
  retentionPeriod: string;
  /** Names of third parties / AI models that received data */
  thirdPartyRecipients: string[];
  /** Deletion events for this subject within the report period */
  deletionRecords: DeletionRecord[];
}

export interface ProcessingModelRecord {
  /** AI model name, e.g. "ChatGPT", "Claude", "Gemini" */
  modelName: string;
  /** Number of LMEF context elements currently held for this model */
  contextElementCount: number;
  /** Data categories present in the context elements */
  dataCategories: DataCategory[];
  /** ISO 8601 timestamp of earliest processing event in period */
  firstProcessedAt: string;
  /** ISO 8601 timestamp of latest processing event in period */
  lastProcessedAt: string;
  /** Raw sensitivity flag strings from the LMEF privacy block */
  sensitiveDataFlags: string[];
  /** IDs of migration_history rows touching this model in the period */
  migrationIds: string[];
}

// ---------------------------------------------------------------------------
// GDPR Article 30 Record of Processing Activities
// ---------------------------------------------------------------------------

export interface Article30Record {
  /** Legal name of the data controller (organisation) */
  controllerName: string;
  /** DPO email or primary compliance contact */
  controllerContact: string;
  /** Name of this processing activity, e.g. "AI Context Processing" */
  processingActivityName: string;
  /** Plain-language description of the processing activity */
  description: string;
  /** Categories of data subjects, e.g. ["employees", "users", "customers"] */
  dataSubjectCategories: string[];
  /** Categories of personal data processed in this activity */
  dataCategories: DataCategory[];
  /** Explicit purposes of processing */
  processingPurposes: string[];
  /** Legal basis for processing */
  legalBasis: LegalBasis;
  /** Names of third countries or international organisations that receive data */
  thirdCountryTransfers: string[];
  /** High-level description of technical/organisational security measures */
  securityMeasures: string[];
  /** Human-readable retention policy, e.g. "Data retained for 2 years from last use" */
  retentionPolicy: string;
}

// ---------------------------------------------------------------------------
// CCPA Disclosures
// ---------------------------------------------------------------------------

export interface CCPAOptOutRecord {
  /** UUID of the data subject who exercised opt-out */
  userId: string;
  /** ISO 8601 timestamp of opt-out */
  optedOutAt: string;
}

export interface CCPADisclosures {
  /** Categories of personal information sold to third parties */
  categoriesSold: DataCategory[];
  /** Categories of personal information disclosed for a business purpose */
  categoriesDisclosed: DataCategory[];
  /** Records of users who have opted out of sale */
  optOutRecords: CCPAOptOutRecord[];
}

// ---------------------------------------------------------------------------
// Summary Statistics
// ---------------------------------------------------------------------------

export interface ReportSummary {
  /** Total number of distinct data subjects in this report */
  totalDataSubjects: number;
  /** Total number of LMEF context elements across all subjects */
  totalContextElements: number;
  /** Number of subjects with active (non-withdrawn) consent */
  consentedSubjects: number;
  /** Number of deletion requests not yet fully completed */
  pendingDeletions: number;
  /** Number of deletion requests completed within the period */
  deletionsCompleted: number;
  /** Number of subjects with at least one sensitive-category data flag */
  sensitiveDataSubjects: number;
  /** Number of distinct AI models holding data for this org */
  modelsWithData: number;
}

// ---------------------------------------------------------------------------
// Top-level ComplianceReport
// ---------------------------------------------------------------------------

export interface ComplianceReport {
  // ── Report metadata ──────────────────────────────────────────────────────

  /** UUID assigned to this report at generation time */
  reportId: string;
  /** ISO 8601 timestamp of report generation */
  generatedAt: string;
  /** UUID of the admin user who requested the report */
  generatedBy: string;
  /** UUID of the organisation this report covers */
  orgId: string;
  /** Human-readable name of the organisation */
  orgName: string;
  /** Inclusive date range covered by this report */
  reportPeriod: {
    from: string; // ISO 8601
    to: string;   // ISO 8601
  };
  /** Regulatory frameworks this report addresses */
  regulatoryFramework: RegulatoryFramework[];

  // ── GDPR Article 30 ───────────────────────────────────────────────────────
  article30Record: Article30Record;

  // ── Per-subject data ──────────────────────────────────────────────────────
  dataSubjects: DataSubjectRecord[];

  // ── Per-model processing breakdown ───────────────────────────────────────
  processingModels: ProcessingModelRecord[];

  // ── Consent summary ───────────────────────────────────────────────────────
  consentRecords: ConsentRecord[];

  // ── Deletion / erasure log (GDPR Article 17) ─────────────────────────────
  deletionRecords: DeletionRecord[];

  // ── CCPA-specific section ─────────────────────────────────────────────────
  ccpaDisclosures: CCPADisclosures;

  // ── Summary statistics ────────────────────────────────────────────────────
  summary: ReportSummary;
}

// ---------------------------------------------------------------------------
// Helper constant arrays (useful for validation and UI dropdowns)
// ---------------------------------------------------------------------------

export const DATA_CATEGORIES: DataCategory[] = [
  'identity',
  'contact',
  'behavioral',
  'professional',
  'health',
  'political',
  'religious',
  'relationship',
  'financial',
  'other',
];

export const LEGAL_BASES: LegalBasis[] = [
  'consent',
  'legitimate_interest',
  'contractual_necessity',
  'legal_obligation',
  'not_determined',
];

export const REGULATORY_FRAMEWORKS: RegulatoryFramework[] = ['GDPR', 'CCPA'];

export const REPORT_FORMATS: ReportFormat[] = ['pdf', 'json', 'both'];

// ---------------------------------------------------------------------------
// JSON Schema (draft-07) for ComplianceReport validation
// ---------------------------------------------------------------------------

const dataCategoryEnum: string[] = [...DATA_CATEGORIES];
const legalBasisEnum: string[] = [...LEGAL_BASES];

const deletionRecordSchema = {
  type: 'object',
  required: ['elementId', 'deletedAt', 'deletedBy', 'reason', 'propagatedToModels'],
  additionalProperties: false,
  properties: {
    elementId: { type: 'string', format: 'uuid' },
    deletedAt: { type: 'string', format: 'date-time' },
    deletedBy: { type: 'string', minLength: 1 },
    reason: { type: 'string', minLength: 1 },
    propagatedToModels: {
      type: 'array',
      items: { type: 'string' },
    },
  },
};

const consentRecordSchema = {
  type: 'object',
  required: [
    'userId',
    'modelName',
    'consentGiven',
    'consentTimestamp',
    'consentWithdrawnAt',
    'dataShared',
  ],
  additionalProperties: false,
  properties: {
    userId: { type: 'string', format: 'uuid' },
    modelName: { type: 'string', minLength: 1 },
    consentGiven: { type: 'boolean' },
    consentTimestamp: { type: ['string', 'null'], format: 'date-time' },
    consentWithdrawnAt: { type: ['string', 'null'], format: 'date-time' },
    dataShared: {
      type: 'array',
      items: { type: 'string' },
    },
  },
};

const dataSubjectRecordSchema = {
  type: 'object',
  required: [
    'userId',
    'userEmail',
    'dataCategories',
    'processingPurposes',
    'legalBasis',
    'consentTimestamp',
    'consentWithdrawnAt',
    'retentionPeriod',
    'thirdPartyRecipients',
    'deletionRecords',
  ],
  additionalProperties: false,
  properties: {
    userId: { type: 'string', format: 'uuid' },
    userEmail: { type: 'string', format: 'email' },
    dataCategories: {
      type: 'array',
      items: { type: 'string', enum: dataCategoryEnum },
      uniqueItems: true,
    },
    processingPurposes: {
      type: 'array',
      items: { type: 'string' },
    },
    legalBasis: { type: 'string', enum: legalBasisEnum },
    consentTimestamp: { type: ['string', 'null'], format: 'date-time' },
    consentWithdrawnAt: { type: ['string', 'null'], format: 'date-time' },
    retentionPeriod: { type: 'string', minLength: 1 },
    thirdPartyRecipients: {
      type: 'array',
      items: { type: 'string' },
    },
    deletionRecords: {
      type: 'array',
      items: deletionRecordSchema,
    },
  },
};

const processingModelRecordSchema = {
  type: 'object',
  required: [
    'modelName',
    'contextElementCount',
    'dataCategories',
    'firstProcessedAt',
    'lastProcessedAt',
    'sensitiveDataFlags',
    'migrationIds',
  ],
  additionalProperties: false,
  properties: {
    modelName: { type: 'string', minLength: 1 },
    contextElementCount: { type: 'integer', minimum: 0 },
    dataCategories: {
      type: 'array',
      items: { type: 'string', enum: dataCategoryEnum },
      uniqueItems: true,
    },
    firstProcessedAt: { type: 'string', format: 'date-time' },
    lastProcessedAt: { type: 'string', format: 'date-time' },
    sensitiveDataFlags: {
      type: 'array',
      items: { type: 'string' },
    },
    migrationIds: {
      type: 'array',
      items: { type: 'string' },
    },
  },
};

const article30RecordSchema = {
  type: 'object',
  required: [
    'controllerName',
    'controllerContact',
    'processingActivityName',
    'description',
    'dataSubjectCategories',
    'dataCategories',
    'processingPurposes',
    'legalBasis',
    'thirdCountryTransfers',
    'securityMeasures',
    'retentionPolicy',
  ],
  additionalProperties: false,
  properties: {
    controllerName: { type: 'string', minLength: 1 },
    controllerContact: { type: 'string', minLength: 1 },
    processingActivityName: { type: 'string', minLength: 1 },
    description: { type: 'string', minLength: 1 },
    dataSubjectCategories: {
      type: 'array',
      items: { type: 'string' },
    },
    dataCategories: {
      type: 'array',
      items: { type: 'string', enum: dataCategoryEnum },
      uniqueItems: true,
    },
    processingPurposes: {
      type: 'array',
      items: { type: 'string' },
    },
    legalBasis: { type: 'string', enum: legalBasisEnum },
    thirdCountryTransfers: {
      type: 'array',
      items: { type: 'string' },
    },
    securityMeasures: {
      type: 'array',
      items: { type: 'string' },
    },
    retentionPolicy: { type: 'string', minLength: 1 },
  },
};

const ccpaOptOutRecordSchema = {
  type: 'object',
  required: ['userId', 'optedOutAt'],
  additionalProperties: false,
  properties: {
    userId: { type: 'string', format: 'uuid' },
    optedOutAt: { type: 'string', format: 'date-time' },
  },
};

const ccpaDisclosuresSchema = {
  type: 'object',
  required: ['categoriesSold', 'categoriesDisclosed', 'optOutRecords'],
  additionalProperties: false,
  properties: {
    categoriesSold: {
      type: 'array',
      items: { type: 'string', enum: dataCategoryEnum },
      uniqueItems: true,
    },
    categoriesDisclosed: {
      type: 'array',
      items: { type: 'string', enum: dataCategoryEnum },
      uniqueItems: true,
    },
    optOutRecords: {
      type: 'array',
      items: ccpaOptOutRecordSchema,
    },
  },
};

const reportSummarySchema = {
  type: 'object',
  required: [
    'totalDataSubjects',
    'totalContextElements',
    'consentedSubjects',
    'pendingDeletions',
    'deletionsCompleted',
    'sensitiveDataSubjects',
    'modelsWithData',
  ],
  additionalProperties: false,
  properties: {
    totalDataSubjects: { type: 'integer', minimum: 0 },
    totalContextElements: { type: 'integer', minimum: 0 },
    consentedSubjects: { type: 'integer', minimum: 0 },
    pendingDeletions: { type: 'integer', minimum: 0 },
    deletionsCompleted: { type: 'integer', minimum: 0 },
    sensitiveDataSubjects: { type: 'integer', minimum: 0 },
    modelsWithData: { type: 'integer', minimum: 0 },
  },
};

/**
 * JSON Schema draft-07 definition for ComplianceReport.
 * Use with AJV or any other draft-07-compatible validator.
 */
export const COMPLIANCE_REPORT_JSON_SCHEMA: object = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  $id: 'https://continuum.app/schemas/compliance-report.json',
  title: 'ComplianceReport',
  description:
    'GDPR Article 30 + CCPA compliance report generated by the EnterpriseShield module.',
  type: 'object',
  required: [
    'reportId',
    'generatedAt',
    'generatedBy',
    'orgId',
    'orgName',
    'reportPeriod',
    'regulatoryFramework',
    'article30Record',
    'dataSubjects',
    'processingModels',
    'consentRecords',
    'deletionRecords',
    'ccpaDisclosures',
    'summary',
  ],
  additionalProperties: false,
  properties: {
    reportId: {
      type: 'string',
      format: 'uuid',
      description: 'UUID assigned to this report at generation time.',
    },
    generatedAt: {
      type: 'string',
      format: 'date-time',
      description: 'ISO 8601 timestamp of report generation.',
    },
    generatedBy: {
      type: 'string',
      format: 'uuid',
      description: 'UUID of the admin user who requested the report.',
    },
    orgId: {
      type: 'string',
      format: 'uuid',
      description: 'UUID of the organisation this report covers.',
    },
    orgName: {
      type: 'string',
      minLength: 1,
      description: 'Human-readable name of the organisation.',
    },
    reportPeriod: {
      type: 'object',
      required: ['from', 'to'],
      additionalProperties: false,
      description: 'Inclusive date range covered by this report.',
      properties: {
        from: {
          type: 'string',
          format: 'date-time',
          description: 'Start of report period (inclusive), ISO 8601.',
        },
        to: {
          type: 'string',
          format: 'date-time',
          description: 'End of report period (inclusive), ISO 8601.',
        },
      },
    },
    regulatoryFramework: {
      type: 'array',
      items: { type: 'string', enum: ['GDPR', 'CCPA'] },
      minItems: 1,
      uniqueItems: true,
      description: 'Regulatory frameworks this report addresses.',
    },
    article30Record: {
      ...article30RecordSchema,
      description: 'GDPR Article 30 Record of Processing Activities for this organisation.',
    },
    dataSubjects: {
      type: 'array',
      items: dataSubjectRecordSchema,
      description: 'Per-subject personal data records.',
    },
    processingModels: {
      type: 'array',
      items: processingModelRecordSchema,
      description: 'Per-AI-model processing breakdown within the report period.',
    },
    consentRecords: {
      type: 'array',
      items: consentRecordSchema,
      description: 'Consent records covering all subjects and models.',
    },
    deletionRecords: {
      type: 'array',
      items: deletionRecordSchema,
      description: 'Deletion/erasure log (GDPR Article 17) for the period.',
    },
    ccpaDisclosures: {
      ...ccpaDisclosuresSchema,
      description: 'CCPA-specific disclosure and opt-out information.',
    },
    summary: {
      ...reportSummarySchema,
      description: 'Aggregated statistics for the report.',
    },
  },
};

// ---------------------------------------------------------------------------
// Compiled AJV validator (exported for reuse in tests and service layer)
// ---------------------------------------------------------------------------

/**
 * Pre-compiled AJV validator for ComplianceReport objects.
 *
 * Usage:
 *   const valid = validateComplianceReport(report);
 *   if (!valid) console.error(validateComplianceReport.errors);
 */
let _validator: ReturnType<Ajv['compile']> | null = null;

export function getComplianceReportValidator(): ReturnType<Ajv['compile']> {
  if (_validator) return _validator;

  const ajv = new Ajv({
    allErrors: true,
    strict: true,
    strictSchema: true,
  });

  // ajv-formats adds 'date-time', 'uuid', 'email', etc.
  addFormats(ajv);

  _validator = ajv.compile(COMPLIANCE_REPORT_JSON_SCHEMA);
  return _validator;
}

/**
 * Validate a plain object against the ComplianceReport JSON Schema.
 * Returns an object with `valid` boolean and `errors` array.
 */
export function validateComplianceReport(data: unknown): {
  valid: boolean;
  errors: Array<{ instancePath: string; message: string }>;
} {
  const validate = getComplianceReportValidator();
  const valid = validate(data) as boolean;
  const errors = valid
    ? []
    : (validate.errors ?? []).map((e) => ({
        instancePath: e.instancePath ?? '',
        message: e.message ?? 'Validation error',
      }));
  return { valid, errors };
}

// ---------------------------------------------------------------------------
// Type guard
// ---------------------------------------------------------------------------

/**
 * Type guard: returns true if `data` is a structurally valid ComplianceReport.
 * This performs full JSON Schema validation at runtime.
 */
export function isComplianceReport(data: unknown): data is ComplianceReport {
  return validateComplianceReport(data).valid;
}

// ---------------------------------------------------------------------------
// Factory helpers (useful for tests and report.service.ts)
// ---------------------------------------------------------------------------

/**
 * Create a minimal empty ComplianceReport shell with correct types.
 * Callers must fill in all required fields before use.
 */
export function createEmptyComplianceReport(overrides: Partial<ComplianceReport> = {}): ComplianceReport {
  const now = new Date().toISOString();
  return {
    reportId: '',
    generatedAt: now,
    generatedBy: '',
    orgId: '',
    orgName: '',
    reportPeriod: { from: now, to: now },
    regulatoryFramework: ['GDPR'],
    article30Record: {
      controllerName: '',
      controllerContact: '',
      processingActivityName: 'AI Context Processing',
      description: '',
      dataSubjectCategories: [],
      dataCategories: [],
      processingPurposes: [],
      legalBasis: 'not_determined',
      thirdCountryTransfers: [],
      securityMeasures: [],
      retentionPolicy: '',
    },
    dataSubjects: [],
    processingModels: [],
    consentRecords: [],
    deletionRecords: [],
    ccpaDisclosures: {
      categoriesSold: [],
      categoriesDisclosed: [],
      optOutRecords: [],
    },
    summary: {
      totalDataSubjects: 0,
      totalContextElements: 0,
      consentedSubjects: 0,
      pendingDeletions: 0,
      deletionsCompleted: 0,
      sensitiveDataSubjects: 0,
      modelsWithData: 0,
    },
    ...overrides,
  };
}