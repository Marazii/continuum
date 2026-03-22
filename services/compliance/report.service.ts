import { v4 as uuidv4 } from 'uuid';
import { db } from '../../src/db';
import { ConsentTimelineService } from '../consent/timeline.service';
import { ContextInventoryService } from '../context/inventory.service';
import { EnterpriseAdminService } from '../enterprise/admin.service';
import {
  ComplianceReport,
  DataSubjectRecord,
  ProcessingModelRecord,
  DeletionRecord,
  ConsentRecord,
  DataCategory,
  LegalBasis,
  Article30Record,
} from './report.schema';

export interface ReportQueryParams {
  orgId: string;
  adminUserId: string;
  from: Date;
  to: Date;
  format: 'pdf' | 'json' | 'both';
}

interface OrgRow {
  id: string;
  name: string;
  contact_email: string;
  dpo_email: string | null;
  retention_policy: string | null;
  security_measures: string[] | null;
  third_country_transfers: string[] | null;
  legal_basis: string | null;
  regulatory_frameworks: string[] | null;
}

interface UserRow {
  id: string;
  email: string;
  org_id: string;
}

interface LmefProfileRow {
  id: string;
  user_id: string;
  org_id: string;
  data: Record<string, unknown>;
  privacy: {
    consent_timestamps?: Record<string, string>;
    user_edits_log?: Array<{ action: string; element_id: string; timestamp: string; reason?: string }>;
    sensitivity_flags?: string[];
    legal_basis?: string;
    retention_period?: string;
    third_party_recipients?: string[];
  };
  created_at: string;
  updated_at: string;
}

interface ConnectedModelRow {
  id: string;
  user_id: string;
  model_name: string;
  created_at: string;
  updated_at: string;
  org_id: string;
}

interface AuditLogRow {
  id: string;
  user_id: string;
  org_id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

interface MigrationHistoryRow {
  id: string;
  user_id: string;
  source_model: string;
  target_model: string;
  status: string;
  created_at: string;
  metadata: Record<string, unknown>;
}

interface ContextElementRow {
  id: string;
  user_id: string;
  org_id: string;
  model_name: string;
  category: string;
  content: string;
  sensitivity_flags: string[];
  created_at: string;
  updated_at: string;
}

const SENSITIVITY_TO_DATA_CATEGORY_MAP: Record<string, DataCategory> = {
  identity: 'identity',
  name: 'identity',
  email: 'contact',
  contact: 'contact',
  phone: 'contact',
  address: 'contact',
  behavioral: 'behavioral',
  behavior: 'behavioral',
  usage: 'behavioral',
  professional: 'professional',
  employment: 'professional',
  job: 'professional',
  health: 'health',
  medical: 'health',
  political: 'political',
  religious: 'religious',
  religion: 'religious',
  relationship: 'relationship',
  family: 'relationship',
  financial: 'financial',
  payment: 'financial',
  salary: 'financial',
};

export class ComplianceReportService {
  constructor(
    private consentTimeline: ConsentTimelineService,
    private contextInventory: ContextInventoryService,
    private enterpriseAdmin: EnterpriseAdminService,
  ) {}

