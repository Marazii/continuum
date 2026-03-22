export interface Employee {
  id: string;
  name: string;
  email: string;
  department: string;
  enrolledAt: string | null;
  profileStatus: 'enrolled' | 'pending' | 'not_enrolled';
  lastActivityAt: string | null;
  connectedModels: string[];
}

export interface EmployeeListResponse {
  employees: Employee[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ContextElement {
  id: string;
  dimension:
    | 'factual_profile'
    | 'reasoning_style'
    | 'communication_profile'
    | 'knowledge_graph'
    | 'emotional_fingerprint';
  key: string;
  value: string;
  sourceModel: string;
  sourceConversationId: string;
  capturedAt: string;
  sensitivityFlag: boolean;
}

export interface EmployeeDetail extends Employee {
  contextInventory: ContextElement[];
  baselineComputedAt: string | null;
}

export interface BackupSchedule {
  frequency: 'hourly' | 'daily' | 'weekly' | 'monthly';
  retentionDays: number;
  enabled: boolean;
  nextRunAt: string | null;
  lastRunAt: string | null;
  lastRunStatus: 'success' | 'failed' | 'running' | null;
}

export interface Snapshot {
  id: string;
  employeeId: string;
  createdAt: string;
  sizeBytes: number;
  label: string;
}

export interface ConfidenceBreakdown {
  factor: string;
  contribution: number;
  description: string;
}

export interface AnomalyAlert {
  id: string;
  employeeId: string;
  employeeName: string;
  detectedAt: string;
  anomalyType: string;
  description: string;
  confidenceScore: number;
  status: 'active' | 'dismissed';
  severity: 'low' | 'medium' | 'high' | 'critical';
  breakdown: ConfidenceBreakdown[];
}

export interface AnomalyListResponse {
  alerts: AnomalyAlert[];
  total: number;
  page: number;
  pageSize: number;
}

export interface RestoreJobStatus {
  jobId: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  employeeId: string;
  snapshotId: string;
  startedAt: string;
  completedAt: string | null;
  error: string | null;
}

export interface EnrollEmployeeResponse extends Employee {}

export interface InitiateRestoreResponse {
  jobId: string;
}

export type EmployeeProfileStatus = Employee['profileStatus'];

export type BackupFrequency = BackupSchedule['frequency'];

export type BackupRunStatus = BackupSchedule['lastRunStatus'];

export type AnomalyStatus = AnomalyAlert['status'];

export type AnomalySeverity = AnomalyAlert['severity'];

export type RestoreStatus = RestoreJobStatus['status'];

export type ContextDimension = ContextElement['dimension'];

export interface EmployeeContextResponse {
  employeeId: string;
  contextInventory: ContextElement[];
}

export interface FetchEmployeesParams {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: EmployeeProfileStatus | string;
}

export interface FetchAnomalyAlertsParams {
  page?: number;
  pageSize?: number;
  status?: AnomalyStatus;
}

export interface UpdateBackupSchedulePayload {
  frequency?: BackupFrequency;
  retentionDays?: number;
  enabled?: boolean;
}

export interface RestorePayload {
  employeeId: string;
  snapshotId: string;
}