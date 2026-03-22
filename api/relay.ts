/**
 * Standalone Relay/BridgeAI API — bypasses NestJS dependencies.
 *
 * POST /api/relay/handoff  — Generate a portable context prompt for the target model
 * GET  /api/relay          — List relay sessions for the authenticated user
 * GET  /api/relay/:id      — Get a single relay session (includes context_prompt)
 */

import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';
import { Pool } from 'pg';
import { requireAuth } from '../middleware/auth.middleware';

const router = Router();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  idleTimeoutMillis: 30000,
});

router.use(requireAuth);

// ---------------------------------------------------------------------------
// Helper: Build a human-readable context prompt from LMEF profile
// ---------------------------------------------------------------------------

const MODEL_NAMES: Record<string, string> = {
  chatgpt: 'ChatGPT',
  claude: 'Claude',
  gemini: 'Gemini',
  perplexity: 'Perplexity',
};

function buildContextPrompt(
  profile: Record<string, any>,
  sourceModel: string,
  targetModel: string,
): { prompt: string; elementCount: number } {
  const sections: string[] = [];
  let elementCount = 0;

  const targetName = MODEL_NAMES[targetModel] || targetModel;
  const sourceName = MODEL_NAMES[sourceModel] || sourceModel;

  sections.push(
    `I'm migrating my context from ${sourceName} to ${targetName} using Continuum (an AI identity portability platform). Below is a structured summary of what ${sourceName} knows about me. Please internalize this context so we can pick up where I left off.\n`,
  );

  // --- Factual Profile ---
  const factual = profile.factual_profile || {};
  const factualEntries = Object.entries(factual).filter(([, v]) => v != null && v !== '');
  if (factualEntries.length > 0) {
    sections.push('## About Me');
    for (const [key, value] of factualEntries) {
      const label = key.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());
      sections.push(`- **${label}**: ${value}`);
      elementCount++;
    }
    sections.push('');
  }

  // --- Reasoning Style ---
  const reasoning = profile.reasoning_style || {};
  const reasoningEntries = Object.entries(reasoning).filter(([, v]) => v != null && v !== '');
  if (reasoningEntries.length > 0) {
    sections.push('## How I Think & Work');
    for (const [key, value] of reasoningEntries) {
      const label = key.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());
      sections.push(`- **${label}**: ${value}`);
      elementCount++;
    }
    sections.push('');
  }

  // --- Communication Preferences ---
  const comm = profile.communication_profile || {};
  const commEntries = Object.entries(comm).filter(([, v]) => v != null && v !== '');
  if (commEntries.length > 0) {
    sections.push('## How I Prefer to Communicate');
    for (const [key, value] of commEntries) {
      const label = key.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());
      sections.push(`- **${label}**: ${value}`);
      elementCount++;
    }
    sections.push('');
  }

  // --- Knowledge & Interests ---
  const knowledge = profile.knowledge_graph || {};
  const knowledgeEntries = Object.entries(knowledge).filter(([, v]) => v != null && v !== '');
  if (knowledgeEntries.length > 0) {
    sections.push('## My Interests & Expertise');
    for (const [key, value] of knowledgeEntries) {
      const label = key.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());
      sections.push(`- **${label}**: ${value}`);
      elementCount++;
    }
    sections.push('');
  }

  // --- Emotional Fingerprint ---
  const emotional = profile.emotional_fingerprint || {};
  const emotionalEntries = Object.entries(emotional).filter(([, v]) => v != null && v !== '');
  if (emotionalEntries.length > 0) {
    sections.push('## My Emotional Patterns');
    for (const [key, value] of emotionalEntries) {
      const label = key.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());
      sections.push(`- **${label}**: ${value}`);
      elementCount++;
    }
    sections.push('');
  }

  sections.push(
    '---\nPlease use this context to personalize our conversation. You don\'t need to summarize it back to me — just keep it in mind as we talk.',
  );

  return { prompt: sections.join('\n'), elementCount };
}

// ---------------------------------------------------------------------------
// POST /handoff — generate a portable context prompt
// ---------------------------------------------------------------------------