  async generateReport(params: ReportQueryParams): Promise<ComplianceReport> {
    const { orgId, adminUserId, from, to } = params;

    const orgResult = await db.query<OrgRow>(
      `SELECT id, name, contact_email, dpo_email, retention_policy,
              security_measures, third_country_transfers, legal_basis,
              regulatory_frameworks
       FROM organizations
       WHERE id = $1`,
      [orgId],
    );

    if (!orgResult.rows.length) {
      throw new Error(`Organization not found: ${orgId}`);
    }

    const org = orgResult.rows[0];

    const [
      dataSubjects,
      processingModels,
      consentRecords,
      deletionRecords,
      article30Record,
      ccpaDisclosures,
    ] = await Promise.all([
      this.buildDataSubjectRecords(orgId, from, to),
      this.buildProcessingModelRecords(orgId, from, to),
      this.buildConsentRecords(orgId, from, to),
      this.buildDeletionRecords(orgId, from, to),
      this.buildArticle30Record(orgId),
      this.buildCCPADisclosures(orgId, from, to),
    ]);

    const consentedSubjects = dataSubjects.filter(
      (ds) => ds.consentTimestamp !== null && ds.consentWithdrawnAt === null,
    ).length;

    const sensitiveDataSubjects = dataSubjects.filter(
      (ds) =>
        ds.dataCategories.some((c) =>
          (['health', 'political', 'religious', 'financial'] as DataCategory[]).includes(c),
        ),
    ).length;

    const totalContextElements = processingModels.reduce(
      (acc, m) => acc + m.contextElementCount,
      0,
    );

    const pendingDeletions = await this.countPendingDeletions(orgId, from, to);

    const frameworks = (org.regulatory_frameworks as ('GDPR' | 'CCPA')[]) || ['GDPR'];

    const reportId = uuidv4();

    const report: ComplianceReport = {
      reportId,
      generatedAt: new Date().toISOString(),
      generatedBy: adminUserId,
      orgId,
      orgName: org.name,
      reportPeriod: {
        from: from.toISOString(),
        to: to.toISOString(),
      },
      regulatoryFramework: frameworks,
      article30Record,
      dataSubjects,
      processingModels,
      consentRecords,
      deletionRecords,
      ccpaDisclosures,
      summary: {
        totalDataSubjects: dataSubjects.length,
        totalContextElements,
        consentedSubjects,
        pendingDeletions,
        deletionsCompleted: deletionRecords.length,
        sensitiveDataSubjects,
        modelsWithData: processingModels.length,
      },
    };

    await this.logReportGeneration(params, report);

    return report;
  }

  private async buildDataSubjectRecords(
    orgId: string,
    from: Date,
    to: Date,
  ): Promise<DataSubjectRecord[]> {
    const usersResult = await db.query<UserRow>(
      `SELECT id, email, org_id FROM users WHERE org_id = $1`,
      [orgId],
    );

    if (!usersResult.rows.length) {
      return [];
    }

    const userIds = usersResult.rows.map((u) => u.id);

    const profilesResult = await db.query<LmefProfileRow>(
      `SELECT id, user_id, org_id, data, privacy, created_at, updated_at
       FROM lmef_profiles
       WHERE org_id = $1 AND user_id = ANY($2::uuid[])
         AND updated_at BETWEEN $3 AND $4`,
      [orgId, userIds, from.toISOString(), to.toISOString()],
    );

    const profileMap = new Map<string, LmefProfileRow>();
    for (const profile of profilesResult.rows) {
      profileMap.set(profile.user_id, profile);
    }

    const deletionsByUser = await this.buildDeletionRecordsByUser(orgId, from, to);

    const records: DataSubjectRecord[] = [];

    for (const user of usersResult.rows) {
      const profile = profileMap.get(user.id);
      const privacy = profile?.privacy || {};

      const sensitivityFlags = privacy.sensitivity_flags || [];
      const dataCategories = this.mapSensitivityToDataCategory(sensitivityFlags);

      if (dataCategories.length === 0) {
        dataCategories.push('identity', 'contact');
      }

      const consentTimestamps = privacy.consent_timestamps || {};
      const consentEntries = Object.values(consentTimestamps);
      const earliestConsent =
        consentEntries.length > 0
          ? consentEntries.sort()[0]
          : null;

      let consentWithdrawnAt: string | null = null;
      const editsLog = privacy.user_edits_log || [];
      const withdrawalEntry = editsLog
        .filter((e) => e.action === 'withdraw_consent')
        .sort((a, b) => (a.timestamp > b.timestamp ? -1 : 1))[0];
      if (withdrawalEntry) {
        consentWithdrawnAt = withdrawalEntry.timestamp;
      }

      const legalBasis: LegalBasis = (privacy.legal_basis as LegalBasis) || 'not_determined';
      const retentionPeriod = privacy.retention_period || '2 years';
      const thirdPartyRecipients = privacy.third_party_recipients || [];

      const processingPurposes = await this.getUserProcessingPurposes(user.id, orgId, from, to);

      records.push({
        userId: user.id,
        userEmail: user.email,
        dataCategories: [...new Set(dataCategories)],
        processingPurposes,
        legalBasis,
        consentTimestamp: earliestConsent,
        consentWithdrawnAt,
        retentionPeriod,
        thirdPartyRecipients,
        deletionRecords: deletionsByUser.get(user.id) || [],
      });
    }

    return records;
  }

