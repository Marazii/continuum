/**
 * Standalone context element edit/delete/redact API.
 * Bypasses NestJS contextMutationService — works directly with lmef_profiles JSONB.
 *
 * PUT    /api/context/:elementId        — edit element value
 * DELETE /api/context/:elementId        — delete element
 * POST   /api/context/:elementId/redact — redact element (replace value with [REDACTED])
 *
 * Element IDs have the format: "{profileId}:{dimension_column}.{key}"
 * e.g. "36d264b8-22f9-4a83-ac97-198dda14e262:factual_profile.preferred_name"
 */

import { Router, Request, Response } from 'express';
import { Pool } from 'pg';
import { requireAuth } from '../../middleware/auth.middleware';

const router = Router();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });

// Valid LMEF dimension columns
const VALID_DIMENSIONS = [
  'factual_profile',
  'reasoning_style',
  'communication_profile',
  'knowledge_graph',
  'emotional_fingerprint',
];

/**
 * Parse an element ID like "profileId:dimension.key" into its parts.
 */
function parseElementId(elementId: string): { profileId: string; dimension: string; key: string } | null {
  const colonIdx = elementId.indexOf(':');
  if (colonIdx === -1) return null;

  const profileId = elementId.substring(0, colonIdx);
  const rest = elementId.substring(colonIdx + 1);
  const dotIdx = rest.indexOf('.');
  if (dotIdx === -1) return null;

  const dimension = rest.substring(0, dotIdx);
  const key = rest.substring(dotIdx + 1);

  if (!VALID_DIMENSIONS.includes(dimension) || !key) return null;

  return { profileId, dimension, key };
}

// ---------------------------------------------------------------------------
// PUT /:elementId — edit value
// ---------------------------------------------------------------------------

router.put('/:elementId', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?.sub ?? (req as any).user?.id;
    if (!userId) { res.status(401).json({ error: 'Unauthorized' }); return; }

    const parsed = parseElementId(req.params.elementId);
    if (!parsed) {
      res.status(400).json({ error: 'Invalid element ID format. Expected "profileId:dimension.key".' });
      return;
    }

    const { value } = req.body;
    if (value === undefined || value === null) {
      res.status(400).json({ error: '"value" field is required.' });
      return;
    }

    const { profileId, dimension, key } = parsed;

    // Verify the profile belongs to this user
    const check = await pool.query(
      `SELECT id FROM lmef_profiles WHERE id = $1 AND user_id = $2`,
      [profileId, userId],
    );
    if (check.rowCount === 0) {
      res.status(404).json({ error: 'Profile not found or does not belong to you.' });
      return;
    }

    // Update the specific key within the JSONB dimension column
    // Use jsonb_set to update a single key: dimension->'key' = new_value
    const result = await pool.query(
      `UPDATE lmef_profiles
       SET ${dimension} = jsonb_set(COALESCE(${dimension}, '{}'::jsonb), $1, $2::jsonb),
           updated_at = NOW()
       WHERE id = $3 AND user_id = $4
       RETURNING id`,
      [
        `{${key}}`,
        JSON.stringify(value),
        profileId,
        userId,
      ],
    );

    if (result.rowCount === 0) {
      res.status(404).json({ error: 'Element not found.' });
      return;
    }

    // Log to context_edit_log for sync system
    try {
      await pool.query(
        `INSERT INTO context_edit_log (user_id, dimension, key, operation, new_value)
         VALUES ($1, $2, $3, 'edit', $4)`,
        [userId, dimension, key, typeof value === 'string' ? value : JSON.stringify(value)],
      );
    } catch (logErr: any) {
      console.warn('[Context/Edit] Failed to write audit log:', logErr.message);
    }

    console.log(`[Context/Edit] Updated ${dimension}.${key} for user ${userId}`);
    res.status(200).json({ success: true, elementId: req.params.elementId, value });
  } catch (err: any) {
    console.error('[Context/Edit] PUT error:', err.message);
    res.status(500).json({ error: 'Failed to update element: ' + err.message });
  }
});

