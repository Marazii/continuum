import { v4 as uuidv4 } from 'uuid';
import {
  SiemEventType,
  SiemEvent,
  EventMappingConfig,
  EventMappingEntry,
  QueueStatus,
} from '../../types/siem';

// ---------------------------------------------------------------------------
// Canonical source-object shapes (as emitted by existing services)
// ---------------------------------------------------------------------------

export interface AnomalyAlert {
  id: string;
  orgId: string;
  userId?: string;
  type: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  score: number;
  description: string;
  metadata: Record<string, unknown>;
  detectedAt: Date;
  resolvedAt?: Date;
  acknowledged: boolean;
}

export interface AuditLogEntry {
  id: string;
  orgId: string;
  userId?: string;
  actorEmail?: string;
  action: string;
  resource: string;
  resourceId?: string;
  outcome: 'success' | 'failure' | 'partial';
  ipAddress?: string;
  userAgent?: string;
  metadata: Record<string, unknown>;
  timestamp: Date;
}

// ---------------------------------------------------------------------------
// Normalized SiemEvent payload shape (after field transforms applied)
// ---------------------------------------------------------------------------

export interface NormalizedAnomalyPayload {
  event_id: string;
  event_type: SiemEventType;
  timestamp: string;           // ISO-8601
  org_id: string;
  user_id?: string;
  anomaly_type: string;
  severity: string;
  score: number;
  description: string;
  acknowledged: boolean;
  resolved_at?: string;
  metadata: Record<string, unknown>;
  source_system: 'enterprise_shield';
}

export interface NormalizedAuditPayload {
  event_id: string;
  event_type: SiemEventType;
  timestamp: string;           // ISO-8601
  org_id: string;
  user_id?: string;
  actor_email?: string;
  action: string;
  resource: string;
  resource_id?: string;
  outcome: string;
  ip_address?: string;
  user_agent?: string;
  metadata: Record<string, unknown>;
  source_system: 'enterprise_shield';
}

export type NormalizedPayload = NormalizedAnomalyPayload | NormalizedAuditPayload;

// ---------------------------------------------------------------------------
// Mapping-rule helpers
// ---------------------------------------------------------------------------

/**
 * Resolve which SiemEventType an AuditLogEntry maps to based on its `action`
 * field, falling back to the generic `audit_log` type.
 */
function resolveAuditEventType(entry: AuditLogEntry): SiemEventType {
  const action = entry.action.toLowerCase();

  if (
    action === 'login' ||
    action === 'login_success' ||
    action === 'login_failure' ||
    action === 'sso_login' ||
    action === 'mfa_challenge'
  ) {
    return 'login';
  }

  if (
    action === 'data_export' ||
    action === 'export_request' ||
    action === 'bulk_export' ||
    action === 'download'
  ) {
    return 'data_export';
  }

  if (
    action === 'context_change' ||
    action === 'org_context_switch' ||
    action === 'tenant_switch' ||
    action === 'impersonate'
  ) {
    return 'context_change';
  }

  return 'audit_log';
}

// ---------------------------------------------------------------------------
// Field-transform engine
// ---------------------------------------------------------------------------

/**
 * Apply the `fieldMap` defined in an EventMappingEntry to a payload object.
 *
 * Rules:
 *  - If `fieldMap[sourceField]` is a non-null string  → rename the key
 *  - If `fieldMap[sourceField]` is `null`             → drop the field entirely
 *  - Keys not listed in `fieldMap`                    → pass through unchanged
 *
 * The transform operates on a shallow copy; nested objects are not deep-cloned.
 */
export function applyFieldTransforms(
  payload: Record<string, unknown>,
  fieldMap: { [sourceField: string]: string | null } | undefined
): Record<string, unknown> {
  if (!fieldMap || Object.keys(fieldMap).length === 0) {
    return { ...payload };
  }

  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(payload)) {
    if (Object.prototype.hasOwnProperty.call(fieldMap, key)) {
      const mapping = fieldMap[key];
      if (mapping === null) {
        // Drop the field
        continue;
      }
      // Rename the field
      result[mapping] = value;
    } else {
      // Pass through
      result[key] = value;
    }
  }

  return result;
}