  private async getUserProcessingPurposes(
    userId: string,
    orgId: string,
    from: Date,
    to: Date,
  ): Promise<string[]> {
    const result = await db.query<{ action: string }>(
      `SELECT DISTINCT action FROM audit_log
       WHERE user_id = $1 AND org_id = $2
         AND created_at BETWEEN $3 AND $4`,
      [userId, orgId, from.toISOString(), to.toISOString()],
    );

    const actionToPurpose: Record<string, string> = {
      create_context: 'AI context personalization',
      update_context: 'AI context personalization',
      migrate_context: 'Model migration and portability',
      share_context: 'Third-party AI model integration',
      delete_context: 'Data erasure upon request',
      redact_context: 'Data minimization',
      analytics: 'Service analytics and improvement',
      login: 'Authentication and security',
    };

    const purposes = new Set<string>();
    for (const row of result.rows) {
      const purpose = actionToPurpose[row.action];
      if (purpose) {
        purposes.add(purpose);
      }
    }

    if (purposes.size === 0) {
      purposes.add('AI context personalization');
    }

    return [...purposes];
  }

  private async buildProcessingModelRecords(
    orgId: string,
    from: Date,
    to: Date,
  ): Promise<ProcessingModelRecord[]> {
    const modelsResult = await db.query<{
      model_name: string;
      element_count: string;
      first_processed: string;
      last_processed: string;
    }>(
      `SELECT
         cm.model_name,
         COUNT(DISTINCT ce.id) AS element_count,
         MIN(cm.created_at) AS first_processed,
         MAX(cm.updated_at) AS last_processed
       FROM connected_models cm
       LEFT JOIN context_elements ce
         ON ce.model_name = cm.model_name AND ce.org_id = $1
            AND ce.created_at BETWEEN $2 AND $3
       WHERE cm.org_id = $1
         AND cm.created_at BETWEEN $2 AND $3
       GROUP BY cm.model_name`,
      [orgId, from.toISOString(), to.toISOString()],
    );

    if (!modelsResult.rows.length) {
      return await this.buildProcessingModelRecordsFallback(orgId, from, to);
    }

    const records: ProcessingModelRecord[] = [];

    for (const row of modelsResult.rows) {
      const sensitivityResult = await db.query<{ sensitivity_flags: string[] }>(
        `SELECT DISTINCT unnest(sensitivity_flags) AS sensitivity_flags
         FROM context_elements
         WHERE model_name = $1 AND org_id = $2
           AND created_at BETWEEN $3 AND $4`,
        [row.model_name, orgId, from.toISOString(), to.toISOString()],
      );

      const sensitiveFlags = sensitivityResult.rows.map((r) => r.sensitivity_flags);
      const dataCategories = this.mapSensitivityToDataCategory(sensitiveFlags);

      const migrationResult = await db.query<{ id: string }>(
        `SELECT id FROM migration_history
         WHERE (source_model = $1 OR target_model = $1)
           AND org_id = $2
           AND created_at BETWEEN $3 AND $4`,
        [row.model_name, orgId, from.toISOString(), to.toISOString()],
      );

      const migrationIds = migrationResult.rows.map((r) => r.id);

      records.push({
        modelName: row.model_name,
        contextElementCount: parseInt(row.element_count, 10),
        dataCategories: [...new Set(dataCategories)],
        firstProcessedAt: new Date(row.first_processed).toISOString(),
        lastProcessedAt: new Date(row.last_processed).toISOString(),
        sensitiveDataFlags: sensitiveFlags,
        migrationIds,
      });
    }

    return records;
  }