// ---------------------------------------------------------------------------
// DELETE /:elementId — remove element
// ---------------------------------------------------------------------------

router.delete('/:elementId', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?.sub ?? (req as any).user?.id;
    if (!userId) { res.status(401).json({ error: 'Unauthorized' }); return; }

    const parsed = parseElementId(req.params.elementId);
    if (!parsed) {
      res.status(400).json({ error: 'Invalid element ID format.' });
      return;
    }

    const { profileId, dimension, key } = parsed;

    // Verify ownership
    const check = await pool.query(
      `SELECT id FROM lmef_profiles WHERE id = $1 AND user_id = $2`,
      [profileId, userId],
    );
    if (check.rowCount === 0) {
      res.status(404).json({ error: 'Profile not found or does not belong to you.' });
      return;
    }

    // Remove the key from the JSONB dimension column
    const result = await pool.query(
      `UPDATE lmef_profiles
       SET ${dimension} = COALESCE(${dimension}, '{}'::jsonb) - $1,
           updated_at = NOW()
       WHERE id = $2 AND user_id = $3
       RETURNING id`,
      [key, profileId, userId],
    );

    if (result.rowCount === 0) {
      res.status(404).json({ error: 'Element not found.' });
      return;
    }

    // Log to context_edit_log for sync system
    try {
      await pool.query(
        `INSERT INTO context_edit_log (user_id, dimension, key, operation)
         VALUES ($1, $2, $3, 'delete')`,
        [userId, dimension, key],
      );
    } catch (logErr: any) {
      console.warn('[Context/Edit] Failed to write audit log:', logErr.message);
    }

    console.log(`[Context/Edit] Deleted ${dimension}.${key} for user ${userId}`);
    res.status(200).json({ success: true, elementId: req.params.elementId, deleted: true });
  } catch (err: any) {
    console.error('[Context/Edit] DELETE error:', err.message);
    res.status(500).json({ error: 'Failed to delete element: ' + err.message });
  }
});

// ---------------------------------------------------------------------------
// POST /:elementId/redact — replace value with [REDACTED]
// ---------------------------------------------------------------------------

router.post('/:elementId/redact', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?.sub ?? (req as any).user?.id;
    if (!userId) { res.status(401).json({ error: 'Unauthorized' }); return; }

    const parsed = parseElementId(req.params.elementId);
    if (!parsed) {
      res.status(400).json({ error: 'Invalid element ID format.' });
      return;
    }

    const { profileId, dimension, key } = parsed;

    // Verify ownership
    const check = await pool.query(
      `SELECT id FROM lmef_profiles WHERE id = $1 AND user_id = $2`,
      [profileId, userId],
    );
    if (check.rowCount === 0) {
      res.status(404).json({ error: 'Profile not found or does not belong to you.' });
      return;
    }

    // Set value to "[REDACTED]"
    const result = await pool.query(
      `UPDATE lmef_profiles
       SET ${dimension} = jsonb_set(COALESCE(${dimension}, '{}'::jsonb), $1, '"[REDACTED]"'::jsonb),
           updated_at = NOW()
       WHERE id = $2 AND user_id = $3
       RETURNING id`,
      [`{${key}}`, profileId, userId],
    );

    if (result.rowCount === 0) {
      res.status(404).json({ error: 'Element not found.' });
      return;
    }

    // Log to context_edit_log for sync system
    try {
      await pool.query(
        `INSERT INTO context_edit_log (user_id, dimension, key, operation, new_value)
         VALUES ($1, $2, $3, 'redact', '[REDACTED]')`,
        [userId, dimension, key],
      );
    } catch (logErr: any) {
      console.warn('[Context/Edit] Failed to write audit log:', logErr.message);
    }

    console.log(`[Context/Edit] Redacted ${dimension}.${key} for user ${userId}`);
    res.status(200).json({ success: true, elementId: req.params.elementId, redacted: true });
  } catch (err: any) {
    console.error('[Context/Edit] REDACT error:', err.message);
    res.status(500).json({ error: 'Failed to redact element: ' + err.message });
  }
});

export default router;