/**
 * Resolve the EventMappingEntry for a given event type.
 * Returns a default "enabled with no overrides" entry when no mapping exists.
 */
export function resolveEventMappingEntry(
  eventType: SiemEventType,
  eventMapping: EventMappingConfig
): EventMappingEntry {
  const entry = eventMapping[eventType];
  if (!entry) {
    return { enabled: true };
  }
  return entry;
}

// ---------------------------------------------------------------------------
// Core mapper functions
// ---------------------------------------------------------------------------

/**
 * Map an `AnomalyAlert` to a normalized SiemEvent payload.
 *
 * Steps:
 *  1. Build the canonical NormalizedAnomalyPayload.
 *  2. Look up the EventMappingEntry for `anomaly_alert`.
 *  3. Apply any field-level transforms defined in `fieldMap`.
 *  4. Wrap into a SiemEvent skeleton (without db-assigned fields like `sentAt`).
 *
 * @param alert         The anomaly alert emitted by the anomaly-detection service.
 * @param siemConfigId  The UUID of the target SiemConfig row.
 * @param eventMapping  The EventMappingConfig stored on the SiemConfig.
 * @returns             A SiemEvent ready to be persisted to `siem_event_queue`.
 */
export function mapAnomalyAlertToSiemEvent(
  alert: AnomalyAlert,
  siemConfigId: string,
  eventMapping: EventMappingConfig
): SiemEvent {
  const eventType: SiemEventType = 'anomaly_alert';

  const mappingEntry = resolveEventMappingEntry(eventType, eventMapping);

  // Canonical payload — all fields snake_cased for SIEM convention
  const canonical: NormalizedAnomalyPayload = {
    event_id: alert.id,
    event_type: eventType,
    timestamp: alert.detectedAt.toISOString(),
    org_id: alert.orgId,
    ...(alert.userId !== undefined ? { user_id: alert.userId } : {}),
    anomaly_type: alert.type,
    severity: alert.severity,
    score: alert.score,
    description: alert.description,
    acknowledged: alert.acknowledged,
    ...(alert.resolvedAt !== undefined
      ? { resolved_at: alert.resolvedAt.toISOString() }
      : {}),
    metadata: alert.metadata,
    source_system: 'enterprise_shield',
  };

  // Apply field-level transforms
  const transformedPayload = applyFieldTransforms(
    canonical as unknown as Record<string, unknown>,
    mappingEntry.fieldMap
  );

  const now = new Date();

  return {
    id: uuidv4(),
    siemConfigId,
    eventType,
    payload: transformedPayload,
    status: 'pending' as QueueStatus,
    attempts: 0,
    createdAt: now,
    nextRetryAt: now,
  };
}

/**
 * Map an `AuditLogEntry` to a normalized SiemEvent payload.
 *
 * Steps:
 *  1. Resolve the fine-grained SiemEventType from the audit action.
 *  2. Build the canonical NormalizedAuditPayload.
 *  3. Look up the EventMappingEntry for the resolved type (with fallback to `audit_log`).
 *  4. Apply any field-level transforms defined in `fieldMap`.
 *  5. Wrap into a SiemEvent skeleton.
 *
 * @param entry         The audit log entry emitted by the audit service.
 * @param siemConfigId  The UUID of the target SiemConfig row.
 * @param eventMapping  The EventMappingConfig stored on the SiemConfig.
 * @returns             A SiemEvent ready to be persisted to `siem_event_queue`.
 */
