import { Router, Request, Response, NextFunction } from 'express';
import { db } from '../../db/client';
import { requireRole } from '../../middleware/requireRole';
import { authenticate } from '../../middleware/auth';
import { encrypt, decrypt } from '../../utils/encryption';
import { config } from '../../config';
import { SplunkAdapter } from '../../services/integrations/splunk.adapter';
import { SentinelAdapter } from '../../services/integrations/sentinel.adapter';
import {
  SiemProvider,
  SiemConfig,
  SiemConfigResponse,
  CreateSiemConfigRequest,
  UpdateSiemConfigRequest,
  SplunkEndpointConfig,
  SentinelEndpointConfig,
  SplunkCredentials,
  SentinelCredentials,
  EventMappingConfig,
} from '../../types/siem';

const router = Router();

const SIEM_ENCRYPTION_KEY: string =
  (process.env.SIEM_ENCRYPTION_KEY as string) || config.ENCRYPTION_KEY;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function encryptCredentials(credentials: object): string {
  return encrypt(JSON.stringify(credentials), SIEM_ENCRYPTION_KEY);
}

function decryptCredentials<T>(enc: string): T {
  return JSON.parse(decrypt(enc, SIEM_ENCRYPTION_KEY)) as T;
}

function toSiemConfigResponse(row: Record<string, unknown>): SiemConfigResponse {
  return {
    id: row.id as string,
    orgId: row.org_id as string,
    provider: row.provider as SiemProvider,
    enabled: row.enabled as boolean,
    displayName: row.display_name as string,
    eventMapping: (typeof row.event_mapping === 'string'
      ? JSON.parse(row.event_mapping)
      : row.event_mapping) as EventMappingConfig,
    endpointConfig: (typeof row.endpoint_config === 'string'
      ? JSON.parse(row.endpoint_config)
      : row.endpoint_config) as SplunkEndpointConfig | SentinelEndpointConfig,
    createdAt: (row.created_at as Date).toISOString(),
    updatedAt: (row.updated_at as Date).toISOString(),
  };
}

function getOrgId(req: Request): string {
  // org_id is attached by the auth middleware or comes from request context
  return (req as Request & { user?: { orgId?: string; org_id?: string } }).user?.orgId ||
    (req as Request & { user?: { orgId?: string; org_id?: string } }).user?.org_id ||
    (req.headers['x-org-id'] as string);
}

function getUserId(req: Request): string {
  return (req as Request & { user?: { id?: string; userId?: string } }).user?.id ||
    (req as Request & { user?: { id?: string; userId?: string } }).user?.userId ||
    '';
}

function validateCreateBody(body: unknown): body is CreateSiemConfigRequest {
  if (!body || typeof body !== 'object') return false;
  const b = body as Record<string, unknown>;
  if (!b.provider || !['splunk', 'sentinel'].includes(b.provider as string)) return false;
  if (!b.displayName || typeof b.displayName !== 'string') return false;
  if (!b.credentials || typeof b.credentials !== 'object') return false;
  if (!b.endpointConfig || typeof b.endpointConfig !== 'object') return false;
  if (!b.eventMapping || typeof b.eventMapping !== 'object') return false;
  return true;
}

function validateSplunkEndpoint(ec: unknown): ec is SplunkEndpointConfig {
  if (!ec || typeof ec !== 'object') return false;
  const e = ec as Record<string, unknown>;
  return (
    typeof e.hecUrl === 'string' &&
    typeof e.index === 'string' &&
    typeof e.sourcetype === 'string' &&
    typeof e.source === 'string' &&
    typeof e.tlsVerify === 'boolean'
  );
}

function validateSentinelEndpoint(ec: unknown): ec is SentinelEndpointConfig {
  if (!ec || typeof ec !== 'object') return false;
  const e = ec as Record<string, unknown>;
  return (
    typeof e.workspaceId === 'string' &&
    typeof e.dcrImmutableId === 'string' &&
    typeof e.dcrStreamName === 'string' &&
    typeof e.region === 'string'
  );
}

function buildAdapter(
  provider: SiemProvider,
  endpointConfig: SplunkEndpointConfig | SentinelEndpointConfig,
  credentialsEnc: string
): SplunkAdapter | SentinelAdapter {
  if (provider === 'splunk') {
    const creds = decryptCredentials<SplunkCredentials>(credentialsEnc);
    return new SplunkAdapter(endpointConfig as SplunkEndpointConfig, creds);
  } else {
    const creds = decryptCredentials<SentinelCredentials>(credentialsEnc);
    return new SentinelAdapter(endpointConfig as SentinelEndpointConfig, creds);
  }
}

