export interface AccessReviewEntry {
  userId: string;
  email: string;
  roles: string[];
  lastLoginAt: Date | null;
  createdAt: Date;
  mfaEnabled: boolean;
  activeTokenCount: number;
  riskFlag: 'none' | 'stale' | 'no-mfa' | 'elevated-privilege';
  riskReason: string | null;
}

export interface AccessReviewReport {
  generatedAt: Date;
  reviewedBy: string;
  totalUsers: number;
  flaggedUsers: AccessReviewEntry[];
  cleanUsers: AccessReviewEntry[];
  summary: {
    staleAccounts: number;
    noMfaAccounts: number;
    elevatedPrivilegeAccounts: number;
  };
}

export interface AuditLogRetentionReport {
  generatedAt: Date;
  oldestEntryDate: Date | null;
  newestEntryDate: Date | null;
  totalEntries: number;
  retentionDays: number;
  meetsRequirement: boolean;
  gapAnalysis: AuditLogGap[];
}

export interface AuditLogGap {
  date: string; // YYYY-MM-DD
  entryCount: number;
  flag: 'missing' | 'sparse';
}

export interface EncryptionVerificationReport {
  generatedAt: Date;
  tables: TableEncryptionStatus[];
  allPiiColumnsEncrypted: boolean;
  encryptionAlgorithm: string; // 'AES-256-GCM'
  keyManagementProvider: string;
}

export interface TableEncryptionStatus {
  tableName: string;
  piiColumns: ColumnEncryptionStatus[];
  encryptionAtRestEnabled: boolean;
}

export interface ColumnEncryptionStatus {
  columnName: string;
  encrypted: boolean;
  encryptionMethod: 'application-layer' | 'database-level' | 'none';
  algorithm: string | null;
}

export interface PentestRemediationEntry {
  findingId: string;
  severity: 'critical' | 'high' | 'medium' | 'low' | 'informational';
  title: string;
  description: string;
  cwe: string | null;
  discoveredAt: Date;
  remediatedAt: Date | null;
  status: 'open' | 'in-progress' | 'remediated' | 'accepted-risk' | 'false-positive';
  remediationNotes: string;
  verifiedBy: string | null;
}

export interface AccessReviewFilter {
  includeStale?: boolean;
  includeNoMfa?: boolean;
  includeElevatedPrivilege?: boolean;
  staleDaysThreshold?: number;
}

export interface AuditLogQueryOptions {
  startDate?: Date;
  endDate?: Date;
  sparseThreshold?: number;
  retentionDays?: number;
}

export interface EncryptionVerificationOptions {
  sampleSize?: number;
  keyManagementProvider?: string;
  encryptionAlgorithm?: string;
}

export interface SOC2ReportMetadata {
  reportId: string;
  generatedAt: Date;
  generatedBy: string;
  platform: string;
  version: string;
  environment: 'production' | 'staging' | 'development';
}

export interface SOC2ControlStatus {
  controlId: string;
  controlName: string;
  category: 'CC1' | 'CC2' | 'CC3' | 'CC4' | 'CC5' | 'CC6' | 'CC7' | 'CC8' | 'CC9' | 'A1' | 'C1' | 'PI1' | 'P1';
  description: string;
  status: 'implemented' | 'partial' | 'not-implemented' | 'not-applicable';
  evidence: string[];
  owner: string;
  lastReviewedAt: Date;
  nextReviewAt: Date;
  notes: string | null;
}

export interface SOC2ControlsMatrix {
  metadata: SOC2ReportMetadata;
  controls: SOC2ControlStatus[];
  overallComplianceScore: number;
  implementedCount: number;
  partialCount: number;
  notImplementedCount: number;
  notApplicableCount: number;
}

export interface IncidentResponseEvent {
  incidentId: string;
  detectedAt: Date;
  reportedAt: Date;
  resolvedAt: Date | null;
  severity: 'p0-critical' | 'p1-high' | 'p2-medium' | 'p3-low';
  title: string;
  description: string;
  affectedSystems: string[];
  affectedUsers: number | null;
  rootCause: string | null;
  timeline: IncidentTimelineEntry[];
  remediationSteps: string[];
  postMortemUrl: string | null;
  status: 'open' | 'investigating' | 'mitigating' | 'resolved' | 'closed';
  assignedTo: string;
  notificationsSent: IncidentNotification[];
}

export interface IncidentTimelineEntry {
  timestamp: Date;
  actor: string;
  action: string;
  notes: string | null;
}

export interface IncidentNotification {
  notifiedAt: Date;
  channel: 'email' | 'slack' | 'pagerduty' | 'sms' | 'phone';
  recipient: string;
  message: string;
  acknowledged: boolean;
  acknowledgedAt: Date | null;
}

export interface PentestRemediationLog {
  metadata: SOC2ReportMetadata;
  pentestProvider: string;
  pentestStartDate: Date;
  pentestEndDate: Date;
  reportVersion: string;
  findings: PentestRemediationEntry[];
  summary: {
    total: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
    informational: number;
    remediated: number;
    open: number;
    inProgress: number;
    acceptedRisk: number;
    falsePositive: number;
  };
}

export interface DatabaseEncryptionConfig {
  provider: 'aws-rds' | 'gcp-cloud-sql' | 'azure-sql' | 'self-managed';
  encryptionAtRest: boolean;
  encryptionInTransit: boolean;
  tlsVersion: string | null;
  kmsKeyId: string | null;
  algorithm: string;
}

export interface KeyManagementInfo {
  provider: string;
  keyRotationEnabled: boolean;
  keyRotationIntervalDays: number | null;
  lastRotatedAt: Date | null;
  keyIds: string[];
  accessControlPolicy: string | null;
}

export interface ComplianceSummary {
  framework: 'SOC2-Type-I' | 'SOC2-Type-II';
  auditPeriodStart: Date;
  auditPeriodEnd: Date;
  accessReview: {
    completed: boolean;
    reportPath: string | null;
    flaggedUserCount: number;
    lastRunAt: Date | null;
  };
  auditLogRetention: {
    meetsRequirement: boolean;
    retentionDays: number;
    lastCheckedAt: Date | null;
  };
  encryptionVerification: {
    allColumnsEncrypted: boolean;
    lastVerifiedAt: Date | null;
    reportPath: string | null;
  };
  pentestRemediation: {
    lastPentestDate: Date | null;
    openCriticalFindings: number;
    openHighFindings: number;
    allCriticalRemediated: boolean;
  };
  overallStatus: 'compliant' | 'non-compliant' | 'needs-review';
}