  private async buildProcessingModelRecordsFallback(
    orgId: string,
    from: Date,
    to: Date,
  ): Promise<ProcessingModelRecord[]> {
    const modelsResult = await db.query<ConnectedModelRow>(
      `SELECT id, user_id, model_name, created_at, updated_at, org_id
       FROM connected_models
       WHERE org_id = $1
       ORDER BY model_name`,
      [orgId],
    );

    const modelGroups = new Map<string, ConnectedModelRow[]>();
    for (const row of modelsResult.rows) {
      if (!modelGroups.has(row.model_name)) {
        modelGroups.set(row.model_name, []);
      }
      modelGroups.get(row.model_name)!.push(row);
    }

    const records: ProcessingModelRecord[] = [];

    for (const [modelName, rows] of modelGroups.entries()) {
      const firstProcessedAt = rows
        .map((r) => r.created_at)
        .sort()[0];
      const lastProcessedAt = rows
        .map((r) => r.updated_at)
        .sort()
        .reverse()[0];

      const migrationResult = await db.query<{ id: string }>(
        `SELECT id FROM migration_history
         WHERE (source_model = $1 OR target_model = $1)
           AND user_id = ANY($2::uuid[])
           AND created_at BETWEEN $3 AND $4`,
        [modelName, rows.map((r) => r.user_id), from.toISOString(), to.toISOString()],
      );

      records.push({
        modelName,
        contextElementCount: rows.length,
        dataCategories: ['behavioral', 'professional'],
        firstProcessedAt: new Date(firstProcessedAt).toISOString(),
        lastProcessedAt: new Date(lastProcessedAt).toISOString(),
        sensitiveDataFlags: [],
        migrationIds: migrationResult.rows.map((r) => r.id),
      });
    }

    return records;
  }

  private async buildConsentRecords(
    orgId: string,
    from: Date,
    to: Date,
  ): Promise<ConsentRecord[]> {
    const profilesResult = await db.query<LmefProfileRow>(
      `SELECT lp.id, lp.user_id, lp.org_id, lp.data, lp.privacy, lp.created_at, lp.updated_at
       FROM lmef_profiles lp
       WHERE lp.org_id = $1
         AND lp.updated_at BETWEEN $2 AND $3`,
      [orgId, from.toISOString(), to.toISOString()],
    );

    const userIds = profilesResult.rows.map((p) => p.user_id);

    let emailMap = new Map<string, string>();
    if (userIds.length > 0) {
      const usersResult = await db.query<{ id: string; email: string }>(
        `SELECT id, email FROM users WHERE id = ANY($1::uuid[])`,
        [userIds],
      );
      for (const u of usersResult.rows) {
        emailMap.set(u.id, u.email);
      }
    }

    const records: ConsentRecord[] = [];

    for (const profile of profilesResult.rows) {
      const privacy = profile.privacy || {};
      const consentTimestamps = privacy.consent_timestamps || {};
      const editsLog = privacy.user_edits_log || [];

      const modelsResult = await db.query<{ model_name: string }>(
        `SELECT DISTINCT model_name FROM connected_models
         WHERE user_id = $1 AND org_id = $2`,
        [profile.user_id, orgId],
      );

      const models =
        modelsResult.rows.length > 0
          ? modelsResult.rows.map((r) => r.model_name)
          : Object.keys(consentTimestamps);

      if (models.length === 0) {
        models.push('default');
      }

      for (const modelName of models) {
        const consentTimestamp = consentTimestamps[modelName] || null;

        const withdrawalEntry = editsLog
          .filter(
            (e) =>
              e.action === 'withdraw_consent' &&
              (!e.reason || e.reason.toLowerCase().includes(modelName.toLowerCase())),
          )
          .sort((a, b) => (a.timestamp > b.timestamp ? -1 : 1))[0];

        const consentWithdrawnAt = withdrawalEntry?.timestamp || null;

        const dataShared = this.mapSensitivityToDataCategory(
          privacy.sensitivity_flags || [],
        );

        records.push({
          userId: profile.user_id,
          modelName,
          consentGiven: consentTimestamp !== null,
          consentTimestamp,
          consentWithdrawnAt,
          dataShared,
        });
      }
    }

    return records;
  }