// ─── Apply auth middleware to all routes ──────────────────────────────────────

router.use(authenticate);
router.use(requireRole('enterprise_admin'));

// ─── GET /enterprise/siem ─────────────────────────────────────────────────────
// List all SIEM configs for the org

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getOrgId(req);
    if (!orgId) {
      return res.status(400).json({ error: 'org_id is required' });
    }

    const result = await db.query(
      `SELECT id, org_id, provider, enabled, display_name,
              event_mapping, endpoint_config, created_by, created_at, updated_at
       FROM siem_configs
       WHERE org_id = $1 AND deleted_at IS NULL
       ORDER BY created_at DESC`,
      [orgId]
    );

    const configs = result.rows.map(toSiemConfigResponse);
    return res.status(200).json({ data: configs, total: configs.length });
  } catch (err) {
    return next(err);
  }
});

// ─── GET /enterprise/siem/:id ─────────────────────────────────────────────────
// Get a single SIEM config

router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getOrgId(req);
    const { id } = req.params;

    if (!orgId) {
      return res.status(400).json({ error: 'org_id is required' });
    }

    const result = await db.query(
      `SELECT id, org_id, provider, enabled, display_name,
              event_mapping, endpoint_config, created_by, created_at, updated_at
       FROM siem_configs
       WHERE id = $1 AND org_id = $2 AND deleted_at IS NULL`,
      [id, orgId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'SIEM config not found' });
    }

    return res.status(200).json({ data: toSiemConfigResponse(result.rows[0]) });
  } catch (err) {
    return next(err);
  }
});

// ─── POST /enterprise/siem ────────────────────────────────────────────────────
// Create a new SIEM config

router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getOrgId(req);
    const userId = getUserId(req);

    if (!orgId) {
      return res.status(400).json({ error: 'org_id is required' });
    }

    if (!validateCreateBody(req.body)) {
      return res.status(400).json({
        error: 'Invalid request body. Required: provider, displayName, credentials, endpointConfig, eventMapping',
      });
    }

    const body = req.body as CreateSiemConfigRequest;

    // Validate endpoint config matches provider
    if (body.provider === 'splunk' && !validateSplunkEndpoint(body.endpointConfig)) {
      return res.status(400).json({
        error: 'Invalid endpointConfig for Splunk. Required: hecUrl, index, sourcetype, source, tlsVerify',
      });
    }
    if (body.provider === 'sentinel' && !validateSentinelEndpoint(body.endpointConfig)) {
      return res.status(400).json({
        error: 'Invalid endpointConfig for Sentinel. Required: workspaceId, dcrImmutableId, dcrStreamName, region',
      });
    }

    // Validate credentials fields
    if (body.provider === 'splunk') {
      const creds = body.credentials as Record<string, unknown>;
      if (!creds.hecToken || typeof creds.hecToken !== 'string') {
        return res.status(400).json({ error: 'Splunk credentials require hecToken' });
      }
    }
    if (body.provider === 'sentinel') {
      const creds = body.credentials as Record<string, unknown>;
      if (!creds.tenantId || !creds.clientId || !creds.clientSecret) {
        return res.status(400).json({ error: 'Sentinel credentials require tenantId, clientId, clientSecret' });
      }
    }

    const credentialsEnc = encryptCredentials(body.credentials);

    const result = await db.query(
      `INSERT INTO siem_configs
         (org_id, provider, enabled, display_name, credentials_enc, event_mapping, endpoint_config, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, org_id, provider, enabled, display_name,
                 event_mapping, endpoint_config, created_by, created_at, updated_at`,
      [
        orgId,
        body.provider,
        true,
        body.displayName,
        credentialsEnc,
        JSON.stringify(body.eventMapping),
        JSON.stringify(body.endpointConfig),
        userId,
      ]
    );

    return res.status(201).json({ data: toSiemConfigResponse(result.rows[0]) });
  } catch (err) {
    return next(err);
  }
});

// ─── PATCH /enterprise/siem/:id ───────────────────────────────────────────────
// Update a SIEM config