router.post('/handoff', async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?.sub;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const { sourceModel, targetModel, personaId } = req.body;

    if (!sourceModel) {
      res.status(400).json({ error: 'sourceModel is required' });
      return;
    }
    if (!targetModel) {
      res.status(400).json({ error: 'targetModel is required' });
      return;
    }

    // Fetch the user's LMEF profile
    const profileResult = await pool.query(
      `SELECT * FROM lmef_profiles WHERE user_id = $1 AND is_primary = TRUE LIMIT 1`,
      [userId],
    );

    if (profileResult.rows.length === 0) {
      res.status(400).json({ error: 'No LMEF profile found. Import data from a model first.' });
      return;
    }

    const profile = profileResult.rows[0];

    // Build the context prompt
    const { prompt, elementCount } = buildContextPrompt(profile, sourceModel, targetModel);

    // Build context snapshot for storage
    const contextSnapshot = {
      factual_profile: profile.factual_profile || {},
      reasoning_style: profile.reasoning_style || {},
      communication_profile: profile.communication_profile || {},
      knowledge_graph: profile.knowledge_graph || {},
      emotional_fingerprint: profile.emotional_fingerprint || {},
      generated_prompt: prompt,
    };

    const snapshotJson = JSON.stringify(contextSnapshot);
    const snapshotHash = crypto.createHash('sha256').update(snapshotJson).digest('hex').slice(0, 16);

    const sessionId = uuidv4();
    const startedAt = new Date();
    const completedAt = new Date();
    const durationMs = completedAt.getTime() - startedAt.getTime();

    // Save relay session
    await pool.query(
      `INSERT INTO relay_sessions (id, user_id, persona_id, source_model, target_model, status, snapshot_hash, context_snapshot, started_at, completed_at, duration_ms)
       VALUES ($1, $2, $3, $4, $5, 'generated', $6, $7, $8, $9, $10)`,
      [sessionId, userId, personaId || null, sourceModel, targetModel, snapshotHash, snapshotJson, startedAt, completedAt, durationMs],
    );

    console.log(`[Relay] Context prompt generated ${sessionId}: ${sourceModel} → ${targetModel}, ${elementCount} elements`);

    res.status(200).json({
      id: sessionId,
      source_model: sourceModel,
      target_model: targetModel,
      status: 'generated',
      context_prompt: prompt,
      elements_count: elementCount,
      snapshot_hash: snapshotHash,
      started_at: startedAt.toISOString(),
    });
  } catch (err: any) {
    console.error('[Relay] POST /handoff error:', err.message);
    res.status(500).json({ error: 'Failed to generate context prompt: ' + err.message });
  }
});

// ---------------------------------------------------------------------------
// GET / — list relay sessions
// ---------------------------------------------------------------------------

router.get('/', async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?.sub;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const limit = parseInt(req.query.limit as string, 10) || 20;

    const result = await pool.query(
      `SELECT id, user_id, source_model, target_model, status, snapshot_hash, error_message, duration_ms, started_at, completed_at
       FROM relay_sessions
       WHERE user_id = $1
       ORDER BY started_at DESC
       LIMIT $2`,
      [userId, limit],
    );

    res.status(200).json({ sessions: result.rows });
  } catch (err: any) {
    console.error('[Relay] GET / error:', err.message);
    res.status(500).json({ error: 'Failed to list sessions' });
  }
});

// ---------------------------------------------------------------------------
// GET /:id — get single relay session
// ---------------------------------------------------------------------------

router.get('/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?.sub;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const { id } = req.params;

    const result = await pool.query(
      `SELECT id, user_id, source_model, target_model, status, snapshot_hash, context_snapshot, error_message, duration_ms, started_at, completed_at
       FROM relay_sessions
       WHERE id = $1 AND user_id = $2`,
      [id, userId],
    );

    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Relay session not found' });
      return;
    }

    res.status(200).json(result.rows[0]);
  } catch (err: any) {
    console.error('[Relay] GET /:id error:', err.message);
    res.status(500).json({ error: 'Failed to get session' });
  }
});

export default router;
