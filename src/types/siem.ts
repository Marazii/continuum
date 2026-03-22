
export type SiemProvider = 'splunk' | 'sentinel';
export type SiemEventType = 'anomaly_alert' | 'audit_log' | 'login' | 'data_export' | 'context_change';
export type QueueStatus = 'pending' | 'sending' | 'sent' | 'failed' | 'dead';

export interface SiemConfig {
  id: string;
  orgId: string;
  provider: SiemProvider;
  enabled: boolean;
  displayName: string;
  /** Encrypted with SIEM_ENCRYPTION_KEY; never returned in API responses */
  credentialsEnc: string;
  /** Maps internal event types to provider-specific index/sourcetype/category */
  eventMapping: EventMappingConfig;
  /** Non-secret endpoint config */
  endpointConfig: SplunkEndpointConfig | SentinelEndpointConfig;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

export interface SplunkEndpointConfig {
  hecUrl: string;       // e.g. "https://splunk.corp.com:8088/services/collector/event"
  index: string;
  sourcetype: string;
  source: string;
  tlsVerify: boolean;
}

export interface SplunkCredentials {
  hecToken: string;     // secret — stored encrypted
}

export interface SentinelEndpointConfig {
  workspaceId: string;    // Azure Log Analytics workspace ID
  dcrImmutableId: string; // Data Collection Rule immutable ID
  dcrStreamName: string;  // Custom stream name, e.g. "Custom-ContinuumEvents"
  region: string;         // Azure region, e.g. "eastus"
}

export interface SentinelCredentials {
  tenantId: string;
  clientId: string;
  clientSecret: string;   // secret — stored encrypted
}

export interface EventMappingConfig {
  /** Key: SiemEventType, Value: provider-specific routing overrides */
  [eventType: string]: EventMappingEntry;
}

export interface EventMappingEntry {
  enabled: boolean;
  /** Splunk: override index/sourcetype per event type */
  splunkIndex?: string;
  splunkSourcetype?: string;
  /** Sentinel: override stream name per event type */
  sentinelStreamName?: string;
  /** Optional field transforms: rename/drop fields */
  fieldMap?: { [sourceField: string]: string | null }; // null = drop field
}

export interface SiemEvent {
  id: string;
  siemConfigId: string;
  eventType: SiemEventType;
  payload: Record<string, unknown>;
  status: QueueStatus;
  attempts: number;
  lastError?: string;
  createdAt: Date;
  sentAt?: Date;
  nextRetryAt: Date;
}

// ─── Request / Response DTOs ──────────────────────────────────────────────────

export interface CreateSiemConfigRequest {
  provider: SiemProvider;
  displayName: string;
  credentials: SplunkCredentials | SentinelCredentials;
  eventMapping: EventMappingConfig;
  endpointConfig: SplunkEndpointConfig | SentinelEndpointConfig;
}

export interface UpdateSiemConfigRequest {
  displayName?: string;
  enabled?: boolean;
  credentials?: SplunkCredentials | SentinelCredentials;
  eventMapping?: EventMappingConfig;
  endpointConfig?: SplunkEndpointConfig | SentinelEndpointConfig;
}

export interface SiemConfigResponse {
  id: string;
  orgId: string;
  provider: SiemProvider;
  enabled: boolean;
  displayName: string;
  eventMapping: EventMappingConfig;
  endpointConfig: SplunkEndpointConfig | SentinelEndpointConfig;
  createdAt: string;
  updatedAt: string;
  // credentials NOT included
}

export interface SiemTestResult {
  success: boolean;
  latencyMs: number;
  error?: string;
}

// ─── Type guards ──────────────────────────────────────────────────────────────

export function isSplunkEndpointConfig(
  config: SplunkEndpointConfig | SentinelEndpointConfig
): config is SplunkEndpointConfig {
  return (config as SplunkEndpointConfig).hecUrl !== undefined;
}

export function isSentinelEndpointConfig(
  config: SplunkEndpointConfig | SentinelEndpointConfig
): config is SentinelEndpointConfig {
  return (config as SentinelEndpointConfig).workspaceId !== undefined;
}

export function isSplunkCredentials(
  credentials: SplunkCredentials | SentinelCredentials
): credentials is SplunkCredentials {
  return (credentials as SplunkCredentials).hecToken !== undefined;
}

export function isSentinelCredentials(
  credentials: SplunkCredentials | SentinelCredentials
): credentials is SentinelCredentials {
  return (credentials as SentinelCredentials).clientSecret !== undefined;
}

export function isSiemEventType(value: string): value is SiemEventType {
  const validTypes: SiemEventType[] = [
    'anomaly_alert',
    'audit_log',
    'login',
    'data_export',
    'context_change',
  ];
  return validTypes.includes(value as SiemEventType);
}

export function isQueueStatus(value: string): value is QueueStatus {
  const validStatuses: QueueStatus[] = ['pending', 'sending', 'sent', 'failed', 'dead'];
  return validStatuses.includes(value as QueueStatus);
}

// ─── DB row shape (snake_case from PostgreSQL) ────────────────────────────────

export interface SiemConfigRow {
  id: string;
  org_id: string;
  provider: SiemProvider;
  enabled: boolean;
  display_name: string;
  credentials_enc: string;
  event_mapping: EventMappingConfig;
  endpoint_config: SplunkEndpointConfig | SentinelEndpointConfig;
  created_by: string;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
}

export interface SiemEventRow {
  id: string;
  siem_config_id: string;
  event_type: SiemEventType;
  payload: Record<string, unknown>;
  status: QueueStatus;
  attempts: number;
  last_error: string | null;
  created_at: Date;
  sent_at: Date | null;
  next_retry_at: Date;
}

// ─── Utility: map DB rows to domain objects ───────────────────────────────────

export function siemConfigFromRow(row: SiemConfigRow): SiemConfig {
  return {
    id: row.id,
    orgId: row.org_id,
    provider: row.provider,
    enabled: row.enabled,
    displayName: row.display_name,
    credentialsEnc: row.credentials_enc,
    eventMapping: row.event_mapping,
    endpointConfig: row.endpoint_config,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at ?? undefined,
  };
}

export function siemEventFromRow(row: SiemEventRow): SiemEvent {
  return {
    id: row.id,
    siemConfigId: row.siem_config_id,
    eventType: row.event_type,
    payload: row.payload,
    status: row.status,
    attempts: row.attempts,
    lastError: row.last_error ?? undefined,
    createdAt: row.created_at,
    sentAt: row.sent_at ?? undefined,
    nextRetryAt: row.next_retry_at,
  };
}

export function siemConfigToResponse(config: SiemConfig): SiemConfigResponse {
  return {
    id: config.id,
    orgId: config.orgId,
    provider: config.provider,
    enabled: config.enabled,
    displayName: config.displayName,
    eventMapping: config.eventMapping,
    endpointConfig: config.endpointConfig,
    createdAt: config.createdAt.toISOString(),
    updatedAt: config.updatedAt.toISOString(),
  };
}

// ─── Error types ──────────────────────────────────────────────────────────────

export class SiemError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SiemError';
  }
}

