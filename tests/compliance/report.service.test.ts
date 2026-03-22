tests/compliance/report.service.test.ts
import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import { ComplianceReportService, ReportQueryParams } from '../../services/compliance/report.service';
import { ConsentTimelineService } from '../../services/consent/timeline.service';
import { ContextInventoryService } from '../../services/context/inventory.service';
import { EnterpriseAdminService } from '../../services/enterprise/admin.service';
import {
  ComplianceReport,
  DataSubjectRecord,
  ProcessingModelRecord,
  ConsentRecord,
  DeletionRecord,
  Article30Record,
  DataCategory,
  LegalBasis,
} from '../../services/compliance/report.schema';

// ─── Mocks ───────────────────────────────────────────────────────────────────

jest.mock('../../services/consent/timeline.service');
jest.mock('../../services/context/inventory.service');
jest.mock('../../services/enterprise/admin.service');
jest.mock('../../src/db', () => ({
  db: {
    query: jest.fn(),
  },
}));

import { db } from '../../src/db';

const mockDb = db as jest.Mocked<typeof db>;

// ─── Fixture Factories ────────────────────────────────────────────────────────

function makeDataSubjectRecord(overrides: Partial<DataSubjectRecord> = {}): DataSubjectRecord {
  return {
    userId: 'user-001',
    userEmail: 'alice@example.com',
    dataCategories: ['identity', 'behavioral'],
    processingPurposes: ['AI context processing', 'personalization'],
    legalBasis: 'consent',
    consentTimestamp: '2024-01-15T10:00:00.000Z',
    consentWithdrawnAt: null,
    retentionPeriod: '2 years',
    thirdPartyRecipients: ['ChatGPT', 'Claude'],
    deletionRecords: [],
    ...overrides,
  };
}

function makeProcessingModelRecord(overrides: Partial<ProcessingModelRecord> = {}): ProcessingModelRecord {
  return {
    modelName: 'ChatGPT',
    contextElementCount: 42,
    dataCategories: ['identity', 'professional'],
    firstProcessedAt: '2024-01-01T00:00:00.000Z',
    lastProcessedAt: '2024-06-30T23:59:59.000Z',
    sensitiveDataFlags: ['health', 'financial'],
    migrationIds: ['migration-001', 'migration-002'],
    ...overrides,
  };
}

function makeConsentRecord(overrides: Partial<ConsentRecord> = {}): ConsentRecord {
  return {
    userId: 'user-001',
    modelName: 'Claude',
    consentGiven: true,
    consentTimestamp: '2024-02-01T08:00:00.000Z',
    consentWithdrawnAt: null,
    dataShared: ['identity', 'professional'],
    ...overrides,
  };
}

function makeDeletionRecord(overrides: Partial<DeletionRecord> = {}): DeletionRecord {
  return {
    elementId: 'elem-001',
    deletedAt: '2024-03-10T12:00:00.000Z',
    deletedBy: 'admin-001',
    reason: 'User erasure request',
    propagatedToModels: ['ChatGPT', 'Claude'],
    ...overrides,
  };
}

function makeArticle30Record(overrides: Partial<Article30Record> = {}): Article30Record {
  return {
    controllerName: 'Acme Corp',
    controllerContact: 'dpo@acme.com',
    processingActivityName: 'AI Context Processing',
    description: 'Processing of employee context data for AI-assisted productivity tools',
    dataSubjectCategories: ['employees', 'contractors'],
    dataCategories: ['identity', 'professional', 'behavioral'],
    processingPurposes: ['AI context processing', 'personalization', 'analytics'],
    legalBasis: 'legitimate_interest',
    thirdCountryTransfers: ['US'],
    securityMeasures: ['encryption at rest', 'TLS in transit', 'access controls'],
    retentionPolicy: 'Data retained for 2 years from last activity',
    ...overrides,
  };
}

