import { v4 as uuidv4 } from 'uuid';
import { db } from '../../db/client';
import { encrypt, decrypt } from '../../utils/encryption';
import { config } from '../../config';
import { eventBus } from '../../events/eventBus';
import {
  SiemConfig,
  SiemProvider,
  SiemEventType,
  QueueStatus,
  SiemEvent,
  CreateSiemConfigRequest,
  UpdateSiemConfigRequest,
  SiemConfigResponse,
  SiemTestResult,
  SplunkCredentials,
  SentinelCredentials,
  EventMappingConfig,
} from '../../types/siem';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ENCRYPTION_KEY: string =
  (process.env.SIEM_ENCRYPTION_KEY as string) || config.ENCRYPTION_KEY;

if (!ENCRYPTION_KEY) {
  throw new Error(
    'SIEM service requires SIEM_ENCRYPTION_KEY or ENCRYPTION_KEY to be set',
  );
}

function encryptCredentials(credentials: Record<string, unknown>): string {
  return encrypt(JSON.stringify(credentials), ENCRYPTION_KEY);
}

function decryptCredentials<T = Record<string, unknown>>(enc: string): T {
  return JSON.parse(decrypt(enc, ENCRYPTION_KEY)) as T;
}

function rowToSiemConfig(row: Record<string, unknown>): SiemConfig {
  return {
    id: row.id as string,
    orgId: row.org_id as string,
    provider: row.provider as SiemProvider,
    enabled: row.enabled as boolean,
    displayName: row.display_name as string,
    credentialsEnc: row.credentials_enc as string,
    eventMapping:
      typeof row.event_mapping === 'string'
        ? JSON.parse(row.event_mapping as string)
        : (row.event_mapping as EventMappingConfig),
    endpointConfig:
      typeof row.endpoint_config === 'string'
        ? JSON.parse(row.endpoint_config as string)
        : (row.endpoint_config as SiemConfig['endpointConfig']),
    createdBy: row.created_by as string,
    createdAt: new Date(row.created_at as string),
    updatedAt: new Date(row.updated_at as string),
    deletedAt: row.deleted_at ? new Date(row.deleted_at as string) : undefined,
  };
}

function rowToSiemEvent(row: Record<string, unknown>): SiemEvent {
  return {
    id: row.id as string,
    siemConfigId: row.siem_config_id as string,
    eventType: row.event_type as SiemEventType,
    payload:
      typeof row.payload === 'string'
        ? JSON.parse(row.payload as string)
        : (row.payload as Record<string, unknown>),
    status: row.status as QueueStatus,
    attempts: row.attempts as number,
    lastError: row.last_error as string | undefined,
    createdAt: new Date(row.created_at as string),
    sentAt: row.sent_at ? new Date(row.sent_at as string) : undefined,
    nextRetryAt: new Date(row.next_retry_at as string),
  };
}