export class SiemAuthError extends SiemError {
  public readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'SiemAuthError';
    this.statusCode = statusCode;
  }
}

export class SiemTransportError extends SiemError {
  public readonly statusCode?: number;

  constructor(message: string, statusCode?: number) {
    super(message);
    this.name = 'SiemTransportError';
    this.statusCode = statusCode;
  }
}

export class SiemConfigNotFoundError extends SiemError {
  constructor(id: string) {
    super(`SIEM config not found: ${id}`);
    this.name = 'SiemConfigNotFoundError';
  }
}

export class SiemValidationError extends SiemError {
  public readonly field: string;

  constructor(field: string, message: string) {
    super(message);
    this.name = 'SiemValidationError';
    this.field = field;
  }
}

// ─── Constants ────────────────────────────────────────────────────────────────

export const SIEM_PROVIDERS: SiemProvider[] = ['splunk', 'sentinel'];

export const SIEM_EVENT_TYPES: SiemEventType[] = [
  'anomaly_alert',
  'audit_log',
  'login',
  'data_export',
  'context_change',
];

export const QUEUE_STATUSES: QueueStatus[] = ['pending', 'sending', 'sent', 'failed', 'dead'];

/** Maximum delivery attempts before a queued event is marked dead */
export const MAX_SIEM_ATTEMPTS = 5;

/** Base retry delay in milliseconds (exponential backoff applied on top) */
export const SIEM_BASE_RETRY_DELAY_MS = 30_000;

/** Worker poll interval in milliseconds */
export const SIEM_WORKER_POLL_INTERVAL_MS = 15_000;

/** Maximum batch size for a single HEC/DCR submission */
export const SIEM_BATCH_SIZE = 50;

/** HTTP request timeout in milliseconds */
export const SIEM_REQUEST_TIMEOUT_MS = 15_000;