export function mapAuditLogEntryToSiemEvent(
  entry: AuditLogEntry,
  siemConfigId: string,
  eventMapping: EventMappingConfig
): SiemEvent {
  const eventType: SiemEventType = resolveAuditEventType(entry);

  // If the resolved specific type is disabled, fall back to the generic audit_log mapping
  let mappingEntry = resolveEventMappingEntry(eventType, eventMapping);
  if (!mappingEntry.enabled && eventType !== 'audit_log') {
    mappingEntry = resolveEventMappingEntry('audit_log', eventMapping);
  }

  // Canonical payload — all fields snake_cased for SIEM convention
  const canonical: NormalizedAuditPayload = {
    event_id: entry.id,
    event_type: eventType,
    timestamp: entry.timestamp.toISOString(),
    org_id: entry.orgId,
    ...(entry.userId !== undefined ? { user_id: entry.userId } : {}),
    ...(entry.actorEmail !== undefined ? { actor_email: entry.actorEmail } : {}),
    action: entry.action,
    resource: entry.resource,
    ...(entry.resourceId !== undefined ? { resource_id: entry.resourceId } : {}),
    outcome: entry.outcome,
    ...(entry.ipAddress !== undefined ? { ip_address: entry.ipAddress } : {}),
    ...(entry.userAgent !== undefined ? { user_agent: entry.userAgent } : {}),
    metadata: entry.metadata,
    source_system: 'enterprise_shield',
  };

  // Apply field-level transforms
  const transformedPayload = applyFieldTransforms(
    canonical as unknown as Record<string, unknown>,
    mappingEntry.fieldMap
  );

  const now = new Date();

  return {
    id: uuidv4(),
    siemConfigId,
    eventType,
    payload: transformedPayload,
    status: 'pending' as QueueStatus,
    attempts: 0,
    createdAt: now,
    nextRetryAt: now,
  };
}

// ---------------------------------------------------------------------------
// Batch helpers
// ---------------------------------------------------------------------------

/**
 * Map multiple AnomalyAlert objects to SiemEvents.
 * Events for which the eventMapping marks `enabled: false` are filtered out.
 */
export function mapAnomalyAlertsBatch(
  alerts: AnomalyAlert[],
  siemConfigId: string,
  eventMapping: EventMappingConfig
): SiemEvent[] {
  const results: SiemEvent[] = [];

  for (const alert of alerts) {
    const entry = resolveEventMappingEntry('anomaly_alert', eventMapping);
    if (!entry.enabled) {
      continue;
    }
    results.push(mapAnomalyAlertToSiemEvent(alert, siemConfigId, eventMapping));
  }

  return results;
}

/**
 * Map multiple AuditLogEntry objects to SiemEvents.
 * Events for which the eventMapping (and its fallback) marks `enabled: false`
 * are filtered out.
 */
export function mapAuditLogEntriesBatch(
  entries: AuditLogEntry[],
  siemConfigId: string,
  eventMapping: EventMappingConfig
): SiemEvent[] {
  const results: SiemEvent[] = [];

  for (const entry of entries) {
    const eventType = resolveAuditEventType(entry);
    const mappingEntry = resolveEventMappingEntry(eventType, eventMapping);

    // Check both specific and generic mapping for enabled flag
    if (!mappingEntry.enabled) {
      const fallback = resolveEventMappingEntry('audit_log', eventMapping);
      if (!fallback.enabled) {
        continue;
      }
    }

    results.push(mapAuditLogEntryToSiemEvent(entry, siemConfigId, eventMapping));
  }

  return results;
}

// ---------------------------------------------------------------------------
// Generic dispatcher
// ---------------------------------------------------------------------------

export type MappableSource = AnomalyAlert | AuditLogEntry;

function isAnomalyAlert(source: MappableSource): source is AnomalyAlert {
  return (
    typeof (source as AnomalyAlert).severity !== 'undefined' &&
    typeof (source as AnomalyAlert).score !== 'undefined' &&
    typeof (source as AnomalyAlert).detectedAt !== 'undefined'
  );
}

/**
 * Generic dispatcher that accepts either source type and routes to the
 * appropriate mapper. Useful for the event-bus listener which handles
 * heterogeneous streams.
 */
export function mapSourceToSiemEvent(
  source: MappableSource,
  siemConfigId: string,
  eventMapping: EventMappingConfig
): SiemEvent {
  if (isAnomalyAlert(source)) {
    return mapAnomalyAlertToSiemEvent(source, siemConfigId, eventMapping);
  }
  return mapAuditLogEntryToSiemEvent(source as AuditLogEntry, siemConfigId, eventMapping);
}

// ---------------------------------------------------------------------------
// Re-exports for convenience
// ---------------------------------------------------------------------------

export { resolveAuditEventType };