function makeCompleteReport(overrides: Partial<ComplianceReport> = {}): ComplianceReport {
  return {
    reportId: 'report-uuid-001',
    generatedAt: '2024-07-01T00:00:00.000Z',
    generatedBy: 'admin-001',
    orgId: 'org-001',
    orgName: 'Acme Corp',
    reportPeriod: {
      from: '2024-01-01T00:00:00.000Z',
      to: '2024-06-30T23:59:59.000Z',
    },
    regulatoryFramework: ['GDPR', 'CCPA'],
    article30Record: makeArticle30Record(),
    dataSubjects: [makeDataSubjectRecord()],
    processingModels: [makeProcessingModelRecord()],
    consentRecords: [makeConsentRecord()],
    deletionRecords: [makeDeletionRecord()],
    ccpaDisclosures: {
      categoriesSold: [],
      categoriesDisclosed: ['identity', 'professional'],
      optOutRecords: [],
    },
    summary: {
      totalDataSubjects: 1,
      totalContextElements: 42,
      consentedSubjects: 1,
      pendingDeletions: 0,
      deletionsCompleted: 1,
      sensitiveDataSubjects: 1,
      modelsWithData: 1,
    },
    ...overrides,
  };
}

// ─── DB Row Fixtures ──────────────────────────────────────────────────────────

const dbUserRows = [
  {
    user_id: 'user-001',
    user_email: 'alice@example.com',
    profile_data: JSON.stringify({ name: 'Alice', role: 'Engineer' }),
    privacy_data: JSON.stringify({
      consent_timestamps: { ChatGPT: '2024-01-15T10:00:00.000Z' },
      user_edits_log: [],
      sensitivity_flags: ['identity', 'behavioral'],
    }),
    profile_created_at: '2024-01-01T00:00:00.000Z',
  },
  {
    user_id: 'user-002',
    user_email: 'bob@example.com',
    profile_data: JSON.stringify({ name: 'Bob', role: 'Designer' }),
    privacy_data: JSON.stringify({
      consent_timestamps: {},
      user_edits_log: [],
      sensitivity_flags: ['identity', 'contact'],
    }),
    profile_created_at: '2024-02-01T00:00:00.000Z',
  },
];

const dbModelRows = [
  {
    model_name: 'ChatGPT',
    context_element_count: '42',
    data_categories: JSON.stringify(['identity', 'professional']),
    first_processed_at: '2024-01-01T00:00:00.000Z',
    last_processed_at: '2024-06-30T23:59:59.000Z',
    sensitive_flags: JSON.stringify(['health']),
    migration_ids: JSON.stringify(['migration-001']),
  },
  {
    model_name: 'Claude',
    context_element_count: '17',
    data_categories: JSON.stringify(['behavioral']),
    first_processed_at: '2024-03-01T00:00:00.000Z',
    last_processed_at: '2024-06-15T10:00:00.000Z',
    sensitive_flags: JSON.stringify([]),
    migration_ids: JSON.stringify([]),
  },
];

const dbConsentRows = [
  {
    user_id: 'user-001',
    model_name: 'ChatGPT',
    consent_given: true,
    consent_timestamp: '2024-01-15T10:00:00.000Z',
    consent_withdrawn_at: null,
    data_shared: JSON.stringify(['identity', 'professional']),
  },
  {
    user_id: 'user-002',
    model_name: 'Claude',
    consent_given: false,
    consent_timestamp: null,
    consent_withdrawn_at: null,
    data_shared: JSON.stringify([]),
  },
];

const dbDeletionRows = [
  {
    entity_id: 'elem-001',
    created_at: '2024-03-10T12:00:00.000Z',
    user_id: 'admin-001',
    metadata: JSON.stringify({
      reason: 'User erasure request',
      propagated_to_models: ['ChatGPT'],
    }),
  },
];

const dbOrgRow = {
  id: 'org-001',
  name: 'Acme Corp',
  contact_email: 'dpo@acme.com',
  settings: JSON.stringify({
    retention_period: '2 years',
    security_measures: ['encryption at rest', 'TLS in transit'],
    third_country_transfers: ['US'],
    legal_basis: 'legitimate_interest',
  }),
};

// ─── Test Suite ───────────────────────────────────────────────────────────────

