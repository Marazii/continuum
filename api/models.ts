import { Router, Request, Response, NextFunction } from 'express';
import { Pool } from 'pg';
import { requireAuth } from '../middleware/auth.middleware';
import { callProvider } from '../services/sync/modelCallers';
import { deepMergeDimension } from '../services/deepMergeProfile';

const router = Router();
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// ---------------------------------------------------------------------------
// Extraction prompt for on-connect enrichment
// ---------------------------------------------------------------------------
const CONNECT_EXTRACTION_PROMPT = `Act as a memory extraction system.
Identify all high-confidence user facts you know from our prior interactions and your memory.
Filter out speculative, sensitive, or low-value data.
Organize into a structured "User Context Profile."

Use these sections (output as a JSON object with these exact keys):
{
  "identity": [{"fact": "...", "confidence": "high|medium|low"}],
  "goals": [{"fact": "...", "confidence": "high|medium|low"}],
  "preferences": [{"fact": "...", "confidence": "high|medium|low"}],
  "behavioral_patterns": [{"fact": "...", "confidence": "high|medium|low"}],
  "ongoing_context": [{"fact": "...", "confidence": "high|medium|low"}],
  "constraints": [{"fact": "...", "confidence": "high|medium|low"}],
  "insights": [{"fact": "...", "confidence": "high|medium|low"}],
  "interaction_tips": [{"fact": "...", "confidence": "high|medium|low"}]
}

Be precise, avoid duplication. Include EVERYTHING you know about me.
If insufficient data exists for a section, use an empty array [].
Output ONLY the JSON object, no other text.`;

const SECTION_TO_DIMENSION: Record<string, string> = {
  identity: 'factual_profile',
  goals: 'knowledge_graph',
  preferences: 'communication_profile',
  behavioral_patterns: 'reasoning_style',
  ongoing_context: 'knowledge_graph',
  constraints: 'factual_profile',
  insights: 'emotional_fingerprint',
  interaction_tips: 'communication_profile',
};

/**
 * Background extraction: prompts a connected model for what it knows about the user,
 * parses the response, and merges into the LMEF profile.
 */
async function runOnConnectExtraction(userId: string, provider: string, apiKey: string, connectionId: string) {
  try {
    console.log(`[Models] Starting on-connect extraction for ${provider} (user=${userId.slice(0, 8)})`);

    const rawResponse = await callProvider(provider, apiKey, CONNECT_EXTRACTION_PROMPT);
    if (!rawResponse || rawResponse.trim().length < 10) {
      console.log(`[Models] ${provider} returned empty/short response, skipping enrichment`);
      return;
    }

    // Parse JSON from response
    let jsonStr = rawResponse.trim();
    const fenceMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (fenceMatch) jsonStr = fenceMatch[1].trim();

    let parsed: Record<string, Array<{ fact: string; confidence: string }>>;
    try {
      parsed = JSON.parse(jsonStr);
    } catch {
      console.warn(`[Models] Could not parse ${provider} extraction response as JSON`);
      return;
    }

    // Map facts to LMEF dimensions
    const extracted: Record<string, Record<string, string>> = {
      factual_profile: {},
      reasoning_style: {},
      communication_profile: {},
      knowledge_graph: {},
      emotional_fingerprint: {},
    };

    let totalFacts = 0;
    for (const [section, facts] of Object.entries(parsed)) {
      if (!Array.isArray(facts)) continue;
      const dimension = SECTION_TO_DIMENSION[section] || 'knowledge_graph';
      for (let i = 0; i < facts.length; i++) {
        const item = facts[i];
        if (!item || typeof item !== 'object') continue;
        const fact = item.fact || '';
        if (!fact || item.confidence === 'low') continue;
        extracted[dimension][`${section}_${i + 1}`] = fact;
        totalFacts++;
      }
    }

    if (totalFacts === 0) {
      console.log(`[Models] ${provider} extraction returned 0 usable facts`);
      return;
    }

    // Get or create the user's profile
    let profileResult = await pool.query(
      'SELECT id, factual_profile, reasoning_style, communication_profile, knowledge_graph, emotional_fingerprint, privacy_metadata FROM lmef_profiles WHERE user_id = $1 LIMIT 1',
      [userId]
    );

    if (profileResult.rowCount === 0) {
      await pool.query(
        'INSERT INTO lmef_profiles (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING',
        [userId]
      );
      profileResult = await pool.query(
        'SELECT id, factual_profile, reasoning_style, communication_profile, knowledge_graph, emotional_fingerprint, privacy_metadata FROM lmef_profiles WHERE user_id = $1 LIMIT 1',
        [userId]
      );
    }

    const profile = profileResult.rows[0];

    // Merge extracted data into existing profile (existing keys win)
    const dims = ['factual_profile', 'reasoning_style', 'communication_profile', 'knowledge_graph', 'emotional_fingerprint'] as const;
    const updates: string[] = [];
    const values: any[] = [];
    let paramIdx = 1;

    for (const dim of dims) {
      const existing = profile[dim] || {};
      const newData = extracted[dim] || {};
      if (Object.keys(newData).length === 0) continue;

      // Deep merge: arrays concatenated & deduped, higher confidence wins for scalars
      const merged = deepMergeDimension(existing, newData);
      updates.push(`${dim} = $${paramIdx}`);
      values.push(JSON.stringify(merged));
      paramIdx++;
    }

    // Update source_map
    const privacyMeta = profile.privacy_metadata || {};
    const sourceMap = privacyMeta.source_map || {};
    for (const [dim, data] of Object.entries(extracted)) {
      for (const key of Object.keys(data)) {
        sourceMap[`${dim}.${key}`] = provider;
      }
    }
    updates.push(`privacy_metadata = privacy_metadata || $${paramIdx}::jsonb`);
    values.push(JSON.stringify({ source_map: sourceMap }));
    paramIdx++;

    updates.push(`updated_at = NOW()`);

    if (updates.length > 0) {
      values.push(userId);
      await pool.query(
        `UPDATE lmef_profiles SET ${updates.join(', ')} WHERE user_id = $${paramIdx}`,
        values
      );
    }

    // Update elements_synced on the connection
    await pool.query(
      'UPDATE model_connections SET elements_synced = $1, last_sync_at = NOW(), updated_at = NOW() WHERE id = $2',
      [totalFacts, connectionId]
    );

    console.log(`[Models] ✓ On-connect extraction complete for ${provider}: ${totalFacts} facts merged`);
  } catch (err: any) {
    console.error(`[Models] On-connect extraction failed for ${provider}:`, err.message);
    // Update connection with error info so the UI can show it
    try {
      await pool.query(
        `UPDATE model_connections SET status = 'connected', updated_at = NOW() WHERE id = $1`,
        [connectionId]
      );
    } catch (_) { /* ignore */ }
  }
}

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

    // Respond immediately — don't block on extraction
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

    // Fire extraction in background (don't await — response is already sent)
    runOnConnectExtraction(userId, provider, api_key, row.id).catch((err) => {
      console.error(`[Models] Background extraction error:`, err.message);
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
