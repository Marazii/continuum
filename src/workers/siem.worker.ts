import { db } from '../db/client';
import { eventBus } from '../events/eventBus';
import { scheduleJob } from './scheduler';
import { decrypt } from '../utils/encryption';
import { config } from '../config';
import { SplunkAdapter } from '../services/integrations/splunk.adapter';
import { SentinelAdapter } from '../services/integrations/sentinel.adapter';
import {
  SiemConfig,
  SiemEventType,
  SiemEvent,
  SplunkEndpointConfig,
  SplunkCredentials,
  SentinelEndpointConfig,
  SentinelCredentials,
  EventMappingConfig,
  QueueStatus,
} from '../types/siem';

// ─── Constants ────────────────────────────────────────────────────────────────

const POLL_CRON = '*/30 * * * * *'; // every 30 seconds
const BATCH_SIZE = 50;
const MAX_ATTEMPTS = 5;
const DEAD_LETTER_THRESHOLD = MAX_ATTEMPTS;

// Exponential back-off delays in seconds: attempt 1→30s, 2→120s, 3→600s, 4→1800s, 5→dead
const RETRY_DELAYS_SECONDS = [30, 120, 600, 1800];

const ENCRYPTION_KEY =
  (process.env.SIEM_ENCRYPTION_KEY as string) || config.ENCRYPTION_KEY;

// ─── In-memory adapter cache ──────────────────────────────────────────────────

interface AdapterCacheEntry {
  adapter: SplunkAdapter | SentinelAdapter;
  cachedAt: number; // ms
  configUpdatedAt: number; // ms — used to invalidate when config changes
}

const adapterCache = new Map<string, AdapterCacheEntry>();
const ADAPTER_TTL_MS = 5 * 60 * 1000; // 5 minutes

// ─── Helpers ─────────────────────────────────────────────────────────────────

function retryDelaySeconds(attempts: number): number {
  const idx = Math.min(attempts, RETRY_DELAYS_SECONDS.length - 1);
  return RETRY_DELAYS_SECONDS[idx];
}

function decryptCredentials(credentialsEnc: string): SplunkCredentials | SentinelCredentials {
  const decrypted = decrypt(credentialsEnc, ENCRYPTION_KEY);
  return JSON.parse(decrypted);
}

function buildAdapter(siemConfig: SiemConfig): SplunkAdapter | SentinelAdapter {
  const credentials = decryptCredentials(siemConfig.credentialsEnc);

  if (siemConfig.provider === 'splunk') {
    return new SplunkAdapter(
      siemConfig.endpointConfig as SplunkEndpointConfig,
      credentials as SplunkCredentials
    );
  } else if (siemConfig.provider === 'sentinel') {
    return new SentinelAdapter(
      siemConfig.endpointConfig as SentinelEndpointConfig,
      credentials as SentinelCredentials
    );
  }

  throw new Error(`Unknown SIEM provider: ${(siemConfig as SiemConfig).provider}`);
}

function getOrCreateAdapter(siemConfig: SiemConfig): SplunkAdapter | SentinelAdapter {
  const now = Date.now();
  const configUpdatedAt = siemConfig.updatedAt.getTime();
  const cached = adapterCache.get(siemConfig.id);

  if (
    cached &&
    now - cached.cachedAt < ADAPTER_TTL_MS &&
    cached.configUpdatedAt === configUpdatedAt
  ) {
    return cached.adapter;
  }

  const adapter = buildAdapter(siemConfig);
  adapterCache.set(siemConfig.id, { adapter, cachedAt: now, configUpdatedAt });
  return adapter;
}

// ─── DB helpers ──────────────────────────────────────────────────────────────