router.patch('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getOrgId(req);
    const { id } = req.params;

    if (!orgId) {
      return res.status(400).json({ error: 'org_id is required' });
    }

    // Fetch existing record
    const existing = await db.query(
      `SELECT * FROM siem_configs WHERE id = $1 AND org_id = $2 AND deleted_at IS NULL`,
      [id, orgId]
    );

    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'SIEM config not found' });
    }

    const body = req.body as UpdateSiemConfigRequest;
    const row = existing.rows[0];

    // Build update fields dynamically
    const updates: string[] = [];
    const values: unknown[] = [];
    let paramIndex = 1;

    if (body.displayName !== undefined) {
      updates.push(`display_name = $${paramIndex++}`);
      values.push(body.displayName);
    }

    if (body.enabled !== undefined) {
      if (typeof body.enabled !== 'boolean') {
        return res.status(400).json({ error: 'enabled must be a boolean' });
      }
      updates.push(`enabled = $${paramIndex++}`);
      values.push(body.enabled);
    }

    if (body.credentials !== undefined) {
      const provider: SiemProvider = row.provider as SiemProvider;
      if (provider === 'splunk') {
        const creds = body.credentials as Record<string, unknown>;
        if (!creds.hecToken || typeof creds.hecToken !== 'string') {
          return res.status(400).json({ error: 'Splunk credentials require hecToken' });
        }
      }
      if (provider === 'sentinel') {
        const creds = body.credentials as Record<string, unknown>;
        if (!creds.tenantId || !creds.clientId || !creds.clientSecret) {
          return res.status(400).json({ error: 'Sentinel credentials require tenantId, clientId, clientSecret' });
        }
      }
      updates.push(`credentials_enc = $${paramIndex++}`);
      values.push(encryptCredentials(body.credentials));
    }

    if (body.eventMapping !== undefined) {
      updates.push(`event_mapping = $${paramIndex++}`);
      values.push(JSON.stringify(body.eventMapping));
    }

    if (body.endpointConfig !== undefined) {
      const provider: SiemProvider = row.provider as SiemProvider;
      if (provider === 'splunk' && !validateSplunkEndpoint(body.endpointConfig)) {
        return res.status(400).json({ error: 'Invalid endpointConfig for Splunk' });
      }
      if (provider === 'sentinel' && !validateSentinelEndpoint(body.endpointConfig)) {
        return res.status(400).json({ error: 'Invalid endpointConfig for Sentinel' });
      }
      updates.push(`endpoint_config = $${paramIndex++}`);
      values.push(JSON.stringify(body.endpointConfig));
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    updates.push(`updated_at = NOW()`);
    values.push(id, orgId);

    const updateQuery = `
      UPDATE siem_configs
      SET ${updates.join(', ')}
      WHERE id = $${paramIndex++} AND org_id = $${paramIndex++} AND deleted_at IS NULL
      RETURNING id, org_id, provider, enabled, display_name,
                event_mapping, endpoint_config, created_by, created_at, updated_at
    `;

    const result = await db.query(updateQuery, values);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'SIEM config not found' });
    }

    return res.status(200).json({ data: toSiemConfigResponse(result.rows[0]) });
  } catch (err) {
    return next(err);
  }
});

// ─── DELETE /enterprise/siem/:id ──────────────────────────────────────────────
// Soft-delete a SIEM config

router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getOrgId(req);
    const { id } = req.params;

    if (!orgId) {
      return res.status(400).json({ error: 'org_id is required' });
    }

    const result = await db.query(
      `UPDATE siem_configs
       SET deleted_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND org_id = $2 AND deleted_at IS NULL
       RETURNING id`,
      [id, orgId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'SIEM config not found' });
    }

    return res.status(200).json({ message: 'SIEM config deleted successfully', id });
  } catch (err) {
    return next(err);
  }
});

// ─── POST /enterprise/siem/:id/test ───────────────────────────────────────────
// Test connection for a SIEM config

router.post('/:id/test', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getOrgId(req);
    const { id } = req.params;

    if (!orgId) {
      return res.status(400).json({ error: 'org_id is required' });
    }

    // Fetch the full record including credentials
    const result = await db.query(
      `SELECT id, org_id, provider, enabled, display_name,
              credentials_enc, event_mapping, endpoint_config,
              created_by, created_at, updated_at
       FROM siem_configs
       WHERE id = $1 AND org_id = $2 AND deleted_at IS NULL`,
      [id, orgId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'SIEM config not found' });
    }

    const row = result.rows[0];
    const provider = row.provider as SiemProvider;
    const endpointConfig = (
      typeof row.endpoint_config === 'string'
        ? JSON.parse(row.endpoint_config)
        : row.endpoint_config
    ) as SplunkEndpointConfig | SentinelEndpointConfig;

    const adapter = buildAdapter(provider, endpointConfig, row.credentials_enc as string);

    const testResult = await adapter.testConnection();

    if (testResult.success) {
      return res.status(200).json({
        data: testResult,
        message: 'Connection test successful',
      });
    } else {
      return res.status(200).json({
        data: testResult,
        message: 'Connection test failed',
      });
    }
  } catch (err) {
    // Catch adapter-level errors and return them as part of the test result
    if (err instanceof Error) {
      return res.status(200).json({
        data: {
          success: false,
          latencyMs: 0,
          error: err.message,
        },
        message: 'Connection test failed with error',
      });
    }
    return next(err);
  }
});