  private async buildDeletionRecords(
    orgId: string,
    from: Date,
    to: Date,
  ): Promise<DeletionRecord[]> {
    const result = await db.query<AuditLogRow>(
      `SELECT id, user_id, org_id, action, entity_type, entity_id, metadata, created_at
       FROM audit_log
       WHERE org_id = $1
         AND action IN ('delete_context', 'redact_context', 'delete_profile', 'erase_data')
         AND created_at BETWEEN $2 AND $3
       ORDER BY created_at DESC`,
      [orgId, from.toISOString(), to.toISOString()],
    );

    return result.rows.map((row) => {
      const metadata = row.metadata || {};
      const propagatedToModels = Array.isArray(metadata['propagated_to_models'])
        ? (metadata['propagated_to_models'] as string[])
        : [];
      const reason = typeof metadata['reason'] === 'string'
        ? metadata['reason']
        : row.action === 'delete_context'
        ? 'User requested deletion'
        : row.action === 'redact_context'
        ? 'Data minimization/redaction'
        : 'Data erasure';
      const deletedBy = typeof metadata['deleted_by'] === 'string'
        ? metadata['deleted_by']
        : row.user_id || 'system';

      return {
        elementId: row.entity_id,
        deletedAt: new Date(row.created_at).toISOString(),
        deletedBy,
        reason,
        propagatedToModels,
      };
    });
  }

  private async buildDeletionRecordsByUser(
    orgId: string,
    from: Date,
    to: Date,
  ): Promise<Map<string, DeletionRecord[]>> {
    const result = await db.query<AuditLogRow>(
      `SELECT id, user_id, org_id, action, entity_type, entity_id, metadata, created_at
       FROM audit_log
       WHERE org_id = $1
         AND action IN ('delete_context', 'redact_context', 'delete_profile', 'erase_data')
         AND created_at BETWEEN $2 AND $3
       ORDER BY created_at DESC`,
      [orgId, from.toISOString(), to.toISOString()],
    );

    const byUser = new Map<string, DeletionRecord[]>();

    for (const row of result.rows) {
      if (!byUser.has(row.user_id)) {
        byUser.set(row.user_id, []);
      }

      const metadata = row.metadata || {};
      const propagatedToModels = Array.isArray(metadata['propagated_to_models'])
        ? (metadata['propagated_to_models'] as string[])
        : [];
      const reason = typeof metadata['reason'] === 'string'
        ? metadata['reason']
        : 'Data erasure';
      const deletedBy = typeof metadata['deleted_by'] === 'string'
        ? metadata['deleted_by']
        : row.user_id || 'system';

      byUser.get(row.user_id)!.push({
        elementId: row.entity_id,
        deletedAt: new Date(row.created_at).toISOString(),
        deletedBy,
        reason,
        propagatedToModels,
      });
    }

    return byUser;
  }

  private async buildArticle30Record(orgId: string): Promise<Article30Record> {
    const result = await db.query<OrgRow>(
      `SELECT id, name, contact_email, dpo_email, retention_policy,
              security_measures, third_country_transfers, legal_basis
       FROM organizations
       WHERE id = $1`,
      [orgId],
    );

    if (!result.rows.length) {
      throw new Error(`Organization not found: ${orgId}`);
    }

    const org = result.rows[0];

    const defaultSecurityMeasures = [
      'Encryption at rest (AES-256)',
      'Encryption in transit (TLS 1.3)',
      'Access control (RBAC)',
      'Audit logging',
      'Regular security assessments',
    ];

    return {
      controllerName: org.name,
      controllerContact: org.dpo_email || org.contact_email,
      processingActivityName: 'AI Context Processing and Personalization',
      description:
        'Collection and processing of personal context data to enable personalized AI model interactions, including professional background, behavioral patterns, and communication preferences.',
      dataSubjectCategories: ['employees', 'registered users'],
      dataCategories: ['identity', 'contact', 'behavioral', 'professional'],
      processingPurposes: [
        'AI context personalization',
        'Model migration and portability',
        'Service improvement',
        'Security and fraud prevention',
      ],
      legalBasis: (org.legal_basis as LegalBasis) || 'consent',
      thirdCountryTransfers: org.third_country_transfers || [],
      securityMeasures: org.security_measures || defaultSecurityMeasures,
      retentionPolicy: org.retention_policy || 'Data retained for 2 years after last active use, then securely deleted.',
    };
  }