async function fetchSiemConfig(siemConfigId: string): Promise<SiemConfig | null> {
  const result = await db.query<{
    id: string;
    org_id: string;
    provider: string;
    enabled: boolean;
    display_name: string;
    credentials_enc: string;
    event_mapping: EventMappingConfig;
    endpoint_config: SplunkEndpointConfig | SentinelEndpointConfig;
    created_by: string;
    created_at: Date;
    updated_at: Date;
    deleted_at: Date | null;
  }>(
    `SELECT * FROM siem_configs WHERE id = $1 AND deleted_at IS NULL`,
    [siemConfigId]
  );

  if (result.rows.length === 0) return null;

  const row = result.rows[0];
  return {
    id: row.id,
    orgId: row.org_id,
    provider: row.provider as SiemConfig['provider'],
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

async function fetchPendingEvents(): Promise<SiemEvent[]> {
  const result = await db.query<{
    id: string;
    siem_config_id: string;
    event_type: string;
    payload: Record<string, unknown>;
    status: string;
    attempts: number;
    last_error: string | null;
    created_at: Date;
    sent_at: Date | null;
    next_retry_at: Date;
  }>(
    `
    SELECT eq.*
    FROM siem_event_queue eq
    JOIN siem_configs sc ON sc.id = eq.siem_config_id
    WHERE eq.status IN ('pending', 'sending')
      AND eq.next_retry_at <= NOW()
      AND sc.enabled = true
      AND sc.deleted_at IS NULL
    ORDER BY eq.next_retry_at ASC
    LIMIT $1
    FOR UPDATE OF eq SKIP LOCKED
    `,
    [BATCH_SIZE]
  );

  return result.rows.map((row) => ({
    id: row.id,
    siemConfigId: row.siem_config_id,
    eventType: row.event_type as SiemEventType,
    payload: row.payload,
    status: row.status as QueueStatus,
    attempts: row.attempts,
    lastError: row.last_error ?? undefined,
    createdAt: row.created_at,
    sentAt: row.sent_at ?? undefined,
    nextRetryAt: row.next_retry_at,
  }));
}

async function markEventSending(eventId: string): Promise<void> {
  await db.query(
    `UPDATE siem_event_queue SET status = 'sending', attempts = attempts + 1 WHERE id = $1`,
    [eventId]
  );
}

async function markEventSent(eventId: string): Promise<void> {
  await db.query(
    `UPDATE siem_event_queue SET status = 'sent', sent_at = NOW(), last_error = NULL WHERE id = $1`,
    [eventId]
  );
}

async function markEventFailed(
  eventId: string,
  attempts: number,
  errorMessage: string
): Promise<void> {
  const isDead = attempts >= DEAD_LETTER_THRESHOLD;
  const nextStatus: QueueStatus = isDead ? 'dead' : 'failed';
  const delay = retryDelaySeconds(attempts);

  await db.query(
    `
    UPDATE siem_event_queue
    SET
      status = $2,
      last_error = $3,
      next_retry_at = CASE WHEN $2 = 'failed' THEN NOW() + ($4 || ' seconds')::INTERVAL ELSE next_retry_at END
    WHERE id = $1
    `,
    [eventId, nextStatus, errorMessage.substring(0, 2048), String(delay)]
  );
}

async function enqueueEvent(
  siemConfigId: string,
  eventType: SiemEventType,
  payload: Record<string, unknown>
): Promise<void> {
  await db.query(
    `
    INSERT INTO siem_event_queue (siem_config_id, event_type, payload, status, attempts, next_retry_at)
    VALUES ($1, $2, $3, 'pending', 0, NOW())
    `,
    [siemConfigId, eventType, JSON.stringify(payload)]
  );
}

async function fetchEnabledConfigs(): Promise<SiemConfig[]> {
  const result = await db.query<{
    id: string;
    org_id: string;
    provider: string;
    enabled: boolean;
    display_name: string;
    credentials_enc: string;
    event_mapping: EventMappingConfig;
    endpoint_config: SplunkEndpointConfig | SentinelEndpointConfig;
    created_by: string;
    created_at: Date;
    updated_at: Date;
    deleted_at: Date | null;
  }>(
    `SELECT * FROM siem_configs WHERE enabled = true AND deleted_at IS NULL`
  );

  return result.rows.map((row) => ({
    id: row.id,
    orgId: row.org_id,
    provider: row.provider as SiemConfig['provider'],
    enabled: row.enabled,
    displayName: row.display_name,
    credentialsEnc: row.credentials_enc,
    eventMapping: row.event_mapping,
    endpointConfig: row.endpoint_config,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at ?? undefined,
  }));
}

// ─── Event processing ─────────────────────────────────────────────────────────

async function processEvent(event: SiemEvent): Promise<void> {
  const siemConfig = await fetchSiemConfig(event.siemConfigId);

  if (!siemConfig) {
    // Config was deleted; mark event as dead
    await db.query(
      `UPDATE siem_event_queue SET status = 'dead', last_error = 'SIEM config not found or deleted' WHERE id = $1`,
      [event.id]
    );
    return;
  }

  // Check if this event type is enabled in the mapping
  const mappingEntry = siemConfig.eventMapping[event.eventType];
  if (mappingEntry && mappingEntry.enabled === false) {
    // Silently drop — mark as sent to avoid retrying
    await db.query(
      `UPDATE siem_event_queue SET status = 'sent', sent_at = NOW(), last_error = 'event type disabled in mapping' WHERE id = $1`,
      [event.id]
    );
    return;
  }

  await markEventSending(event.id);

  try {
    const adapter = getOrCreateAdapter(siemConfig);

    if (siemConfig.provider === 'splunk') {
      await (adapter as SplunkAdapter).sendEvent(
        event.eventType,
        event.payload,
        siemConfig.eventMapping
      );
    } else if (siemConfig.provider === 'sentinel') {
      await (adapter as SentinelAdapter).sendEvent(
        event.eventType,
        event.payload,
        siemConfig.eventMapping
      );
    } else {
      throw new Error(`Unknown provider: ${(siemConfig as SiemConfig).provider}`);
    }

    await markEventSent(event.id);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const newAttempts = event.attempts + 1;
    console.error(
      `[siem.worker] Failed to send event ${event.id} (attempt ${newAttempts}): ${message}`
    );
    await markEventFailed(event.id, newAttempts, message);
  }
}

// ─── Poll loop ────────────────────────────────────────────────────────────────

let isPolling = false;

async function pollQueue(): Promise<void> {
  if (isPolling) {
    console.debug('[siem.worker] Poll skipped — previous poll still running');
    return;
  }

  isPolling = true;

  try {
    // Fetch pending events inside a transaction so FOR UPDATE SKIP LOCKED works
    const client = await (db as import('pg').Pool).connect();
    let events: SiemEvent[] = [];

    try {
      await client.query('BEGIN');
      const result = await client.query<{
        id: string;
        siem_config_id: string;
        event_type: string;
        payload: Record<string, unknown>;
        status: string;
        attempts: number;
        last_error: string | null;
        created_at: Date;
        sent_at: Date | null;
        next_retry_at: Date;
      }>(
        `
        SELECT eq.*
        FROM siem_event_queue eq
        JOIN siem_configs sc ON sc.id = eq.siem_config_id
        WHERE eq.status IN ('pending', 'sending')
          AND eq.next_retry_at <= NOW()
          AND sc.enabled = true
          AND sc.deleted_at IS NULL
        ORDER BY eq.next_retry_at ASC
        LIMIT $1
        FOR UPDATE OF eq SKIP LOCKED
        `,
        [BATCH_SIZE]
      );

      events = result.rows.map((row) => ({
        id: row.id,
        siemConfigId: row.siem_config_id,
        eventType: row.event_type as SiemEventType,
        payload: row.payload,
        status: row.status as QueueStatus,
        attempts: row.attempts,
        lastError: row.last_error ?? undefined,
        createdAt: row.created_at,
        sentAt: row.sent_at ?? undefined,
        nextRetryAt: row.next_retry_at,
      }));

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    if (events.length === 0) return;

    console.info(`[siem.worker] Processing ${events.length} queued SIEM events`);

    // Process events concurrently but with a concurrency limit
    const CONCURRENCY = 10;
    for (let i = 0; i < events.length; i += CONCURRENCY) {
      const batch = events.slice(i, i + CONCURRENCY);
      await Promise.allSettled(batch.map((event) => processEvent(event)));
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[siem.worker] Unexpected error during poll: ${message}`);
  } finally {
    isPolling = false;
  }
}

// ─── Event bus listeners ──────────────────────────────────────────────────────

/**
 * Enqueue an event for all enabled SIEM configs that have this event type enabled.
 */
async function enqueueForAllConfigs(
  eventType: SiemEventType,
  payload: Record<string, unknown>
): Promise<void> {
  try {
    const configs = await fetchEnabledConfigs();
    const promises = configs
      .filter((cfg) => {
        const entry = cfg.eventMapping[eventType];
        // If no explicit mapping, default to enabled
        return !entry || entry.enabled !== false;
      })
      .map((cfg) => enqueueEvent(cfg.id, eventType, payload));

    await Promise.allSettled(promises);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[siem.worker] Failed to enqueue ${eventType} event: ${message}`);
  }
}

function setupEventBusListeners(): void {
  // Anomaly alerts
  eventBus.on('anomaly_alert', (payload: Record<string, unknown>) => {
    enqueueForAllConfigs('anomaly_alert', payload).catch((err) => {
      console.error('[siem.worker] anomaly_alert enqueue error:', err);
    });
  });

  // Audit log entries
  eventBus.on('audit_log', (payload: Record<string, unknown>) => {
    enqueueForAllConfigs('audit_log', payload).catch((err) => {
      console.error('[siem.worker] audit_log enqueue error:', err);
    });
  });

  // Login events
  eventBus.on('login', (payload: Record<string, unknown>) => {
    enqueueForAllConfigs('login', payload).catch((err) => {
      console.error('[siem.worker] login enqueue error:', err);
    });
  });

  // Data export events
  eventBus.on('data_export', (payload: Record<string, unknown>) => {
    enqueueForAllConfigs('data_export', payload).catch((err) => {
      console.error('[siem.worker] data_export enqueue error:', err);
    });
  });

  // Context change events
  eventBus.on('context_change', (payload: Record<string, unknown>) => {
    enqueueForAllConfigs('context_change', payload).catch((err) => {
      console.error('[siem.worker] context_change enqueue error:', err);
    });
  });

  console.info('[siem.worker] Event bus listeners registered');
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Manually enqueue a SIEM event for a specific config.
 * Useful for direct enqueuing from API routes or services.
 */
export async function enqueueSiemEvent(
  siemConfigId: string,
  eventType: SiemEventType,
  payload: Record<string, unknown>
): Promise<void> {
  await enqueueEvent(siemConfigId, eventType, payload);
}

/**
 * Manually trigger the poll loop (e.g., for testing or immediate flush).
 */
export async function triggerPoll(): Promise<void> {
  await pollQueue();
}

/**
 * Invalidate the adapter cache for a specific SIEM config.
 * Should be called when a config is updated via the API.
 */
export function invalidateAdapterCache(siemConfigId: string): void {
  adapterCache.delete(siemConfigId);
  console.info(`[siem.worker] Adapter cache invalidated for config ${siemConfigId}`);
}

/**
 * Initialize the SIEM worker:
 * 1. Register event bus listeners
 * 2. Schedule the polling job
 */
export function initSiemWorker(): void {
  console.info('[siem.worker] Initializing SIEM worker');

  setupEventBusListeners();

  scheduleJob('siem-event-queue-poller', POLL_CRON, async () => {
    await pollQueue();
  });

  console.info('[siem.worker] SIEM worker initialized — polling every 30 seconds');
}