// ─── GET /enterprise/siem/:id/queue ───────────────────────────────────────────
// Get event queue stats for a SIEM config

router.get('/:id/queue', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getOrgId(req);
    const { id } = req.params;

    if (!orgId) {
      return res.status(400).json({ error: 'org_id is required' });
    }

    // Verify config exists and belongs to org
    const configCheck = await db.query(
      `SELECT id FROM siem_configs WHERE id = $1 AND org_id = $2 AND deleted_at IS NULL`,
      [id, orgId]
    );

    if (configCheck.rows.length === 0) {
      return res.status(404).json({ error: 'SIEM config not found' });
    }

    // Get queue statistics
    const statsResult = await db.query(
      `SELECT
         status,
         COUNT(*) as count,
         MAX(attempts) as max_attempts,
         MIN(created_at) as oldest_event,
         MAX(created_at) as newest_event
       FROM siem_event_queue
       WHERE siem_config_id = $1
       GROUP BY status`,
      [id]
    );

    // Get recent failed events
    const recentFailed = await db.query(
      `SELECT id, event_type, status, attempts, last_error, created_at, next_retry_at
       FROM siem_event_queue
       WHERE siem_config_id = $1 AND status IN ('failed', 'dead')
       ORDER BY created_at DESC
       LIMIT 10`,
      [id]
    );

    const stats: Record<string, unknown> = {};
    for (const row of statsResult.rows) {
      stats[row.status as string] = {
        count: parseInt(row.count as string, 10),
        maxAttempts: parseInt(row.max_attempts as string, 10),
        oldestEvent: row.oldest_event,
        newestEvent: row.newest_event,
      };
    }

    return res.status(200).json({
      data: {
        siemConfigId: id,
        stats,
        recentFailed: recentFailed.rows.map((r) => ({
          id: r.id,
          eventType: r.event_type,
          status: r.status,
          attempts: r.attempts,
          lastError: r.last_error,
          createdAt: (r.created_at as Date).toISOString(),
          nextRetryAt: r.next_retry_at ? (r.next_retry_at as Date).toISOString() : null,
        })),
      },
    });
  } catch (err) {
    return next(err);
  }
});

// ─── DELETE /enterprise/siem/:id/queue ────────────────────────────────────────
// Purge dead/failed events from the queue for a SIEM config

router.delete('/:id/queue', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = getOrgId(req);
    const { id } = req.params;
    const { status } = req.query;

    if (!orgId) {
      return res.status(400).json({ error: 'org_id is required' });
    }

    // Verify config exists and belongs to org
    const configCheck = await db.query(
      `SELECT id FROM siem_configs WHERE id = $1 AND org_id = $2 AND deleted_at IS NULL`,
      [id, orgId]
    );

    if (configCheck.rows.length === 0) {
      return res.status(404).json({ error: 'SIEM config not found' });
    }

    const allowedStatuses = ['dead', 'failed', 'sent'];
    let targetStatus: string | null = null;

    if (status) {
      if (!allowedStatuses.includes(status as string)) {
        return res.status(400).json({
          error: `Invalid status filter. Allowed values: ${allowedStatuses.join(', ')}`,
        });
      }
      targetStatus = status as string;
    }

    let deleteQuery: string;
    let queryParams: unknown[];

    if (targetStatus) {
      deleteQuery = `
        DELETE FROM siem_event_queue
        WHERE siem_config_id = $1 AND status = $2
        RETURNING id`;
      queryParams = [id, targetStatus];
    } else {
      deleteQuery = `
        DELETE FROM siem_event_queue
        WHERE siem_config_id = $1 AND status IN ('dead', 'failed', 'sent')
        RETURNING id`;
      queryParams = [id];
    }

    const deleteResult = await db.query(deleteQuery, queryParams);

    return res.status(200).json({
      message: `Purged ${deleteResult.rowCount} events from the queue`,
      deleted: deleteResult.rowCount,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;