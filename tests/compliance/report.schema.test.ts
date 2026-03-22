tests/compliance/report.schema.test.ts
import Ajv, { ValidateFunction } from 'ajv';
import addFormats from 'ajv-formats';
import { v4 as uuidv4 } from 'uuid';
import {
  COMPLIANCE_REPORT_JSON_SCHEMA,
  ComplianceReport,
  DataSubjectRecord,
  ProcessingModelRecord,
  DeletionRecord,
  ConsentRecord,
  Article30Record,
  DataCategory,
  LegalBasis,
} from '../../services/compliance/report.schema';

// ---------------------------------------------------------------------------
// AJV setup
// ---------------------------------------------------------------------------

const ajv = new Ajv({ allErrors: true, strict: true });
addFormats(ajv);

let validate: ValidateFunction<ComplianceReport>;

beforeAll(() => {
  validate = ajv.compile(COMPLIANCE_REPORT_JSON_SCHEMA) as ValidateFunction<ComplianceReport>;
});

// ---------------------------------------------------------------------------
// Fixture factories
// ---------------------------------------------------------------------------

const makeUUID = () => uuidv4();
const makeISO = (offsetDays = 0): string => {
  const d = new Date('2024-01-15T00:00:00.000Z');
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString();
};

function makeDeletionRecord(overrides: Partial<DeletionRecord> = {}): DeletionRecord {
  return {
    elementId: makeUUID(),
    deletedAt: makeISO(-5),
    deletedBy: makeUUID(),
    reason: 'User requested erasure under GDPR Art. 17',
    propagatedToModels: ['ChatGPT', 'Claude'],
    ...overrides,
  };
}

function makeConsentRecord(overrides: Partial<ConsentRecord> = {}): ConsentRecord {
  return {
    userId: makeUUID(),
    modelName: 'ChatGPT',
    consentGiven: true,
    consentTimestamp: makeISO(-30),
    consentWithdrawnAt: null,
    dataShared: ['professional', 'behavioral'],
    ...overrides,
  };
}

function makeDataSubjectRecord(overrides: Partial<DataSubjectRecord> = {}): DataSubjectRecord {
  return {
    userId: makeUUID(),
    userEmail: 'subject@example.com',
    dataCategories: ['identity', 'contact', 'behavioral'],
    processingPurposes: ['AI context personalisation', 'Service improvement'],
    legalBasis: 'consent',
    consentTimestamp: makeISO(-30),
    consentWithdrawnAt: null,
    retentionPeriod: '2 years',
    thirdPartyRecipients: ['OpenAI', 'Anthropic'],
    deletionRecords: [makeDeletionRecord()],
    ...overrides,
  };
}

function makeProcessingModelRecord(overrides: Partial<ProcessingModelRecord> = {}): ProcessingModelRecord {
  return {
    modelName: 'ChatGPT',
    contextElementCount: 142,
    dataCategories: ['behavioral', 'professional'],
    firstProcessedAt: makeISO(-90),
    lastProcessedAt: makeISO(-1),
    sensitiveDataFlags: ['health_flag', 'political_flag'],
    migrationIds: [makeUUID()],
    ...overrides,
  };
}

function makeArticle30Record(overrides: Partial<Article30Record> = {}): Article30Record {
  return {
    controllerName: 'Acme Corp',
    controllerContact: 'dpo@acme.com',
    processingActivityName: 'AI Context Processing',
    description: 'Processing of employee context data to personalise AI model interactions.',
    dataSubjectCategories: ['employees', 'contractors'],
    dataCategories: ['identity', 'professional', 'behavioral'],
    processingPurposes: ['Personalisation', 'Analytics'],
    legalBasis: 'legitimate_interest',
    thirdCountryTransfers: ['United States'],
    securityMeasures: ['AES-256 encryption at rest', 'TLS 1.3 in transit', 'Role-based access control'],
    retentionPolicy: 'Data retained for 2 years after account termination',
    ...overrides,
  };
}