  private async buildCCPADisclosures(
    orgId: string,
    from: Date,
    to: Date,
  ): Promise<ComplianceReport['ccpaDisclosures']> {
    const disclosureResult = await db.query<{
      category: string;
      disclosure_type: string;
    }>(
      `SELECT DISTINCT
         metadata->>'data_category' AS category,
         metadata->>'disclosure_type' AS disclosure_type
       FROM audit_log
       WHERE org_id = $1
         AND action IN ('share_context', 'sell_data', 'disclose_data')
         AND created_at BETWEEN $2 AND $3`,
      [orgId, from.toISOString(), to.toISOString()],
    );

    const categoriesSold: Set<DataCategory> = new Set();
    const categoriesDisclosed: Set<DataCategory> = new Set();

    for (const row of disclosureResult.rows) {
      if (!row.category) continue;
      const mapped = this.mapSensitivityToDataCategory([row.category]);
      const category = mapped[0] || 'other';
      if (row.disclosure_type === 'sale') {
        categoriesSold.add(category);
      } else {
        categoriesDisclosed.add(category);
      }
    }

    const optOutResult = await db.query<{ user_id: string; created_at: string }>(
      `SELECT user_id, created_at
       FROM audit_log
       WHERE org_id = $1
         AND action = 'ccpa_opt_out'
         AND created_at BETWEEN $2 AND $3
       ORDER BY created_at ASC`,
      [orgId, from.toISOString(), to.toISOString()],
    );

    const optOutRecords = optOutResult.rows.map((row) => ({
      userId: row.user_id,
      optedOutAt: new Date(row.created_at).toISOString(),
    }));

    return {
      categoriesSold: [...categoriesSold],
      categoriesDisclosed: [...categoriesDisclosed],
      optOutRecords,
    };
  }

  mapSensitivityToDataCategory(flags: string[]): DataCategory[] {
    const categories = new Set<DataCategory>();

    for (const flag of flags) {
      const normalized = flag.toLowerCase().trim();
      const mapped = SENSITIVITY_TO_DATA_CATEGORY_MAP[normalized];
      if (mapped) {
        categories.add(mapped);
      } else {
        let found = false;
        for (const [key, value] of Object.entries(SENSITIVITY_TO_DATA_CATEGORY_MAP)) {
          if (normalized.includes(key) || key.includes(normalized)) {
            categories.add(value);
            found = true;
            break;
          }
        }
        if (!found) {
          categories.add('other');
        }
      }
    }

    return [...categories];
  }

  private async countPendingDeletions(orgId: string, from: Date, to: Date): Promise<number> {
    const result = await db.query<{ count: string }>(
      `SELECT COUNT(*) AS count
       FROM audit_log
       WHERE org_id = $1
         AND action = 'deletion_requested'
         AND created_at BETWEEN $2 AND $3
         AND entity_id NOT IN (
           SELECT entity_id FROM audit_log
           WHERE org_id = $1
             AND action IN ('delete_context', 'redact_context', 'erase_data')
             AND created_at BETWEEN $2 AND $3
         )`,
      [orgId, from.toISOString(), to.toISOString()],
    );

    return parseInt(result.rows[0]?.count || '0', 10);
  }

  private async logReportGeneration(
    params: ReportQueryParams,
    report: ComplianceReport,
  ): Promise<void> {
    const { orgId, adminUserId, from, to, format } = params;

    try {
      await db.query(
        `INSERT INTO report_audit_log
           (id, org_id, generated_by, report_id, period_from, period_to, format, record_count, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())`,
        [
          uuidv4(),
          orgId,
          adminUserId,
          report.reportId,
          from.toISOString(),
          to.toISOString(),
          format,
          report.summary.totalDataSubjects,
        ],
      );
    } catch (err) {
      console.error('[ComplianceReportService] Failed to log report generation:', err);
    }
  }
}