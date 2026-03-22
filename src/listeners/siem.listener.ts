import { eventBus } from '../events/eventBus';
import { siemService } from '../services/siem.service';
import { SiemEventType } from '../types/siem';
import type { AnomalyAlert } from '../services/anomaly/anomaly.types';
import type { AuditLogEntry } from '../services/audit/audit.types';

/**
 * SIEM Event Bus Listener
 *
 * Subscribes to `anomaly_alert` and `audit_log` events emitted on the
 * application event bus and forwards them to the SIEM service for queuing
 * and eventual delivery to configured Splunk / Sentinel integrations.
 */

let initialized = false;

/**
 * Initialize the SIEM listener.  Safe to call multiple times — subsequent
 * calls are no-ops so that tests can import this module without duplicating
 * listeners.
 */
export function initSiemListener(): void {
  if (initialized) {
    return;
  }
  initialized = true;

  // ------------------------------------------------------------------ //
  //  anomaly_alert
  // ------------------------------------------------------------------ //
  eventBus.on('anomaly_alert', async (alert: AnomalyAlert) => {
    try {
      const payload: Record<string, unknown> = {
        alertId: alert.id,
        orgId: alert.orgId,
        severity: alert.severity,
        score: alert.score,
        type: alert.type,
        description: alert.description,
        detectedAt: alert.detectedAt instanceof Date
          ? alert.detectedAt.toISOString()
          : alert.detectedAt,
        metadata: alert.metadata ?? {},
        source: 'anomaly_detection',
      };

      await siemService.enqueueEvent(
        alert.orgId,
        'anomaly_alert' as SiemEventType,
        payload,
      );
    } catch (err) {
      // Log but do not crash the process — SIEM forwarding is best-effort
      console.error('[SiemListener] Failed to enqueue anomaly_alert event', {
        alertId: (alert as AnomalyAlert).id,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  // ------------------------------------------------------------------ //
  //  audit_log
  // ------------------------------------------------------------------ //
  eventBus.on('audit_log', async (entry: AuditLogEntry) => {
    try {
      const payload: Record<string, unknown> = {
        auditId: entry.id,
        orgId: entry.orgId,
        userId: entry.userId,
        action: entry.action,
        resource: entry.resource,
        resourceId: entry.resourceId,
        ipAddress: entry.ipAddress,
        userAgent: entry.userAgent,
        result: entry.result,
        details: entry.details ?? {},
        timestamp: entry.timestamp instanceof Date
          ? entry.timestamp.toISOString()
          : entry.timestamp,
        source: 'audit_log',
      };

      // Determine a more specific event type when the action maps to a
      // well-known SIEM event type; fall back to the generic 'audit_log'.
      const eventType: SiemEventType = resolveAuditEventType(entry.action);

      await siemService.enqueueEvent(
        entry.orgId,
        eventType,
        payload,
      );
    } catch (err) {
      console.error('[SiemListener] Failed to enqueue audit_log event', {
        auditId: (entry as AuditLogEntry).id,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  console.info('[SiemListener] Subscribed to anomaly_alert and audit_log events');
}

/**
 * Map well-known audit action strings to a more specific SiemEventType.
 * Falls back to `'audit_log'` for any unrecognised action.
 */
function resolveAuditEventType(action: string | undefined): SiemEventType {
  if (!action) {
    return 'audit_log';
  }

  const normalised = action.toLowerCase();

  if (
    normalised === 'login' ||
    normalised === 'user.login' ||
    normalised === 'auth.login' ||
    normalised === 'login_success' ||
    normalised === 'login_failure'
  ) {
    return 'login';
  }

  if (
    normalised === 'data_export' ||
    normalised === 'export' ||
    normalised === 'data.export' ||
    normalised === 'report.export'
  ) {
    return 'data_export';
  }

  if (
    normalised === 'context_change' ||
    normalised === 'context.change' ||
    normalised === 'context.update' ||
    normalised === 'org.context_changed'
  ) {
    return 'context_change';
  }

  return 'audit_log';
}

/**
 * Remove all SIEM listeners from the event bus.
 * Primarily useful in test teardown.
 */
export function destroySiemListener(): void {
  if (!initialized) {
    return;
  }
  eventBus.removeAllListeners('anomaly_alert');
  eventBus.removeAllListeners('audit_log');
  initialized = false;
}