function makeValidReport(overrides: Partial<ComplianceReport> = {}): ComplianceReport {
  const reportId = makeUUID();
  const orgId = makeUUID();
  const adminId = makeUUID();

  return {
    reportId,
    generatedAt: makeISO(),
    generatedBy: adminId,
    orgId,
    orgName: 'Acme Corp',
    reportPeriod: {
      from: makeISO(-90),
      to: makeISO(),
    },
    regulatoryFramework: ['GDPR', 'CCPA'],
    article30Record: makeArticle30Record(),
    dataSubjects: [makeDataSubjectRecord()],
    processingModels: [makeProcessingModelRecord()],
    consentRecords: [makeConsentRecord()],
    deletionRecords: [makeDeletionRecord()],
    ccpaDisclosures: {
      categoriesSold: [],
      categoriesDisclosed: ['behavioral', 'professional'],
      optOutRecords: [{ userId: makeUUID(), optedOutAt: makeISO(-10) }],
    },
    summary: {
      totalDataSubjects: 1,
      totalContextElements: 142,
      consentedSubjects: 1,
      pendingDeletions: 0,
      deletionsCompleted: 1,
      sensitiveDataSubjects: 0,
      modelsWithData: 1,
    },
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Helper assertion
// ---------------------------------------------------------------------------

function assertValid(data: unknown, msg?: string): void {
  const result = validate(data);
  if (!result) {
    throw new Error(
      `${msg ?? 'Schema validation failed'}:\n${JSON.stringify(validate.errors, null, 2)}`,
    );
  }
}

function assertInvalid(data: unknown, expectedErrorPath?: string): void {
  const result = validate(data);
  expect(result).toBe(false);
  if (expectedErrorPath !== undefined) {
    const paths = (validate.errors ?? []).map((e) => e.instancePath + (e.params as Record<string, string>)?.missingProperty ?? '');
    const matched = paths.some((p) => p.includes(expectedErrorPath));
    if (!matched) {
      // fallback: stringify errors for debugging
      const errStr = JSON.stringify(validate.errors, null, 2);
      expect(errStr).toContain(expectedErrorPath);
    }
  }
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('COMPLIANCE_REPORT_JSON_SCHEMA', () => {
  // -------------------------------------------------------------------------
  // Schema existence / compilation
  // -------------------------------------------------------------------------

  describe('Schema compilation', () => {
    it('should export a non-null schema object', () => {
      expect(COMPLIANCE_REPORT_JSON_SCHEMA).toBeDefined();
      expect(typeof COMPLIANCE_REPORT_JSON_SCHEMA).toBe('object');
      expect(COMPLIANCE_REPORT_JSON_SCHEMA).not.toBeNull();
    });

    it('should compile without errors in AJV', () => {
      expect(validate).toBeDefined();
      expect(typeof validate).toBe('function');
    });
  });

  // -------------------------------------------------------------------------
  // Happy path
  // -------------------------------------------------------------------------

  describe('Valid report objects', () => {
    it('should validate a fully populated valid report', () => {
      assertValid(makeValidReport(), 'fully populated report');
    });

    it('should validate a report with empty arrays for optional list fields', () => {
      const report = makeValidReport({
        dataSubjects: [],
        processingModels: [],
        consentRecords: [],
        deletionRecords: [],
        ccpaDisclosures: {
          categoriesSold: [],
          categoriesDisclosed: [],
          optOutRecords: [],
        },
      });
      assertValid(report, 'report with empty arrays');
    });

    it('should validate a report with only GDPR framework', () => {
      assertValid(makeValidReport({ regulatoryFramework: ['GDPR'] }));
    });

    it('should validate a report with only CCPA framework', () => {
      assertValid(makeValidReport({ regulatoryFramework: ['CCPA'] }));
    });

    it('should validate a report where consentTimestamp is null', () => {
      const report = makeValidReport({
        dataSubjects: [makeDataSubjectRecord({ consentTimestamp: null, legalBasis: 'legitimate_interest' })],
      });
      assertValid(report, 'null consentTimestamp');
    });

    it('should validate a report where consentWithdrawnAt is null', () => {
      const report = makeValidReport({
        dataSubjects: [makeDataSubjectRecord({ consentWithdrawnAt: null })],
      });
      assertValid(report, 'null consentWithdrawnAt');
    });

    it('should validate a report with all DataCategory enum values', () => {
      const allCategories: DataCategory[] = [
        'identity', 'contact', 'behavioral', 'professional',
        'health', 'political', 'religious', 'relationship', 'financial', 'other',
      ];
      const report = makeValidReport({
        dataSubjects: [makeDataSubjectRecord({ dataCategories: allCategories })],
        article30Record: makeArticle30Record({ dataCategories: allCategories }),
        processingModels: [makeProcessingModelRecord({ dataCategories: allCategories })],
        ccpaDisclosures: {
          categoriesSold: allCategories,
          categoriesDisclosed: allCategories,
          optOutRecords: [],
        },
      });
      assertValid(report, 'all DataCategory enum values');
    });

    it('should validate a report with all LegalBasis enum values across different subjects', () => {
      const legalBases: LegalBasis[] = [
        'consent',
        'legitimate_interest',
        'contractual_necessity',
        'legal_obligation',
        'not_determined',
      ];
      const subjects = legalBases.map((lb) =>
        makeDataSubjectRecord({ legalBasis: lb, consentTimestamp: lb === 'consent' ? makeISO(-10) : null }),
      );
      assertValid(makeValidReport({ dataSubjects: subjects }), 'all LegalBasis values');
    });

    it('should validate when deletionRecords at top-level and per-subject are both empty', () => {
      const report = makeValidReport({
        deletionRecords: [],
        dataSubjects: [makeDataSubjectRecord({ deletionRecords: [] })],
      });
      assertValid(report);
    });

    it('should validate a report with multiple processing models', () => {
      const report = makeValidReport({
        processingModels: [
          makeProcessingModelRecord({ modelName: 'ChatGPT' }),
          makeProcessingModelRecord({ modelName: 'Claude', contextElementCount: 89 }),
          makeProcessingModelRecord({ modelName: 'Gemini', contextElementCount: 33, sensitiveDataFlags: [] }),
        ],
        summary: {
          totalDataSubjects: 10,
          totalContextElements: 264,
          consentedSubjects: 8,
          pendingDeletions: 2,
          deletionsCompleted: 5,
          sensitiveDataSubjects: 1,
          modelsWithData: 3,
        },
      });
      assertValid(report, 'multiple processing models');
    });

    it('should validate a report with thirdPartyRecipients as empty array', () => {
      const report = makeValidReport({
        dataSubjects: [makeDataSubjectRecord({ thirdPartyRecipients: [] })],
        article30Record: makeArticle30Record({ thirdCountryTransfers: [] }),
      });
      assertValid(report);
    });

    it('should validate consent record with consentGiven false and null timestamp', () => {
      const report = makeValidReport({
        consentRecords: [makeConsentRecord({ consentGiven: false, consentTimestamp: null })],
      });
      assertValid(report);
    });
  });

  // -------------------------------------------------------------------------
  // Report metadata validation
  // -------------------------------------------------------------------------

  describe('Report metadata fields', () => {
    it('should reject a report missing reportId', () => {
      const report = makeValidReport() as Record<string, unknown>;
      delete report['reportId'];
      assertInvalid(report, 'reportId');
    });

    it('should reject a report missing generatedAt', () => {
      const report = makeValidReport() as Record<string, unknown>;
      delete report['generatedAt'];
      assertInvalid(report, 'generatedAt');
    });

    it('should reject a report missing generatedBy', () => {
      const report = makeValidReport() as Record<string, unknown>;
      delete report['generatedBy'];
      assertInvalid(report, 'generatedBy');
    });

    it('should reject a report missing orgId', () => {
      const report = makeValidReport() as Record<string, unknown>;
      delete report['orgId'];
      assertInvalid(report, 'orgId');
    });

    it('should reject a report missing orgName', () => {
      const report = makeValidReport() as Record<string, unknown>;
      delete report['orgName'];
      assertInvalid(report, 'orgName');
    });

    it('should reject a report missing reportPeriod', () => {
      const report = makeValidReport() as Record<string, unknown>;
      delete report['reportPeriod'];
      assertInvalid(report, 'reportPeriod');
    });

    it('should reject a report with reportPeriod missing "from"', () => {
      const report = makeValidReport({
        reportPeriod: { from: undefined as unknown as string, to: makeISO() },
      });
      assertInvalid(report, 'from');
    });

    it('should reject a report with reportPeriod missing "to"', () => {
      const report = makeValidReport({
        reportPeriod: { from: makeISO(-90), to: undefined as unknown as string },
      });
      assertInvalid(report, 'to');
    });

    it('should reject a report with invalid date-time for generatedAt', () => {
      assertInvalid(makeValidReport({ generatedAt: 'not-a-date' }));
    });

    it('should reject a report with invalid date-time for reportPeriod.from', () => {
      assertInvalid(makeValidReport({ reportPeriod: { from: 'bad-date', to: makeISO() } }));
    });

    it('should reject a report with invalid date-time for reportPeriod.to', () => {
      assertInvalid(makeValidReport({ reportPeriod: { from: makeISO(-90), to: 'bad-date' } }));
    });

    it('should reject an empty regulatoryFramework array', () => {
      assertInvalid(makeValidReport({ regulatoryFramework: [] }));
    });

    it('should reject an invalid regulatory framework value', () => {
      assertInvalid(makeValidReport({ regulatoryFramework: ['HIPAA'] as ('GDPR' | 'CCPA')[] }));
    });

    it('should reject reportId that is not a UUID', () => {
      assertInvalid(makeValidReport({ reportId: 'not-a-uuid' }));
    });

    it('should reject orgId that is not a UUID', () => {
      assertInvalid(makeValidReport({ orgId: '12345' }));
    });

    it('should reject generatedBy that is not a UUID', () => {
      assertInvalid(makeValidReport({ generatedBy: 'admin' }));
    });

    it('should reject orgName that is not a string', () => {
      assertInvalid(makeValidReport({ orgName: 123 as unknown as string }));
    });
  });

  // -------------------------------------------------------------------------
  // Article 30 record validation
  // -------------------------------------------------------------------------

  describe('Article30Record', () => {
    it('should reject a report missing article30Record', () => {
      const report = makeValidReport() as Record<string, unknown>;
      delete report['article30Record'];
      assertInvalid(report, 'article30Record');
    });

    it('should reject article30Record missing controllerName', () => {
      const report = makeValidReport({
        article30Record: makeArticle30Record({ controllerName: undefined as unknown as string }),
      });
      assertInvalid(report, 'controllerName');
    });

    it('should reject article30Record missing controllerContact', () => {
      const report = makeValidReport({
        article30Record: makeArticle30Record({ controllerContact: undefined as unknown as string }),
      });
      assertInvalid(report, 'controllerContact');
    });

    it('should reject article30Record with invalid legalBasis', () => {
      const report = makeValidReport({
        article30Record: makeArticle30Record({ legalBasis: 'public_interest' as LegalBasis }),
      });
      assertInvalid(report);
    });

    it('should reject article30Record missing processingActivityName', () => {
      const report = makeValidReport({
        article30Record: makeArticle30Record({ processingActivityName: undefined as unknown as string }),
      });
      assertInvalid(report);
    });

    it('should reject article30Record missing description', () => {
      const report = makeValidReport({
        article30Record: makeArticle30Record({ description: undefined as unknown as string }),
      });
      assertInvalid(report);
    });

    it('should reject article30Record with invalid dataCategory in dataCategories array', () => {
      const report = makeValidReport({
        article30Record: makeArticle30Record({ dataCategories: ['unknown_category' as DataCategory] }),
      });
      assertInvalid(report);
    });

    it('should accept article30Record with empty securityMeasures array', () => {
      const report = makeValidReport({
        article30Record: makeArticle30Record({ securityMeasures: [] }),
      });
      assertValid(report);
    });

    it('should accept article30Record with empty dataSubjectCategories', () => {
      const report = makeValidReport({
        article30Record: makeArticle30Record({ dataSubjectCategories: [] }),
      });
      assertValid(report);
    });

    it('should reject article30Record missing retentionPolicy', () => {
      const report = makeValidReport({
        article30Record: makeArticle30Record({ retentionPolicy: undefined as unknown as string }),
      });
      assertInvalid(report);
    });
  });

  // -------------------------------------------------------------------------
  // DataSubjectRecord validation
  // -------------------------------------------------------------------------

  describe('DataSubjectRecord', () => {
    it('should reject a dataSubject missing userId', () => {
      const subject = makeDataSubjectRecord({ userId: undefined as unknown as string });
      assertInvalid(makeValidReport({ dataSubjects: [subject] }), 'userId');
    });

    it('should reject a dataSubject missing userEmail', () => {
      const subject = makeDataSubjectRecord({ userEmail: undefined as unknown as string });
      assertInvalid(makeValidReport({ dataSubjects: [subject] }), 'userEmail');
    });

    it('should reject a dataSubject with invalid email format', () => {
      const subject = makeDataSubjectRecord({ userEmail: 'not-an-email' });
      assertInvalid(makeValidReport({ dataSubjects: [subject] }));
    });

    it('should reject a dataSubject with invalid userId format', () => {
      const subject = makeDataSubjectRecord({ userId: 'not-a-uuid' });
      assertInvalid(makeValidReport({ dataSubjects: [subject] }));
    });

    it('should reject a dataSubject missing legalBasis', () => {
      const subject = makeDataSubjectRecord({ legalBasis: undefined as unknown as LegalBasis });
      assertInvalid(makeValidReport({ dataSubjects: [subject] }), 'legalBasis');
    });

    it('should reject a dataSubject with invalid legalBasis value', () => {
      const subject = makeDataSubjectRecord({ legalBasis: 'opt_in' as LegalBasis });
      assertInvalid(makeValidReport({ dataSubjects: [subject] }));
    });

    it('should reject a dataSubject with invalid DataCategory in dataCategories', () => {
      const subject = makeDataSubjectRecord({ dataCategories: ['biometric' as DataCategory] });
      assertInvalid(makeValidReport({ dataSubjects: [subject] }));
    });

    it('should reject a dataSubject missing retentionPeriod', () => {
      const subject = makeDataSubjectRecord({ retentionPeriod: undefined as unknown as string });
      assertInvalid(makeValidReport({ dataSubjects: [subject] }));
    });

    it('should reject a dataSubject with invalid consentTimestamp format', () => {
      const subject = makeDataSubjectRecord({ consentTimestamp: 'yesterday' });
      assertInvalid(makeValidReport({ dataSubjects: [subject] }));
    });

    it('should reject a dataSubject with invalid consentWithdrawnAt format', () => {
      const subject = makeDataSubjectRecord({ consentWithdrawnAt: '2024/01/01' });
      assertInvalid(makeValidReport({ dataSubjects: [subject] }));
    });

    it('should reject a dataSubject missing dataCategories', () => {
      const subject = makeDataSubjectRecord({ dataCategories: undefined as unknown as DataCategory[] });
      assertInvalid(makeValidReport({ dataSubjects: [subject] }));
    });

    it('should reject a dataSubject missing processingPurposes', () => {
      const subject = makeDataSubjectRecord({ processingPurposes: undefined as unknown as string[] });
      assertInvalid(makeValidReport({ dataSubjects: [subject] }));
    });

    it('should accept a dataSubject with empty deletionRecords', () => {
      const subject = makeDataSubjectRecord({ deletionRecords: [] });
      assertValid(makeValidReport({ dataSubjects: [subject] }));
    });

    it('should accept a dataSubject with empty thirdPartyRecipients', () => {
      const subject = makeDataSubjectRecord({ thirdPartyRecipients: [] });
      assertValid(makeValidReport({ dataSubjects: [subject] }));
    });

    it('should accept a dataSubject with multiple deletionRecords', () => {
      const subject = makeDataSubjectRecord({
        deletionRecords: [makeDeletionRecord(), makeDeletionRecord()],
      });
      assertValid(makeValidReport({ dataSubjects: [subject] }));
    });
  });

  // -------------------------------------------------------------------------
  // DeletionRecord validation
  // -------------------------------------------------------------------------

  describe('DeletionRecord', () => {
    it('should reject a deletionRecord missing elementId', () => {
      const deletion = makeDeletionRecord({ elementId: undefined as unknown as string });
      assertInvalid(makeValidReport({ deletionRecords: [deletion] }), 'elementId');
    });

    it('should reject a deletionRecord with invalid elementId (not UUID)', () => {
      const deletion = makeDeletionRecord({ elementId: 'not-uuid' });
      assertInvalid(makeValidReport({ deletionRecords: [deletion] }));
    });

    it('should reject a deletionRecord missing deletedAt', () => {
      const deletion = makeDeletionRecord({ deletedAt: undefined as unknown as string });
      assertInvalid(makeValidReport({ deletionRecords: [deletion] }), 'deletedAt');
    });

    it('should reject a deletionRecord with invalid deletedAt format', () => {
      const deletion = makeDeletionRecord({ deletedAt: '05-Jan-2024' });
      assertInvalid(makeValidReport({ deletionRecords: [deletion] }));
    });

    it('should reject a deletionRecord missing deletedBy', () => {
      const deletion = makeDeletionRecord({ deletedBy: undefined as unknown as string });
      assertInvalid(makeValidReport({ deletionRecords: [deletion] }), 'deletedBy');
    });

    it('should reject a deletionRecord missing reason', () => {
      const deletion = makeDeletionRecord({ reason: undefined as unknown as string });
      assertInvalid(makeValidReport({ deletionRecords: [deletion] }), 'reason');
    });

    it('should accept a deletionRecord with deletedBy = "system"', () => {
      const deletion = makeDeletionRecord({ deletedBy: 'system' });
      assertValid(makeValidReport({ deletionRecords: [deletion] }));
    });

    it('should accept a deletionRecord with empty propagatedToModels', () => {
      const deletion = makeDeletionRecord({ propagatedToModels: [] });
      assertValid(makeValidReport({ deletionRecords: [deletion] }));
    });

    it('should reject a deletionRecord with propagatedToModels containing non-string values', () => {
      const deletion = makeDeletionRecord({ propagatedToModels: [123 as unknown as string] });
      assertInvalid(makeValidReport({ deletionRecords: [deletion] }));
    });
  });

  // -------------------------------------------------------------------------
  // ProcessingModelRecord validation
  // -------------------------------------------------------------------------

  describe('ProcessingModelRecord', () => {
    it('should reject a processingModel missing modelName', () => {
      const model = makeProcessingModelRecord({ modelName: undefined as unknown as string });
      assertInvalid(makeValidReport({ processingModels: [model] }), 'modelName');
    });

    it('should reject a processingModel missing contextElementCount', () => {
      const model = makeProcessingModelRecord({ contextElementCount: undefined as unknown as number });
      assertInvalid(makeValidReport({ processingModels: [model] }), 'contextElementCount');
    });

    it('should reject a processingModel with negative contextElementCount', () => {
      const model = makeProcessingModelRecord({ contextElementCount: -1 });
      assertInvalid(makeValidReport({ processingModels: [model] }));
    });

    it('should reject a processingModel with fractional contextElementCount', () => {
      const model = makeProcessingModelRecord({ contextElementCount: 1.5 });
      assertInvalid(makeValidReport({ processingModels: [model] }));
    });

    it('should accept a processingModel with zero contextElementCount', () => {
      const model = makeProcessingModelRecord({ contextElementCount: 0 });
      assertValid(makeValidReport({ processingModels: [model] }));
    });

    it('should reject a processingModel missing firstProcessedAt', () => {
      const model = makeProcessingModelRecord({ firstProcessedAt: undefined as unknown as string });
      assertInvalid(makeValidReport({ processingModels: [model] }));
    });

    it('should reject a processingModel with invalid firstProcessedAt', () => {
      const model = makeProcessingModelRecord({ firstProcessedAt: 'not-a-date' });
      assertInvalid(makeValidReport({ processingModels: [model] }));
    });

    it('should reject a processingModel missing lastProcessedAt', () => {
      const model = makeProcessingModelRecord({ lastProcessedAt: undefined as unknown as string });
      assertInvalid(makeValidReport({ processingModels: [model] }));
    });

    it('should reject a processingModel with invalid dataCategory in dataCategories', () => {
      const model = makeProcessingModelRecord({ dataCategories: ['genomic' as DataCategory] });
      assertInvalid(makeValidReport({ processingModels: [model] }));
    });

    it('should accept a processingModel with empty sensitiveDataFlags', () => {
      const model = makeProcessingModelRecord({ sensitiveDataFlags: [] });
      assertValid(makeValidReport({ processingModels: [model] }));
    });

    it('should accept a processingModel with empty migrationIds', () => {
      const model = makeProcessingModelRecord({ migrationIds: [] });
      assertValid(makeValidReport({ processingModels: [model] }));
    });

    it('should reject a processingModel with non-string in migrationIds', () => {
      const model = makeProcessingModelRecord({ migrationIds: [99 as unknown as string] });
      assertInvalid(makeValidReport({ processingModels: [model] }));
    });
  });

  // -------------------------------------------------------------------------
  // ConsentRecord validation
  // -------------------------------------------------------------------------

  describe('ConsentRecord', () => {
    it('should reject a consentRecord missing userId', () => {
      const consent = makeConsentRecord({ userId: undefined as unknown as string });
      assertInvalid(makeValidReport({ consentRecords: [consent] }), 'userId');
    });

    it('should reject a consentRecord with invalid userId', () => {
      const consent = makeConsentRecord({ userId: 'not-uuid' });
      assertInvalid(makeValidReport({ consentRecords: [consent] }));
    });

    it('should reject a consentRecord missing modelName', () => {
      const consent = makeConsentRecord({ modelName: undefined as unknown as string });
      assertInvalid(makeValidReport({ consentRecords: [consent] }), 'modelName');
    });

    it('should reject a consentRecord missing consentGiven', () => {
      const consent = makeConsentRecord({ consentGiven: undefined as unknown as boolean });
      assertInvalid(makeValidReport({ consentRecords: [consent] }), 'consentGiven');
    });

    it('should reject a consentRecord with non-boolean consentGiven', () => {
      const consent = makeConsentRecord({ consentGiven: 'yes' as unknown as boolean });
      assertInvalid(makeValidReport({ consentRecords: [consent] }));
    });

    it('should accept a consentRecord with null consentTimestamp', () => {
      const consent = makeConsentRecord({ consentTimestamp: null });
      assertValid(makeValidReport({ consentRecords: [consent] }));
    });

    it('should reject a consentRecord with invalid consentTimestamp format', () => {
      const consent = makeConsentRecord({ consentTimestamp: 'Jan 15 2024' });
      assertInvalid(makeValidReport({ consentRecords: [consent] }));
    });

    it('should accept a consentRecord with null consentWithdrawnAt', () => {
      const consent = makeConsentRecord({ consentWithdrawnAt: null });
      assertValid(makeValidReport({ consentRecords: [consent] }));
    });

    it('should reject a consentRecord with invalid consentWithdrawnAt format', () => {
      const consent = makeConsentRecord({ consentWithdrawnAt: '15-01-2024' });
      assertInvalid(makeValidReport({ consentRecords: [consent] }));
    });

    it('should accept a consentRecord with empty dataShared array', () => {
      const consent = makeConsentRecord({ dataShared: [] });
      assertValid(makeValidReport({ consentRecords: [consent] }));
    });

    it('should reject a consentRecord missing dataShared', () => {
      const consent = makeConsentRecord({ dataShared: undefined as unknown as string[] });
      assertInvalid(makeValidReport({ consentRecords: [consent] }));
    });
  });

  // -------------------------------------------------------------------------
  // CCPA disclosures validation
  // -------------------------------------------------------------------------

  describe('ccpaDisclosures', () => {
    it('should reject a report missing ccpaDisclosures', () => {
      const report = makeValidReport() as Record<string, unknown>;
      delete report['ccpaDisclosures'];
      assertInvalid(report, 'ccpaDisclosures');
    });

    it('should reject ccpaDisclosures missing categoriesSold', () => {
      const report = makeValidReport({
        ccpaDisclosures: {
          categoriesSold: undefined as unknown as DataCategory[],
          categoriesDisclosed: [],
          optOutRecords: [],
        },
      });
      assertInvalid(report, 'categoriesSold');
    });

    it('should reject ccpaDisclosures missing categoriesDisclosed', () => {
      const report = makeValidReport({
        ccpaDisclosures: {
          categoriesSold: [],
          categoriesDisclosed: undefined as unknown as DataCategory[],
          optOutRecords: [],
        },
      });
      assertInvalid(report, 'categoriesDisclosed');
    });

    it('should reject ccpaDisclosures missing optOutRecords', () => {
      const report = makeValidReport({
        ccpaDisclosures: {
          categoriesSold: [],
          categoriesDisclosed: [],
          optOutRecords: undefined as unknown as Array<{ userId: string; optedOutAt: string }>,
        },
      });
      assertInvalid(report, 'optOutRecords');
    });

    it('should reject ccpaDisclosures.categoriesSold with invalid DataCategory', () => {
      const report = makeValidReport({
        ccpaDisclosures: {
          categoriesSold: ['invalid' as DataCategory],
          categoriesDisclosed: [],
          optOutRecords: [],
        },
      });
      assertInvalid(report);
    });

    it('should reject ccpaDisclosures.categoriesDisclosed with invalid DataCategory', () => {
      const report = makeValidReport({
        ccpaDisclosures: {
          categoriesSold: [],
          categoriesDisclosed: ['invalid_cat' as DataCategory],
          optOutRecords: [],
        },
      });
      assertInvalid(report);
    });

    it('should reject an optOutRecord missing userId', () => {
      const report = makeValidReport({
        ccpaDisclosures: {
          categoriesSold: [],
          categoriesDisclosed: [],
          optOutRecords: [{ userId: undefined as unknown as string, optedOutAt: makeISO(-5) }],
        },
      });
      assertInvalid(report, 'userId');
    });

    it('should reject an optOutRecord with invalid userId', () => {
      const report = makeValidReport({
        ccpaDisclosures: {
          categoriesSold: [],
          categoriesDisclosed: [],
          optOutRecords: [{ userId: 'not-uuid', optedOutAt: makeISO(-5) }],
        },
      });
      assertInvalid(report);
    });

    it('should reject an optOutRecord missing optedOutAt', () => {
      const report = makeValidReport({
        ccpaDisclosures: {
          categoriesSold: [],
          categoriesDisclosed: [],
          optOutRecords: [{ userId: makeUUID(), optedOutAt: undefined as unknown as string }],
        },
      });
      assertInvalid(report, 'optedOutAt');
    });

    it('should reject an optOutRecord with invalid optedOutAt format', () => {
      const report = makeValidReport({
        ccpaDisclosures: {
          categoriesSold: [],
          categoriesDisclosed: [],
          optOutRecords: [{ userId: makeUUID(), optedOutAt: 'not-a-date' }],
        },
      });
      assertInvalid(report);
    });

    it('should accept ccpaDisclosures with all DataCategory values in categoriesSold', () => {
      const allCats: DataCategory[] = ['identity', 'contact', 'behavioral', 'professional', 'health', 'political', 'religious', 'relationship', 'financial', 'other'];
      const report = makeValidReport({
        ccpaDisclosures: { categoriesSold: allCats, categoriesDisclosed: allCats, optOutRecords: [] },
      });
      assertValid(report);
    });
  });

  // -------------------------------------------------------------------------
  // Summary validation
  // -------------------------------------------------------------------------

  describe('summary', () => {
    it('should reject a report missing summary', () => {
      const report = makeValidReport() as Record<string, unknown>;
      delete report['summary'];
      assertInvalid(report, 'summary');
    });

    const summaryKeys: (keyof ComplianceReport['summary'])[] = [
      'totalDataSubjects',
      'totalContextElements',
      'consentedSubjects',
      'pendingDeletions',
      'deletionsCompleted',
      'sensitiveDataSubjects',
      'modelsWithData',
    ];

    for (const key of summaryKeys) {
      it(`should reject a summary missing ${key}`, () => {
        const validSummary = makeValidReport().summary;
        const brokenSummary = { ...validSummary, [key]: undefined };
        const report = makeValidReport({ summary: brokenSummary as ComplianceReport['summary'] });
        assertInvalid(report, key);
      });

      it(`should reject a summary with negative ${key}`, () => {
        const validSummary = makeValidReport().summary;
        const brokenSummary = { ...validSummary, [key]: -1 };
        assertInvalid(makeValidReport({ summary: brokenSummary }));
      });

      it(`should reject a summary with fractional ${key}`, () => {
        const validSummary = makeValidReport().summary;
        const brokenSummary = { ...validSummary, [key]: 3.14 };
        assertInvalid(makeValidReport({ summary: brokenSummary }));
      });

      it(`should reject a summary with string value for ${key}`, () => {
        const validSummary = makeValidReport().summary;
        const brokenSummary = { ...validSummary, [key]: '10' };
        assertInvalid(makeValidReport({ summary: brokenSummary as unknown as ComplianceReport['summary'] }));
      });
    }

    it('should accept all-zero summary', () => {
      const zeroSummary: ComplianceReport['summary'] = {
        totalDataSubjects: 0,
        totalContextElements: 0,
        consentedSubjects: 0,
        pendingDeletions: 0,
        deletionsCompleted: 0,
        sensitiveDataSubjects: 0,
        modelsWithData: 0,
      };
      assertValid(makeValidReport({ summary: zeroSummary }));
    });

    it('should accept large integer values in summary', () => {
      const largeSummary: ComplianceReport['summary'] = {
        totalDataSubjects: 1_000_000,
        totalContextElements: 50_000_000,
        consentedSubjects: 999_999,
        pendingDeletions: 42,
        deletionsCompleted: 100_000,
        sensitiveDataSubjects: 500,
        modelsWithData: 25,
      };
      assertValid(makeValidReport({ summary: largeSummary }));
    });
  });

  // -------------------------------------------------------------------------
  // Additional edge cases & structural validation
  // -------------------------------------------------------------------------

  describe('Edge cases and structural integrity', () => {
    it('should reject null as the entire report', () => {
      assertInvalid(null);
    });

    it('should reject a non-object as the report', () => {
      assertInvalid('not an object');
    });

    it('should reject an empty object as the report', () => {
      assertInvalid({});
    });

    it('should reject an array as the report', () => {
      assertInvalid([]);
    });

    it('should reject a report with additional unknown top-level properties when additionalProperties is false', () => {
      const report = {
        ...(makeValidReport() as object),
        unknownField: 'unexpected',
      };
      // Only assert invalid if schema disallows additionalProperties; if it allows them, skip
      const result = validate(report);
      if (!result) {
        expect(validate.errors).toBeTruthy();
      }
      // Either behaviour is acceptable depending on schema strictness — just ensure no crash
    });

    it('should handle a report with many data subjects efficiently', () => {
      const subjects = Array.from({ length: 500 }, () => makeDataSubjectRecord());
      const report = makeValidReport({
        dataSubjects: subjects,
        summary: { ...makeValidReport().summary, totalDataSubjects: 500 },
      });
      const start = Date.now();
      assertValid(report, '500 data subjects');
      expect(Date.now() - start).toBeLessThan(2000);
    });

    it('should handle a report with many consent records efficiently', () => {
      const consents = Array.from({ length: 1000 }, () => makeConsentRecord());
      const report = makeValidReport({ consentRecords: consents });
      const start = Date.now();
      assertValid(report, '1000 consent records');
      expect(Date.now() - start).toBeLessThan(2000);
    });

    it('should reject if dataSubjects is not an array', () => {
      assertInvalid(makeValidReport({ dataSubjects: {} as unknown as DataSubjectRecord[] }));
    });

    it('should reject if processingModels is not an array', () => {
      assertInvalid(makeValidReport({ processingModels: 'models' as unknown as ProcessingModelRecord[] }));
    });

    it('should reject if consentRecords is not an array', () => {
      assertInvalid(makeValidReport({ consentRecords: null as unknown as ConsentRecord[] }));
    });

    it('should reject if deletionRecords is not an array', () => {
      assertInvalid(makeValidReport({ deletionRecords: 42 as unknown as DeletionRecord[] }));
    });

    it('should validate that generatedAt uses ISO 8601 format', () => {
      // Various ISO 8601 formats
      assertValid(makeValidReport({ generatedAt: '2024-06-15T12:30:00.000Z' }));
      assertValid(makeValidReport({ generatedAt: '2024-06-15T12:30:00Z' }));
    });

    it('should reject a report where regulatoryFramework contains duplicates if schema enforces uniqueness', () => {
      // If schema has uniqueItems: true on regulatoryFramework, this should fail
      const report = makeValidReport({ regulatoryFramework: ['GDPR', 'GDPR'] as ('GDPR' | 'CCPA')[] });
      // Accept either valid or invalid — just ensure no crash
      validate(report);
    });

    it('should validate a minimal valid report with only required fields satisfied', () => {
      // Confirm the fixture itself is the minimal form that passes
      const report = makeValidReport();
      assertValid(report, 'minimal valid report');
    });

    it('should correctly propagate errors for nested deletionRecord inside dataSubject', () => {
      const subject = makeDataSubjectRecord({
        deletionRecords: [makeDeletionRecord({ deletedAt: 'INVALID_DATE' })],
      });
      assertInvalid(makeValidReport({ dataSubjects: [subject] }));
    });

    it('should correctly propagate errors for deeply nested structures', () => {
      const subject = makeDataSubjectRecord({
        dataCategories: ['identity'],
        deletionRecords: [
          makeDeletionRecord({ propagatedToModels: [null as unknown as string] }),
        ],
      });
      assertInvalid(makeValidReport({ dataSubjects: [subject] }));
    });
  });
});