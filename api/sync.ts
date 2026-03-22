/**
 * Sync API — status, manual trigger, and history.
 *
 * GET  /api/sync/status        — scheduler status + recent runs
 * POST /api/sync/trigger       — trigger sync for the authenticated user
 * GET  /api/sync/history       — list sync runs for the authenticated user
 */

import { Router, Request, Response } from 'express';
import { Pool } from 'pg';
import { requireAuth } from '../middleware/auth.middleware';
import { getSchedulerStatus, triggerManualSync } from '../services/sync/scheduler';

const router = Router();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });

router.use(requireAuth);

// ---------------------------------------------------------------------------
// GET /status — scheduler status + recent sync runs
// ---------------------------------------------------------------------------

router.get('/status', async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?.sub;
    if (!userId) { res.status(401).json({ error: 'Unauthorized' }); return; }

    const schedulerStatus = getSchedulerStatus();

    // Get latest sync run for this user
    const lastRun = await pool.query(
      `SELECT id, triggered_by, started_at, completed_at, duration_ms, status,
              connections_attempted, connections_succeeded, new_elements_total, edits_propagated
       FROM sync_runs WHERE user_id = $1 ORDER BY started_at DESC LIMIT 1`,
      [userId],
    );

    // Get connected models count
    const models = await pool.query(
      `SELECT COUNT(*) as total,
              COUNT(*) FILTER (WHERE api_key_encrypted IS NOT NULL AND api_key_encrypted != '') as with_keys
       FROM model_connections WHERE user_id = $1 AND status = 'connected'`,
      [userId],
    );

    res.status(200).json({
      scheduler: schedulerStatus,
      lastSync: lastRun.rows[0] || null,
      connectedModels: {
        total: parseInt(models.rows[0]?.total || '0'),
        withApiKeys: parseInt(models.rows[0]?.with_keys || '0'),
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// POST /trigger — trigger manual sync for the authenticated user
// ---------------------------------------------------------------------------

router.post('/trigger', async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?.sub;
    if (!userId) { res.status(401).json({ error: 'Unauthorized' }); return; }

    // Check if user has connected models
    const models = await pool.query(
      `SELECT COUNT(*) as count FROM model_connections
       WHERE user_id = $1 AND status = 'connected' AND api_key_encrypted IS NOT NULL AND api_key_encrypted != ''`,
      [userId],
    );

    if (parseInt(models.rows[0]?.count || '0') === 0) {
      res.status(400).json({
        error: 'No connected models with API keys. Connect a model with an API key first.',
      });
      return;
    }

    // Run sync (this can take 30-120s)
    const result = await triggerManualSync(userId);

    res.status(200).json({
      success: true,
      runId: result.runId,
      durationMs: result.durationMs,
      newElements: result.newElementsTotal,
      editsPropagated: result.editsPropagated,
      connections: result.connections,
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Sync failed: ' + err.message });
  }
});

// ---------------------------------------------------------------------------
// GET /history — list sync runs for the authenticated user
// ---------------------------------------------------------------------------

router.get('/history', async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?.sub;
    if (!userId) { res.status(401).json({ error: 'Unauthorized' }); return; }

    const limit = parseInt(req.query.limit as string, 10) || 20;

    const result = await pool.query(
      `SELECT id, triggered_by, started_at, completed_at, duration_ms, status,
              connections_attempted, connections_succeeded, new_elements_total,
              edits_propagated, error_message, result_detail
       FROM sync_runs WHERE user_id = $1
       ORDER BY started_at DESC LIMIT $2`,
      [userId, limit],
    );

    res.status(200).json({ runs: result.rows });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