function toConfigResponse(cfg: SiemConfig): SiemConfigResponse {
  return {
    id: cfg.id,
    orgId: cfg.orgId,
    provider: cfg.provider,
    enabled: cfg.enabled,
    displayName: cfg.displayName,
    eventMapping: cfg.eventMapping,
    endpointConfig: cfg.endpointConfig,
    createdAt: cfg.createdAt.toISOString(),
    updatedAt: cfg.updatedAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Max retry attempts before a queued event is marked dead
// ---------------------------------------------------------------------------
const MAX_ATTEMPTS = 5;

// ---------------------------------------------------------------------------
// SIEM Service
// ---------------------------------------------------------------------------

export class SiemService {
  // -----------------------------------------------------------------------
  // Config CRUD
  // -----------------------------------------------------------------------

  /**
   * Create a new SIEM configuration for an organisation.
   * Credentials are encrypted before storage.
   */
  async createConfig(
    orgId: string,
    createdBy: string,
    request: CreateSiemConfigRequest,
  ): Promise<SiemConfigResponse> {
    const { provider, displayName, credentials, eventMapping, endpointConfig } =
      request;

    const credentialsEnc = encryptCredentials(
      credentials as Record<string, unknown>,
    );

    const query = `
      INSERT INTO siem_configs (
        id, org_id, provider, enabled, display_name,
        credentials_enc, event_mapping, endpoint_config,
        created_by, created_at, updated_at
      )
      VALUES (
        $1, $2, $3, $4, $5,
        $6, $7::jsonb, $8::jsonb,
        $9, NOW(), NOW()
      )
      RETURNING *
    `;

    const id = uuidv4();

    const result = await db.query(query, [
      id,
      orgId,
      provider,
      true,
      displayName,
      credentialsEnc,
      JSON.stringify(eventMapping),
      JSON.stringify(endpointConfig),
      createdBy,
    ]);

    const cfg = rowToSiemConfig(result.rows[0]);
    return toConfigResponse(cfg);
  }

  /**
   * List all active SIEM configurations for an organisation.
   */
  async listConfigs(orgId: string): Promise<SiemConfigResponse[]> {
    const result = await db.query(
      `SELECT * FROM siem_configs
       WHERE org_id = $1 AND deleted_at IS NULL
       ORDER BY created_at ASC`,
      [orgId],
    );

    return result.rows.map((row: Record<string, unknown>) =>
      toConfigResponse(rowToSiemConfig(row)),
    );
  }

  /**
   * Get a single SIEM config by ID, scoped to an org.
   */
  async getConfig(
    orgId: string,
    configId: string,
  ): Promise<SiemConfigResponse | null> {
    const result = await db.query(
      `SELECT * FROM siem_configs
       WHERE id = $1 AND org_id = $2 AND deleted_at IS NULL`,
      [configId, orgId],
    );

    if (result.rows.length === 0) return null;
    return toConfigResponse(rowToSiemConfig(result.rows[0]));
  }

  /**
   * Get the full internal SiemConfig (including encrypted credentials) by ID.
   * Intended for internal service use only — not exposed via API.
   */
  async getConfigInternal(configId: string): Promise<SiemConfig | null> {
    const result = await db.query(
      `SELECT * FROM siem_configs WHERE id = $1 AND deleted_at IS NULL`,
      [configId],
    );

    if (result.rows.length === 0) return null;
    return rowToSiemConfig(result.rows[0]);
  }

  /**
   * Update an existing SIEM configuration.
   * If credentials are provided they are re-encrypted and stored.
   */
  async updateConfig(
    orgId: string,
    configId: string,
    request: UpdateSiemConfigRequest,
  ): Promise<SiemConfigResponse | null> {
    // Fetch existing to verify ownership and existence
    const existing = await this.getConfigInternal(configId);
    if (!existing || existing.orgId !== orgId) return null;

    const updates: string[] = ['updated_at = NOW()'];
    const params: unknown[] = [];
    let paramIdx = 1;

    if (request.displayName !== undefined) {
      updates.push(`display_name = $${paramIdx++}`);
      params.push(request.displayName);
    }

    if (request.enabled !== undefined) {
      updates.push(`enabled = $${paramIdx++}`);
      params.push(request.enabled);
    }

    if (request.credentials !== undefined) {
      const enc = encryptCredentials(
        request.credentials as Record<string, unknown>,
      );
      updates.push(`credentials_enc = $${paramIdx++}`);
      params.push(enc);
    }

    if (request.eventMapping !== undefined) {
      updates.push(`event_mapping = $${paramIdx++}::jsonb`);
      params.push(JSON.stringify(request.eventMapping));
    }

    if (request.endpointConfig !== undefined) {
      updates.push(`endpoint_config = $${paramIdx++}::jsonb`);
      params.push(JSON.stringify(request.endpointConfig));
    }

    if (updates.length === 1) {
      // Only updated_at — nothing meaningful changed; return current
      return toConfigResponse(existing);
    }

    params.push(configId);
    params.push(orgId);

    const result = await db.query(
      `UPDATE siem_configs
       SET ${updates.join(', ')}
       WHERE id = $${paramIdx++} AND org_id = $${paramIdx++} AND deleted_at IS NULL
       RETURNING *`,
      params,
    );

    if (result.rows.length === 0) return null;
    return toConfigResponse(rowToSiemConfig(result.rows[0]));
  }

  /**
   * Soft-delete a SIEM configuration.
   * Returns true if a row was deleted, false if not found.
   */
  async deleteConfig(orgId: string, configId: string): Promise<boolean> {
    const result = await db.query(
      `UPDATE siem_configs
       SET deleted_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND org_id = $2 AND deleted_at IS NULL
       RETURNING id`,
      [configId, orgId],
    );

    return result.rows.length > 0;
  }

  // -----------------------------------------------------------------------
  // Credential decryption (internal use)
  // -----------------------------------------------------------------------

  /**
   * Decrypt and return the credentials for a given SIEM config.
   * Only for internal service/adapter use.
   */
  decryptConfigCredentials<T = SplunkCredentials | SentinelCredentials>(
    cfg: SiemConfig,
  ): T {
    return decryptCredentials<T>(cfg.credentialsEnc);
  }

  // -----------------------------------------------------------------------
  // Event queue management
  // -----------------------------------------------------------------------

  /**
   * Enqueue a single event for all enabled SIEM configs in an org that
   * have this event type enabled in their eventMapping.
   */
  async enqueueEventForOrg(
    orgId: string,
    eventType: SiemEventType,
    payload: Record<string, unknown>,
  ): Promise<void> {
    const configs = await this.getEnabledConfigsForOrg(orgId);

    const eligibleConfigs = configs.filter((cfg) => {
      const mapping = cfg.eventMapping[eventType];
      // If there's no mapping entry, default to enabled
      return mapping === undefined || mapping.enabled !== false;
    });

    if (eligibleConfigs.length === 0) return;

    await Promise.all(
      eligibleConfigs.map((cfg) =>
        this.enqueueEvent(cfg.id, eventType, payload),
      ),
    );
  }

  /**
   * Enqueue an event to a specific SIEM config queue.
   */
  async enqueueEvent(
    siemConfigId: string,
    eventType: SiemEventType,
    payload: Record<string, unknown>,
  ): Promise<SiemEvent> {
    const id = uuidv4();

    const result = await db.query(
      `INSERT INTO siem_event_queue (
         id, siem_config_id, event_type, payload,
         status, attempts, created_at, next_retry_at
       )
       VALUES ($1, $2, $3, $4::jsonb, 'pending', 0, NOW(), NOW())
       RETURNING *`,
      [id, siemConfigId, eventType, JSON.stringify(payload)],
    );

    return rowToSiemEvent(result.rows[0]);
  }

  /**
   * Fetch a batch of pending/retryable events ready for processing.
   * Atomically marks them as 'sending' to prevent double-processing.
   */
  async dequeuePendingEvents(
    batchSize: number = 50,
  ): Promise<SiemEvent[]> {
    // Use a CTE to atomically select and update
    const result = await db.query(
      `WITH selected AS (
         SELECT id FROM siem_event_queue
         WHERE status IN ('pending', 'sending')
           AND next_retry_at <= NOW()
           AND attempts < $1
         ORDER BY next_retry_at ASC
         LIMIT $2
         FOR UPDATE SKIP LOCKED
       )
       UPDATE siem_event_queue q
       SET status = 'sending', attempts = attempts + 1
       FROM selected
       WHERE q.id = selected.id
       RETURNING q.*`,
      [MAX_ATTEMPTS, batchSize],
    );

    return result.rows.map((row: Record<string, unknown>) =>
      rowToSiemEvent(row),
    );
  }

  /**
   * Mark an event as successfully sent.
   */
  async markEventSent(eventId: string): Promise<void> {
    await db.query(
      `UPDATE siem_event_queue
       SET status = 'sent', sent_at = NOW(), last_error = NULL
       WHERE id = $1`,
      [eventId],
    );
  }

  /**
   * Mark an event as failed, scheduling a retry with exponential back-off.
   * If max attempts reached, mark as 'dead'.
   */
  async markEventFailed(eventId: string, error: string): Promise<void> {
    // Fetch current attempts count
    const result = await db.query(
      `SELECT attempts FROM siem_event_queue WHERE id = $1`,
      [eventId],
    );

    if (result.rows.length === 0) return;

    const attempts: number = result.rows[0].attempts as number;

    if (attempts >= MAX_ATTEMPTS) {
      await db.query(
        `UPDATE siem_event_queue
         SET status = 'dead', last_error = $2
         WHERE id = $1`,
        [eventId, error],
      );
      return;
    }

    // Exponential back-off: 2^attempts minutes, capped at 60 minutes
    const backoffMinutes = Math.min(Math.pow(2, attempts), 60);

    await db.query(
      `UPDATE siem_event_queue
       SET status = 'failed',
           last_error = $2,
           next_retry_at = NOW() + ($3 || ' minutes')::INTERVAL
       WHERE id = $1`,
      [eventId, error, backoffMinutes.toString()],
    );
  }

  /**
   * Get queue statistics for a SIEM config.
   */
  async getQueueStats(siemConfigId: string): Promise<Record<QueueStatus, number>> {
    const result = await db.query(
      `SELECT status, COUNT(*)::int AS count
       FROM siem_event_queue
       WHERE siem_config_id = $1
       GROUP BY status`,
      [siemConfigId],
    );

    const stats: Record<string, number> = {
      pending: 0,
      sending: 0,
      sent: 0,
      failed: 0,
      dead: 0,
    };

    for (const row of result.rows) {
      stats[row.status as string] = row.count as number;
    }

    return stats as Record<QueueStatus, number>;
  }

  /**
   * Retrieve dead-letter events for a SIEM config (for admin inspection).
   */
  async getDeadLetterEvents(
    siemConfigId: string,
    limit: number = 100,
    offset: number = 0,
  ): Promise<SiemEvent[]> {
    const result = await db.query(
      `SELECT * FROM siem_event_queue
       WHERE siem_config_id = $1 AND status = 'dead'
       ORDER BY created_at DESC
       LIMIT $2 OFFSET $3`,
      [siemConfigId, limit, offset],
    );

    return result.rows.map((row: Record<string, unknown>) =>
      rowToSiemEvent(row),
    );
  }

  /**
   * Requeue a dead-letter event for retry.
   */
  async requeueDeadEvent(eventId: string): Promise<boolean> {
    const result = await db.query(
      `UPDATE siem_event_queue
       SET status = 'pending',
           attempts = 0,
           last_error = NULL,
           next_retry_at = NOW()
       WHERE id = $1 AND status = 'dead'
       RETURNING id`,
      [eventId],
    );

    return result.rows.length > 0;
  }

  // -----------------------------------------------------------------------
  // Connection test
  // -----------------------------------------------------------------------

  /**
   * Test connectivity for a given SIEM config by instantiating its adapter
   * and calling testConnection().
   */
  async testConnection(
    orgId: string,
    configId: string,
  ): Promise<SiemTestResult> {
    const cfg = await this.getConfigInternal(configId);
    if (!cfg || cfg.orgId !== orgId) {
      return {
        success: false,
        latencyMs: 0,
        error: 'SIEM configuration not found',
      };
    }

    try {
      if (cfg.provider === 'splunk') {
        const { SplunkAdapter } = await import('./splunk.adapter');
        const credentials = this.decryptConfigCredentials<SplunkCredentials>(cfg);
        const adapter = new SplunkAdapter(
          cfg.endpointConfig as import('../../types/siem').SplunkEndpointConfig,
          credentials,
        );
        return await adapter.testConnection();
      } else if (cfg.provider === 'sentinel') {
        const { SentinelAdapter } = await import('./sentinel.adapter');
        const credentials = this.decryptConfigCredentials<SentinelCredentials>(cfg);
        const adapter = new SentinelAdapter(
          cfg.endpointConfig as import('../../types/siem').SentinelEndpointConfig,
          credentials,
        );
        return await adapter.testConnection();
      }

      return {
        success: false,
        latencyMs: 0,
        error: `Unknown provider: ${cfg.provider as string}`,
      };
    } catch (err) {
      return {
        success: false,
        latencyMs: 0,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  // -----------------------------------------------------------------------
  // Internal helpers
  // -----------------------------------------------------------------------

  private async getEnabledConfigsForOrg(orgId: string): Promise<SiemConfig[]> {
    const result = await db.query(
      `SELECT * FROM siem_configs
       WHERE org_id = $1 AND enabled = true AND deleted_at IS NULL`,
      [orgId],
    );

    return result.rows.map((row: Record<string, unknown>) =>
      rowToSiemConfig(row),
    );
  }

  // -----------------------------------------------------------------------
  // Event bus listeners
  // -----------------------------------------------------------------------

  /**
   * Register listeners on the shared event bus so anomaly and audit events
   * are automatically enqueued for all eligible SIEM configurations.
   *
   * Call this once at application startup.
   */
  registerEventListeners(): void {
    // Anomaly alerts
    eventBus.on(
      'anomaly_alert',
      (data: { orgId: string; alert: Record<string, unknown> }) => {
        this.enqueueEventForOrg(data.orgId, 'anomaly_alert', data.alert).catch(
          (err: unknown) => {
            console.error('[SiemService] Failed to enqueue anomaly_alert:', err);
          },
        );
      },
    );

    // Audit log entries
    eventBus.on(
      'audit_log',
      (data: { orgId: string; entry: Record<string, unknown> }) => {
        this.enqueueEventForOrg(data.orgId, 'audit_log', data.entry).catch(
          (err: unknown) => {
            console.error('[SiemService] Failed to enqueue audit_log:', err);
          },
        );
      },
    );

    // Login events
    eventBus.on(
      'login',
      (data: { orgId: string; event: Record<string, unknown> }) => {
        this.enqueueEventForOrg(data.orgId, 'login', data.event).catch(
          (err: unknown) => {
            console.error('[SiemService] Failed to enqueue login event:', err);
          },
        );
      },
    );

    // Data export events
    eventBus.on(
      'data_export',
      (data: { orgId: string; event: Record<string, unknown> }) => {
        this.enqueueEventForOrg(data.orgId, 'data_export', data.event).catch(
          (err: unknown) => {
            console.error('[SiemService] Failed to enqueue data_export event:', err);
          },
        );
      },
    );

    // Context change events
    eventBus.on(
      'context_change',
      (data: { orgId: string; event: Record<string, unknown> }) => {
        this.enqueueEventForOrg(data.orgId, 'context_change', data.event).catch(
          (err: unknown) => {
            console.error(
              '[SiemService] Failed to enqueue context_change event:',
              err,
            );
          },
        );
      },
    );
  }
}

// ---------------------------------------------------------------------------
// Singleton export
// ---------------------------------------------------------------------------

export const siemService = new SiemService();