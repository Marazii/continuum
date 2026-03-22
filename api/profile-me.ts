/**
 * GET /api/profile/me
 * Returns the authenticated user's primary LMEF profile with all dimensions,
 * plus a flattened elements array for the frontend.
 */

import { Router, Request, Response, NextFunction } from 'express';
import { Pool } from 'pg';
import { requireAuth } from '../middleware/auth.middleware';

const router = Router();
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Map DB column names to frontend dimension keys
const DIMENSION_MAP: Record<string, string> = {
  factual_profile: 'factual',
  reasoning_style: 'reasoning',
  communication_profile: 'communication',
  knowledge_graph: 'knowledge',
  emotional_fingerprint: 'emotional',
};

interface ProfileElement {
  id: string;
  dimension: string;
  key: string;
  value: string;
  category: string;
  source: string;
}

function flattenDimension(
  profileId: string,
  dbColumn: string,
  data: Record<string, unknown> | null,
  sourceMap: Record<string, string>,
): ProfileElement[] {
  if (!data || typeof data !== 'object') return [];

  const dimension = DIMENSION_MAP[dbColumn] || dbColumn;
  const elements: ProfileElement[] = [];

  for (const [key, value] of Object.entries(data)) {
    if (value === null || value === undefined) continue;

    const displayValue =
      typeof value === 'object' ? JSON.stringify(value) : String(value);

    // Look up source from source_map (stored as "dimension_column.key" → "provider")
    const sourceKey = `${dbColumn}.${key}`;
    const provider = sourceMap[sourceKey] || 'unknown';
    const sourceLabel =
      provider === 'chatgpt' ? 'ChatGPT' :
      provider === 'claude' ? 'Claude' :
      provider === 'gemini' ? 'Gemini' :
      provider === 'perplexity' ? 'Perplexity' :
      provider;

    elements.push({
      id: `${profileId}:${dbColumn}.${key}`,
      dimension,
      key: key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      value: displayValue,
      category: dimension,
      source: sourceLabel,
    });
  }

  return elements;
}

router.get('/me', requireAuth, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = (req as any).user?.sub ?? (req as any).user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }

    const result = await pool.query(
      `SELECT id, user_id, schema_version, version,
              factual_profile, reasoning_style, communication_profile,
              knowledge_graph, emotional_fingerprint, privacy_metadata,
              created_at, updated_at
       FROM lmef_profiles
       WHERE user_id = $1
       ORDER BY updated_at DESC
       LIMIT 1`,
      [userId],
    );

    if (result.rowCount === 0) {
      res.status(200).json({
        profile: null,
        elements: [],
        counts: { factual: 0, reasoning: 0, communication: 0, knowledge: 0, emotional: 0 },
        totalElements: 0,
      });
      return;
    }

    const row = result.rows[0];

    // Extract source map from privacy_metadata
    const sourceMap: Record<string, string> =
      (row.privacy_metadata && typeof row.privacy_metadata === 'object' && row.privacy_metadata.source_map) || {};

    // Flatten each dimension into elements
    const allElements: ProfileElement[] = [];
    const counts: Record<string, number> = {
      factual: 0,
      reasoning: 0,
      communication: 0,
      knowledge: 0,
      emotional: 0,
    };

    const dimensionColumns = [
      'factual_profile',
      'reasoning_style',
      'communication_profile',
      'knowledge_graph',
      'emotional_fingerprint',
    ];

    for (const col of dimensionColumns) {
      const elements = flattenDimension(row.id, col, row[col], sourceMap);
      allElements.push(...elements);
      const dimKey = DIMENSION_MAP[col];
      counts[dimKey] = elements.length;
    }

    res.status(200).json({
      profile: {
        id: row.id,
        user_id: row.user_id,
        schema_version: row.schema_version,
        version: row.version,
        factual_profile: row.factual_profile,
        reasoning_style: row.reasoning_style,
        communication_profile: row.communication_profile,
        knowledge_graph: row.knowledge_graph,
        emotional_fingerprint: row.emotional_fingerprint,
        created_at: row.created_at,
        updated_at: row.updated_at,
      },
      elements: allElements,
      counts,
      totalElements: allElements.length,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
