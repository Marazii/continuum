import { Router, Request, Response, NextFunction } from 'express';
import { Pool } from 'pg';
import { requireAuth } from '../middleware/auth.middleware';

const router = Router();
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Provider-specific API validation endpoints
const PROVIDER_VALIDATION: Record<string, { url: string; authHeader: (key: string) => Record<string, string> }> = {
  chatgpt: {
    url: 'https://api.openai.com/v1/models',
    authHeader: (key) => ({ Authorization: `Bearer ${key}` }),
  },
  claude: {
    url: 'https://api.anthropic.com/v1/models',
    authHeader: (key) => ({
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
    }),
  },
  gemini: {
    url: 'https://generativelanguage.googleapis.com/v1beta/models',
    authHeader: (key) => ({ 'x-goog-api-key': key }),
  },
  perplexity: {
    url: 'https://api.perplexity.ai/chat/completions',
    authHeader: (key) => ({ Authorization: `Bearer ${key}` }),
  },
};

/**
 * POST /api/models/connect
 * Validates an API key against the provider, then stores the connection.
 */
router.post('/connect', requireAuth, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = (req as any).user?.sub ?? (req as any).user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }

    const { provider, api_key } = req.body;

    if (!provider || !api_key) {
      res.status(400).json({ error: 'provider and api_key are required' });
      return;
    }

    const validProviders = ['chatgpt', 'claude', 'gemini', 'perplexity'];
    if (!validProviders.includes(provider)) {
      res.status(400).json({ error: `Invalid provider. Must be one of: ${validProviders.join(', ')}` });
      return;
    }

    // --- Validate the API key against the provider ---
    const validation = PROVIDER_VALIDATION[provider];
    if (validation) {
      try {
        const testRes = await fetch(validation.url, {
          method: 'GET',
          headers: {
            ...validation.authHeader(api_key),
          },
        });

        if (!testRes.ok) {
          const body = await testRes.text().catch(() => '');
          console.warn(`[Models] API key validation failed for ${provider}: ${testRes.status} ${body.slice(0, 200)}`);
          res.status(400).json({
            error: 'Invalid API key',
            details: `The ${provider} API rejected this key (HTTP ${testRes.status}). Please check that you copied the full key.`,
          });
          return;
        }
      } catch (fetchErr: any) {
        console.warn(`[Models] Could not reach ${provider} API:`, fetchErr.message);
        // Don't block connection if we can't reach the provider — just warn
      }
    }

    // --- Store the connection ---
    const apiKeyLast4 = api_key.slice(-4);

    const result = await pool.query(
      `INSERT INTO model_connections (user_id, provider, connection_method, api_key_encrypted, api_key_last4, status, display_name, elements_synced, last_sync_at)
       VALUES ($1, $2, 'api_key', $3, $4, 'connected', $5, 0, NOW())
       ON CONFLICT (user_id, provider) DO UPDATE SET
         api_key_encrypted = EXCLUDED.api_key_encrypted,
         api_key_last4 = EXCLUDED.api_key_last4,
         status = 'connected',
         updated_at = NOW()
       RETURNING id, provider, connection_method, api_key_last4, status, display_name, elements_synced, last_sync_at, created_at`,
      [userId, provider, api_key, apiKeyLast4, provider]
    );

    const row = result.rows[0];

    res.status(200).json({
      id: row.id,
      model: row.provider,
      display_name: row.display_name,
      connection_method: row.connection_method,
      api_key_last4: row.api_key_last4,
      status: row.status,
      elements_synced: row.elements_synced,
      last_sync_at: row.last_sync_at,
      created_at: row.created_at,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/models
 * Lists all model connections for the authenticated user.
 */
router.get('/', requireAuth, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = (req as any).user?.sub ?? (req as any).user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }

    const result = await pool.query(
      `SELECT id, provider, connection_method, api_key_last4, status, display_name, elements_synced, last_sync_at, created_at
       FROM model_connections
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [userId]
    );

    const connections = result.rows.map((row) => ({
      id: row.id,
      model: row.provider,
      display_name: row.display_name || row.provider,
      connection_method: row.connection_method,
      api_key_last4: row.api_key_last4,
      status: row.status,
      elements_synced: row.elements_synced,
      last_sync_at: row.last_sync_at,
      created_at: row.created_at,
    }));

    res.status(200).json({ connections });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/models/:id/sync-count
 * Updates the elements_synced count after an extraction.
 */
router.patch('/:id/sync-count', requireAuth, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = (req as any).user?.sub ?? (req as any).user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }

    const { id } = req.params;
    const { elements_synced } = req.body;

    if (typeof elements_synced !== 'number') {
      res.status(400).json({ error: 'elements_synced must be a number' });
      return;
    }

    const result = await pool.query(
      `UPDATE model_connections SET elements_synced = $1, last_sync_at = NOW(), updated_at = NOW()
       WHERE id = $2 AND user_id = $3
       RETURNING id, elements_synced, last_sync_at`,
      [elements_synced, id, userId]
    );

    if (result.rowCount === 0) {
      res.status(404).json({ error: 'Connection not found' });
      return;
    }

    res.status(200).json(result.rows[0]);
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/models/:id
 * Disconnects a model (deletes the connection).
 */
router.delete('/:id', requireAuth, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = (req as any).user?.sub ?? (req as any).user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }

    const { id } = req.params;

    const result = await pool.query(
      `DELETE FROM model_connections WHERE id = $1 AND user_id = $2 RETURNING id`,
      [id, userId]
    );

    if (result.rowCount === 0) {
      res.status(404).json({ error: 'Connection not found' });
      return;
    }

    res.status(200).json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