describe('ComplianceReportService', () => {
  let service: ComplianceReportService;
  let mockConsentTimeline: jest.Mocked<ConsentTimelineService>;
  let mockContextInventory: jest.Mocked<ContextInventoryService>;
  let mockEnterpriseAdmin: jest.Mocked<EnterpriseAdminService>;

  const defaultParams: ReportQueryParams = {
    orgId: 'org-001',
    adminUserId: 'admin-001',
    from: new Date('2024-01-01T00:00:00.000Z'),
    to: new Date('2024-06-30T23:59:59.000Z'),
    format: 'json',
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mockConsentTimeline = new ConsentTimelineService() as jest.Mocked<ConsentTimelineService>;
    mockContextInventory = new ContextInventoryService() as jest.Mocked<ContextInventoryService>;
    mockEnterpriseAdmin = new EnterpriseAdminService() as jest.Mocked<EnterpriseAdminService>;

    service = new ComplianceReportService(
      mockConsentTimeline,
      mockContextInventory,
      mockEnterpriseAdmin,
    );

    // Default DB mock setup
    (mockDb.query as jest.Mock).mockImplementation((sql: string, _params?: unknown[]) => {
      if (sql.includes('lmef_profiles') && sql.includes('users')) {
        return Promise.resolve({ rows: dbUserRows });
      }
      if (sql.includes('connected_models') || sql.includes('model_name')) {
        return Promise.resolve({ rows: dbModelRows });
      }
      if (sql.includes('consent') && sql.includes('model_name')) {
        return Promise.resolve({ rows: dbConsentRows });
      }
      if (sql.includes('audit_log') && sql.includes('delete')) {
        return Promise.resolve({ rows: dbDeletionRows });
      }
      if (sql.includes('organizations') || sql.includes('org_id')) {
        return Promise.resolve({ rows: [dbOrgRow] });
      }
      if (sql.includes('report_audit_log')) {
        return Promise.resolve({ rows: [] });
      }
      return Promise.resolve({ rows: [] });
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // ─── Constructor / Instantiation ─────────────────────────────────────────

  describe('constructor', () => {
    it('should instantiate with required dependencies', () => {
      expect(service).toBeInstanceOf(ComplianceReportService);
    });

    it('should accept all three dependency injections', () => {
      const svc = new ComplianceReportService(
        mockConsentTimeline,
        mockContextInventory,
        mockEnterpriseAdmin,
      );
      expect(svc).toBeDefined();
    });
  });

  // ─── generateReport ───────────────────────────────────────────────────────

  describe('generateReport', () => {
    it('should return a ComplianceReport with correct metadata', async () => {
      const report = await service.generateReport(defaultParams);

      expect(report).toBeDefined();
      expect(report.orgId).toBe('org-001');
      expect(report.generatedBy).toBe('admin-001');
      expect(report.reportPeriod.from).toBe(defaultParams.from.toISOString());
      expect(report.reportPeriod.to).toBe(defaultParams.to.toISOString());
    });

    it('should generate a UUID for reportId', async () => {
      const report = await service.generateReport(defaultParams);
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      expect(report.reportId).toMatch(uuidRegex);
    });

    it('should set generatedAt to a valid ISO 8601 timestamp', async () => {
      const before = new Date();
      const report = await service.generateReport(defaultParams);
      const after = new Date();

      const generatedAt = new Date(report.generatedAt);
      expect(generatedAt.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(generatedAt.getTime()).toBeLessThanOrEqual(after.getTime());
    });

    it('should include GDPR and CCPA in regulatoryFramework by default', async () => {
      const report = await service.generateReport(defaultParams);
      expect(report.regulatoryFramework).toContain('GDPR');
      expect(report.regulatoryFramework).toContain('CCPA');
    });

    it('should include all required top-level keys', async () => {
      const report = await service.generateReport(defaultParams);

      const requiredKeys: (keyof ComplianceReport)[] = [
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
      ];

      for (const key of requiredKeys) {
        expect(report).toHaveProperty(key);
      }
    });

    it('should populate dataSubjects array', async () => {
      const report = await service.generateReport(defaultParams);
      expect(Array.isArray(report.dataSubjects)).toBe(true);
    });

    it('should populate processingModels array', async () => {
      const report = await service.generateReport(defaultParams);
      expect(Array.isArray(report.processingModels)).toBe(true);
    });

    it('should populate consentRecords array', async () => {
      const report = await service.generateReport(defaultParams);
      expect(Array.isArray(report.consentRecords)).toBe(true);
    });

    it('should populate deletionRecords array', async () => {
      const report = await service.generateReport(defaultParams);
      expect(Array.isArray(report.deletionRecords)).toBe(true);
    });

    it('should compute summary statistics', async () => {
      const report = await service.generateReport(defaultParams);

      expect(report.summary).toBeDefined();
      expect(typeof report.summary.totalDataSubjects).toBe('number');
      expect(typeof report.summary.totalContextElements).toBe('number');
      expect(typeof report.summary.consentedSubjects).toBe('number');
      expect(typeof report.summary.pendingDeletions).toBe('number');
      expect(typeof report.summary.deletionsCompleted).toBe('number');
      expect(typeof report.summary.sensitiveDataSubjects).toBe('number');
      expect(typeof report.summary.modelsWithData).toBe('number');
    });

    it('should call logReportGeneration after building the report', async () => {
      const logSpy = jest.spyOn(service as any, 'logReportGeneration');
      await service.generateReport(defaultParams);
      expect(logSpy).toHaveBeenCalledTimes(1);
      expect(logSpy).toHaveBeenCalledWith(defaultParams, expect.any(Object));
    });

    it('should handle an org with zero users gracefully', async () => {
      (mockDb.query as jest.Mock).mockImplementation((sql: string) => {
        if (sql.includes('lmef_profiles') || sql.includes('users')) {
          return Promise.resolve({ rows: [] });
        }
        if (sql.includes('organizations')) {
          return Promise.resolve({ rows: [dbOrgRow] });
        }
        return Promise.resolve({ rows: [] });
      });

      const report = await service.generateReport(defaultParams);
      expect(report.dataSubjects).toHaveLength(0);
      expect(report.summary.totalDataSubjects).toBe(0);
    });

    it('should propagate DB errors', async () => {
      (mockDb.query as jest.Mock).mockRejectedValue(new Error('DB connection lost'));
      await expect(service.generateReport(defaultParams)).rejects.toThrow('DB connection lost');
    });

    it('should produce unique reportIds on successive calls', async () => {
      const report1 = await service.generateReport(defaultParams);
      const report2 = await service.generateReport(defaultParams);
      expect(report1.reportId).not.toBe(report2.reportId);
    });
  });

  // ─── buildDataSubjectRecords ──────────────────────────────────────────────

  describe('buildDataSubjectRecords', () => {
    it('should return one record per user in org', async () => {
      const records: DataSubjectRecord[] = await (service as any).buildDataSubjectRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );
      expect(records.length).toBeGreaterThanOrEqual(1);
    });

    it('should populate userId and userEmail from DB rows', async () => {
      const records: DataSubjectRecord[] = await (service as any).buildDataSubjectRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );

      const alice = records.find((r) => r.userId === 'user-001');
      expect(alice).toBeDefined();
      expect(alice?.userEmail).toBe('alice@example.com');
    });

    it('should extract dataCategories from privacy sensitivity_flags', async () => {
      const records: DataSubjectRecord[] = await (service as any).buildDataSubjectRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );

      const alice = records.find((r) => r.userId === 'user-001');
      expect(alice?.dataCategories).toContain('identity');
      expect(alice?.dataCategories).toContain('behavioral');
    });

    it('should set consentTimestamp from privacy block when present', async () => {
      const records: DataSubjectRecord[] = await (service as any).buildDataSubjectRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );

      const alice = records.find((r) => r.userId === 'user-001');
      expect(alice?.consentTimestamp).toBe('2024-01-15T10:00:00.000Z');
    });

    it('should set consentTimestamp to null when not present', async () => {
      const records: DataSubjectRecord[] = await (service as any).buildDataSubjectRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );

      const bob = records.find((r) => r.userId === 'user-002');
      expect(bob?.consentTimestamp).toBeNull();
    });

    it('should set consentWithdrawnAt to null when not withdrawn', async () => {
      const records: DataSubjectRecord[] = await (service as any).buildDataSubjectRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );

      const alice = records.find((r) => r.userId === 'user-001');
      expect(alice?.consentWithdrawnAt).toBeNull();
    });

    it('should include a non-empty retentionPeriod', async () => {
      const records: DataSubjectRecord[] = await (service as any).buildDataSubjectRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );

      records.forEach((r) => {
        expect(r.retentionPeriod).toBeTruthy();
        expect(typeof r.retentionPeriod).toBe('string');
      });
    });

    it('should include processingPurposes array', async () => {
      const records: DataSubjectRecord[] = await (service as any).buildDataSubjectRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );

      records.forEach((r) => {
        expect(Array.isArray(r.processingPurposes)).toBe(true);
        expect(r.processingPurposes.length).toBeGreaterThan(0);
      });
    });

    it('should return empty array when no users in org', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [] });
      const records = await (service as any).buildDataSubjectRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );
      expect(records).toEqual([]);
    });

    it('should handle malformed privacy_data JSON gracefully', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({
        rows: [
          {
            ...dbUserRows[0],
            privacy_data: 'not-valid-json',
          },
        ],
      });

      await expect(
        (service as any).buildDataSubjectRecords('org-001', defaultParams.from, defaultParams.to),
      ).resolves.toBeDefined();
    });
  });

  // ─── buildProcessingModelRecords ─────────────────────────────────────────

  describe('buildProcessingModelRecords', () => {
    it('should return one record per connected model', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: dbModelRows });
      const records: ProcessingModelRecord[] = await (service as any).buildProcessingModelRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );
      expect(records.length).toBe(dbModelRows.length);
    });

    it('should map modelName correctly', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: dbModelRows });
      const records: ProcessingModelRecord[] = await (service as any).buildProcessingModelRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );

      const chatGpt = records.find((r) => r.modelName === 'ChatGPT');
      expect(chatGpt).toBeDefined();
    });

    it('should parse contextElementCount as a number', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: dbModelRows });
      const records: ProcessingModelRecord[] = await (service as any).buildProcessingModelRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );

      records.forEach((r) => {
        expect(typeof r.contextElementCount).toBe('number');
        expect(r.contextElementCount).toBeGreaterThanOrEqual(0);
      });
    });

    it('should include valid ISO 8601 firstProcessedAt and lastProcessedAt', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: dbModelRows });
      const records: ProcessingModelRecord[] = await (service as any).buildProcessingModelRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );

      const isoRegex = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;
      records.forEach((r) => {
        expect(r.firstProcessedAt).toMatch(isoRegex);
        expect(r.lastProcessedAt).toMatch(isoRegex);
      });
    });

    it('should parse dataCategories as array', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: dbModelRows });
      const records: ProcessingModelRecord[] = await (service as any).buildProcessingModelRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );

      records.forEach((r) => {
        expect(Array.isArray(r.dataCategories)).toBe(true);
      });
    });

    it('should parse sensitiveDataFlags as array', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: dbModelRows });
      const records: ProcessingModelRecord[] = await (service as any).buildProcessingModelRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );

      records.forEach((r) => {
        expect(Array.isArray(r.sensitiveDataFlags)).toBe(true);
      });
    });

    it('should include migrationIds array', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: dbModelRows });
      const records: ProcessingModelRecord[] = await (service as any).buildProcessingModelRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );

      const chatGpt = records.find((r) => r.modelName === 'ChatGPT');
      expect(chatGpt?.migrationIds).toContain('migration-001');
    });

    it('should return empty array when no models found', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [] });
      const records = await (service as any).buildProcessingModelRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );
      expect(records).toEqual([]);
    });
  });

  // ─── buildConsentRecords ──────────────────────────────────────────────────

  describe('buildConsentRecords', () => {
    it('should return consent records for the org', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: dbConsentRows });
      const records: ConsentRecord[] = await (service as any).buildConsentRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );
      expect(records.length).toBe(dbConsentRows.length);
    });

    it('should map userId and modelName correctly', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: dbConsentRows });
      const records: ConsentRecord[] = await (service as any).buildConsentRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );

      const record = records.find((r) => r.userId === 'user-001' && r.modelName === 'ChatGPT');
      expect(record).toBeDefined();
    });

    it('should set consentGiven to true when consent was given', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [dbConsentRows[0]] });
      const records: ConsentRecord[] = await (service as any).buildConsentRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );
      expect(records[0].consentGiven).toBe(true);
    });

    it('should set consentGiven to false when not given', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [dbConsentRows[1]] });
      const records: ConsentRecord[] = await (service as any).buildConsentRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );
      expect(records[0].consentGiven).toBe(false);
    });

    it('should include consentTimestamp when present', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [dbConsentRows[0]] });
      const records: ConsentRecord[] = await (service as any).buildConsentRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );
      expect(records[0].consentTimestamp).toBe('2024-01-15T10:00:00.000Z');
    });

    it('should set consentTimestamp to null when absent', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [dbConsentRows[1]] });
      const records: ConsentRecord[] = await (service as any).buildConsentRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );
      expect(records[0].consentTimestamp).toBeNull();
    });

    it('should parse dataShared as an array of strings', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: dbConsentRows });
      const records: ConsentRecord[] = await (service as any).buildConsentRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );

      records.forEach((r) => {
        expect(Array.isArray(r.dataShared)).toBe(true);
      });
    });

    it('should return empty array when no consent rows found', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [] });
      const records = await (service as any).buildConsentRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );
      expect(records).toEqual([]);
    });
  });

  // ─── buildDeletionRecords ─────────────────────────────────────────────────

  describe('buildDeletionRecords', () => {
    it('should return deletion records from audit_log', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: dbDeletionRows });
      const records: DeletionRecord[] = await (service as any).buildDeletionRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );
      expect(records.length).toBe(1);
    });

    it('should map elementId from entity_id', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: dbDeletionRows });
      const records: DeletionRecord[] = await (service as any).buildDeletionRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );
      expect(records[0].elementId).toBe('elem-001');
    });

    it('should map deletedAt as ISO 8601 string', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: dbDeletionRows });
      const records: DeletionRecord[] = await (service as any).buildDeletionRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );
      const isoRegex = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;
      expect(records[0].deletedAt).toMatch(isoRegex);
    });

    it('should map deletedBy from user_id', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: dbDeletionRows });
      const records: DeletionRecord[] = await (service as any).buildDeletionRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );
      expect(records[0].deletedBy).toBe('admin-001');
    });

    it('should extract reason from metadata', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: dbDeletionRows });
      const records: DeletionRecord[] = await (service as any).buildDeletionRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );
      expect(records[0].reason).toBe('User erasure request');
    });

    it('should extract propagatedToModels from metadata', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: dbDeletionRows });
      const records: DeletionRecord[] = await (service as any).buildDeletionRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );
      expect(records[0].propagatedToModels).toContain('ChatGPT');
    });

    it('should return empty array when no deletions found', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [] });
      const records = await (service as any).buildDeletionRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );
      expect(records).toEqual([]);
    });

    it('should handle metadata with missing reason gracefully', async () => {
      const rowWithoutReason = {
        ...dbDeletionRows[0],
        metadata: JSON.stringify({ propagated_to_models: [] }),
      };
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [rowWithoutReason] });

      const records = await (service as any).buildDeletionRecords(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );
      expect(records[0].reason).toBeDefined();
    });
  });

  // ─── buildArticle30Record ─────────────────────────────────────────────────

  describe('buildArticle30Record', () => {
    it('should return an Article30Record for the org', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [dbOrgRow] });
      const record: Article30Record = await (service as any).buildArticle30Record('org-001');
      expect(record).toBeDefined();
    });

    it('should set controllerName from org name', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [dbOrgRow] });
      const record: Article30Record = await (service as any).buildArticle30Record('org-001');
      expect(record.controllerName).toBe('Acme Corp');
    });

    it('should set controllerContact from org contact_email', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [dbOrgRow] });
      const record: Article30Record = await (service as any).buildArticle30Record('org-001');
      expect(record.controllerContact).toBe('dpo@acme.com');
    });

    it('should set processingActivityName', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [dbOrgRow] });
      const record: Article30Record = await (service as any).buildArticle30Record('org-001');
      expect(record.processingActivityName).toBeTruthy();
      expect(typeof record.processingActivityName).toBe('string');
    });

    it('should include a non-empty description', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [dbOrgRow] });
      const record: Article30Record = await (service as any).buildArticle30Record('org-001');
      expect(record.description).toBeTruthy();
    });

    it('should include dataSubjectCategories array', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [dbOrgRow] });
      const record: Article30Record = await (service as any).buildArticle30Record('org-001');
      expect(Array.isArray(record.dataSubjectCategories)).toBe(true);
      expect(record.dataSubjectCategories.length).toBeGreaterThan(0);
    });

    it('should include dataCategories array', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [dbOrgRow] });
      const record: Article30Record = await (service as any).buildArticle30Record('org-001');
      expect(Array.isArray(record.dataCategories)).toBe(true);
    });

    it('should include processingPurposes array', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [dbOrgRow] });
      const record: Article30Record = await (service as any).buildArticle30Record('org-001');
      expect(Array.isArray(record.processingPurposes)).toBe(true);
      expect(record.processingPurposes.length).toBeGreaterThan(0);
    });

    it('should set legalBasis from org settings', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [dbOrgRow] });
      const record: Article30Record = await (service as any).buildArticle30Record('org-001');
      const validBases: LegalBasis[] = [
        'consent',
        'legitimate_interest',
        'contractual_necessity',
        'legal_obligation',
        'not_determined',
      ];
      expect(validBases).toContain(record.legalBasis);
    });

    it('should include retentionPolicy string', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [dbOrgRow] });
      const record: Article30Record = await (service as any).buildArticle30Record('org-001');
      expect(record.retentionPolicy).toBeTruthy();
      expect(typeof record.retentionPolicy).toBe('string');
    });

    it('should include securityMeasures array', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [dbOrgRow] });
      const record: Article30Record = await (service as any).buildArticle30Record('org-001');
      expect(Array.isArray(record.securityMeasures)).toBe(true);
    });

    it('should throw when org not found', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [] });
      await expect((service as any).buildArticle30Record('nonexistent-org')).rejects.toThrow();
    });
  });

  // ─── buildCCPADisclosures ─────────────────────────────────────────────────

  describe('buildCCPADisclosures', () => {
    it('should return a ccpaDisclosures object', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [] });
      const disclosures = await (service as any).buildCCPADisclosures(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );
      expect(disclosures).toBeDefined();
      expect(disclosures).toHaveProperty('categoriesSold');
      expect(disclosures).toHaveProperty('categoriesDisclosed');
      expect(disclosures).toHaveProperty('optOutRecords');
    });

    it('should return arrays for all three keys', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [] });
      const disclosures = await (service as any).buildCCPADisclosures(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );
      expect(Array.isArray(disclosures.categoriesSold)).toBe(true);
      expect(Array.isArray(disclosures.categoriesDisclosed)).toBe(true);
      expect(Array.isArray(disclosures.optOutRecords)).toBe(true);
    });

    it('should include optOutRecords with userId and optedOutAt', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({
        rows: [
          {
            user_id: 'user-001',
            opted_out_at: '2024-05-01T00:00:00.000Z',
          },
        ],
      });

      const disclosures = await (service as any).buildCCPADisclosures(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );

      if (disclosures.optOutRecords.length > 0) {
        expect(disclosures.optOutRecords[0]).toHaveProperty('userId');
        expect(disclosures.optOutRecords[0]).toHaveProperty('optedOutAt');
      }
    });

    it('should only include valid DataCategory values in categoriesSold', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [] });
      const disclosures = await (service as any).buildCCPADisclosures(
        'org-001',
        defaultParams.from,
        defaultParams.to,
      );

      const validCategories: DataCategory[] = [
        'identity', 'contact', 'behavioral', 'professional',
        'health', 'political', 'religious', 'relationship', 'financial', 'other',
      ];

      disclosures.categoriesSold.forEach((cat: DataCategory) => {
        expect(validCategories).toContain(cat);
      });
    });
  });

  // ─── mapSensitivityToDataCategory ────────────────────────────────────────

  describe('mapSensitivityToDataCategory', () => {
    it('should map known sensitivity flags to DataCategory values', () => {
      const flags = ['identity', 'health', 'financial'];
      const categories: DataCategory[] = (service as any).mapSensitivityToDataCategory(flags);
      expect(categories).toContain('identity');
      expect(categories).toContain('health');
      expect(categories).toContain('financial');
    });

    it('should return empty array for empty flags input', () => {
      const categories = (service as any).mapSensitivityToDataCategory([]);
      expect(categories).toEqual([]);
    });

    it('should map unknown flags to "other"', () => {
      const flags = ['unknown_flag_xyz'];
      const categories: DataCategory[] = (service as any).mapSensitivityToDataCategory(flags);
      expect(categories).toContain('other');
    });

    it('should deduplicate repeated flags', () => {
      const flags = ['identity', 'identity', 'behavioral'];
      const categories: DataCategory[] = (service as any).mapSensitivityToDataCategory(flags);
      const identityCount = categories.filter((c) => c === 'identity').length;
      expect(identityCount).toBe(1);
    });

    it('should handle all valid DataCategory flags', () => {
      const allFlags: DataCategory[] = [
        'identity', 'contact', 'behavioral', 'professional',
        'health', 'political', 'religious', 'relationship', 'financial', 'other',
      ];
      const categories: DataCategory[] = (service as any).mapSensitivityToDataCategory(allFlags);
      expect(categories.length).toBe(allFlags.length);
    });

    it('should be case-insensitive for known flags', () => {
      const flags = ['Identity', 'HEALTH', 'Behavioral'];
      const categories: DataCategory[] = (service as any).mapSensitivityToDataCategory(flags);
      expect(categories).toContain('identity');
      expect(categories).toContain('health');
      expect(categories).toContain('behavioral');
    });
  });

  // ─── logReportGeneration ─────────────────────────────────────────────────

  describe('logReportGeneration', () => {
    it('should call db.query with INSERT into report_audit_log', async () => {
      const report = makeCompleteReport();
      await (service as any).logReportGeneration(defaultParams, report);

      expect(mockDb.query).toHaveBeenCalledWith(
        expect.stringMatching(/INSERT.*report_audit_log/i),
        expect.any(Array),
      );
    });

    it('should include orgId in the INSERT parameters', async () => {
      const report = makeCompleteReport();
      await (service as any).logReportGeneration(defaultParams, report);

      const callArgs = (mockDb.query as jest.Mock).mock.calls[0];
      const params = callArgs[1] as unknown[];
      expect(params).toContain('org-001');
    });

    it('should include adminUserId in the INSERT parameters', async () => {
      const report = makeCompleteReport();
      await (service as any).logReportGeneration(defaultParams, report);

      const callArgs = (mockDb.query as jest.Mock).mock.calls[0];
      const params = callArgs[1] as unknown[];
      expect(params).toContain('admin-001');
    });

    it('should include reportId in the INSERT parameters', async () => {
      const report = makeCompleteReport({ reportId: 'fixed-report-id' });
      await (service as any).logReportGeneration(defaultParams, report);

      const callArgs = (mockDb.query as jest.Mock).mock.calls[0];
      const params = callArgs[1] as unknown[];
      expect(params).toContain('fixed-report-id');
    });

    it('should include format in the INSERT parameters', async () => {
      const report = makeCompleteReport();
      await (service as any).logReportGeneration(defaultParams,