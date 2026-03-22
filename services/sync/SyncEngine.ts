/**
 * SyncEngine — orchestrates hourly sync across all connected models.
 *
 * For each user with API-key-connected models:
 *   1. Call each model's API with an extraction prompt
 *   2. Parse response, merge new elements into LMEF profile
 *   3. Check for manual ContextGuard edits since last sync
 *   4. Send cross-sync update to all OTHER connected models
 */

import { Pool } from 'pg';
import { v4 as uuidv4 } from 'uuid';
import { callProvider, sendToProvider } from './modelCallers';
import { HOURLY_EXTRACTION_PROMPTS, buildCrossSyncSystemPrompt } from './prompts';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ConnectionRow {
  id: string;
  provider: string;
  api_key_encrypted: string;
  last_sync_at: string | null;
}

interface ConnectionSyncResult {
  connectionId: string;
  provider: string;
  status: 'success' | 'failed' | 'skipped';
  newElements: number;
  error?: string;
}

export interface SyncRunResult {
  userId: string;
  runId: string;
  startedAt: Date;
  completedAt: Date;
  durationMs: number;
  connections: ConnectionSyncResult[];
  newElementsTotal: number;
  editsPropagated: number;
}

// ---------------------------------------------------------------------------
// Parse extraction response (same logic as bridge.ts)
// ---------------------------------------------------------------------------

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

function parseExtractionResponse(rawResponse: string): Record<string, Record<string, string>> {
  const profile: Record<string, Record<string, string>> = {
    factual_profile: {},
    reasoning_style: {},
    communication_profile: {},
    knowledge_graph: {},
    emotional_fingerprint: {},
  };

  let jsonStr = rawResponse.trim();
  const fenceMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenceMatch) jsonStr = fenceMatch[1].trim();

  let parsed: Record<string, Array<{ fact: string; confidence: string }>>;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    return profile; // Can't parse — return empty
  }

  for (const [section, facts] of Object.entries(parsed)) {
    if (!Array.isArray(facts)) continue;
    const dimension = SECTION_TO_DIMENSION[section] || 'knowledge_graph';
    const dimData = profile[dimension];

    for (let i = 0; i < facts.length; i++) {
      const item = facts[i];
      if (!item || typeof item !== 'object') continue;
      const fact = item.fact || '';
      if (!fact || item.confidence === 'low') continue;
      dimData[`sync_${section}_${i + 1}`] = fact;
    }
  }

  return profile;
}

// ---------------------------------------------------------------------------
// Dedup: skip extracted values that already exist in the profile
// ---------------------------------------------------------------------------

function deduplicateExtracted(
  extracted: Record<string, Record<string, string>>,
  existing: Record<string, any>,
): Record<string, Record<string, string>> {
  const result: Record<string, Record<string, string>> = {};

  for (const dim of Object.keys(extracted)) {
    result[dim] = {};
    const existingDim = existing[dim] || {};
    const existingValues = new Set(
      Object.values(existingDim)
        .filter((v): v is string => typeof v === 'string')
        .map((v) => v.toLowerCase().trim()),
    );

    for (const [key, value] of Object.entries(extracted[dim])) {
      if (!existingValues.has(value.toLowerCase().trim())) {
        result[dim][key] = value;
      }
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// SyncEngine class
// ---------------------------------------------------------------------------

export class SyncEngine {
  constructor(private pool: Pool) {}

  /**
   * Run sync for ALL users with connected models.
   */
  async runAllUsers(): Promise<void> {
    console.log('[Sync] Starting sync for all users...');
    const users = await this.getConnectedUsers();
    console.log(`[Sync] Found ${users.length} users with connected models`);

    for (const userId of users) {
      try {
        const result = await this.runForUser(userId, 'scheduler');
        console.log(
          `[Sync] User ${userId}: ${result.newElementsTotal} new elements, ` +
          `${result.editsPropagated} edits propagated, ${result.durationMs}ms`,
        );
      } catch (err: any) {
        console.error(`[Sync] User ${userId} failed:`, err.message);
      }

      // Rate limit: 2s between users
      await new Promise((r) => setTimeout(r, 2000));
    }

    console.log('[Sync] Sync complete for all users');
  }

  /**
   * Run sync for a single user.
   */
  async runForUser(userId: string, triggeredBy: string = 'manual'): Promise<SyncRunResult> {
    const startedAt = new Date();
    const runId = uuidv4();

    // Create sync_runs row
    await this.pool.query(
      `INSERT INTO sync_runs (id, user_id, triggered_by, started_at, status)
       VALUES ($1, $2, $3, $4, 'running')`,
      [runId, userId, triggeredBy, startedAt],
    );

    const connectionResults: ConnectionSyncResult[] = [];
    let newElementsTotal = 0;
    let editsPropagated = 0;

    try {
      // Fetch connections
      const connResult = await this.pool.query(
        `SELECT id, provider, api_key_encrypted, last_sync_at
         FROM model_connections
         WHERE user_id = $1 AND status = 'connected' AND api_key_encrypted IS NOT NULL AND api_key_encrypted != ''`,
        [userId],
      );
      const connections: ConnectionRow[] = connResult.rows;

      if (connections.length === 0) {
        throw new Error('No connected models with API keys');
      }

      // Fetch existing profile
      const profileResult = await this.pool.query(
        `SELECT factual_profile, reasoning_style, communication_profile, knowledge_graph, emotional_fingerprint
         FROM lmef_profiles WHERE user_id = $1 AND is_primary = TRUE LIMIT 1`,
        [userId],
      );
      const existingProfile = profileResult.rows[0] || {};

      // --- Step 1: Extract from each model ---
      const allNewElements: Array<{ dimension: string; key: string; value: string; source: string }> = [];

      for (const conn of connections) {
        try {
          const prompt = HOURLY_EXTRACTION_PROMPTS[conn.provider] || HOURLY_EXTRACTION_PROMPTS.chatgpt;
          console.log(`[Sync] Extracting from ${conn.provider} for user ${userId}...`);

          const rawResponse = await callProvider(conn.provider, conn.api_key_encrypted, prompt);
          const extracted = parseExtractionResponse(rawResponse);
          const deduped = deduplicateExtracted(extracted, existingProfile);

          // Count new elements
          let newCount = 0;
          for (const dim of Object.keys(deduped)) {
            for (const [key, value] of Object.entries(deduped[dim])) {
              newCount++;
              allNewElements.push({ dimension: dim, key, value, source: conn.provider });
            }
          }

          // Merge into profile (existing keys win — new data fills gaps)
          if (newCount > 0) {
            const dims = ['factual_profile', 'reasoning_style', 'communication_profile', 'knowledge_graph', 'emotional_fingerprint'];
            for (const dim of dims) {
              if (Object.keys(deduped[dim] || {}).length > 0) {
                // $extracted || existing means existing keys win
                await this.pool.query(
                  `UPDATE lmef_profiles
                   SET ${dim} = $1::jsonb || COALESCE(${dim}, '{}'::jsonb),
                       updated_at = NOW()
                   WHERE user_id = $2 AND is_primary = TRUE`,
                  [JSON.stringify(deduped[dim]), userId],
                );
              }
            }

            // Update source_map
            const sourceMap: Record<string, string> = {};
            for (const el of allNewElements.filter((e) => e.source === conn.provider)) {
              sourceMap[`${el.dimension}.${el.key}`] = conn.provider;
            }
            try {
              await this.pool.query(
                `UPDATE lmef_profiles
                 SET privacy_metadata = COALESCE(privacy_metadata, '{}'::jsonb) ||
                     jsonb_build_object('source_map', COALESCE(privacy_metadata->'source_map', '{}'::jsonb) || $1::jsonb)
                 WHERE user_id = $2 AND is_primary = TRUE`,
                [JSON.stringify(sourceMap), userId],
              );
            } catch {}
          }

          // Update model connection stats
          await this.pool.query(
            `UPDATE model_connections SET last_sync_at = NOW(), elements_synced = elements_synced + $1, updated_at = NOW()
             WHERE id = $2`,
            [newCount, conn.id],
          );

          connectionResults.push({
            connectionId: conn.id,
            provider: conn.provider,
            status: 'success',
            newElements: newCount,
          });
          newElementsTotal += newCount;
        } catch (err: any) {
          console.error(`[Sync] Failed to extract from ${conn.provider}:`, err.message);
          connectionResults.push({
            connectionId: conn.id,
            provider: conn.provider,
            status: 'failed',
            newElements: 0,
            error: err.message,
          });
        }

        // Rate limit between connections
        await new Promise((r) => setTimeout(r, 2000));
      }

      // --- Step 2: Check for ContextGuard edits since last sync ---
      const minLastSync = connections
        .map((c) => c.last_sync_at)
        .filter(Boolean)
        .sort()[0] || new Date(Date.now() - 3600000).toISOString();

      const editsResult = await this.pool.query(
        `SELECT dimension, key, operation, new_value FROM context_edit_log
         WHERE user_id = $1 AND edited_at > $2
         ORDER BY edited_at ASC`,
        [userId, minLastSync],
      );
      const recentEdits = editsResult.rows;

      // --- Step 3: Cross-sync — send new data + edits to all other models ---
      if (allNewElements.length > 0 || recentEdits.length > 0) {
        const crossSyncPrompt = buildCrossSyncSystemPrompt(allNewElements, recentEdits);
        const crossSyncUserMsg =
          'Context update received. Acknowledge silently and continue as normal.';

        for (const conn of connections) {
          // Send to each model (they receive data from ALL other models + edits)
          try {
            await sendToProvider(conn.provider, conn.api_key_encrypted, crossSyncPrompt, crossSyncUserMsg);
            editsPropagated += recentEdits.length;
            console.log(`[Sync] Cross-synced to ${conn.provider}`);
          } catch (err: any) {
            console.warn(`[Sync] Cross-sync to ${conn.provider} failed:`, err.message);
          }

          await new Promise((r) => setTimeout(r, 2000));
        }
      }

      // --- Persist result ---
      const completedAt = new Date();
      const durationMs = completedAt.getTime() - startedAt.getTime();

      await this.pool.query(
        `UPDATE sync_runs SET
           status = 'completed', completed_at = $1, duration_ms = $2,
           connections_attempted = $3, connections_succeeded = $4,
           new_elements_total = $5, edits_propagated = $6,
           result_detail = $7
         WHERE id = $8`,
        [
          completedAt, durationMs,
          connections.length,
          connectionResults.filter((c) => c.status === 'success').length,
          newElementsTotal, editsPropagated,
          JSON.stringify(connectionResults),
          runId,
        ],
      );

      return {
        userId,
        runId,
        startedAt,
        completedAt,
        durationMs,
        connections: connectionResults,
        newElementsTotal,
        editsPropagated,
      };
    } catch (err: any) {
      const completedAt = new Date();
      await this.pool.query(
        `UPDATE sync_runs SET status = 'failed', completed_at = $1, duration_ms = $2, error_message = $3
         WHERE id = $4`,
        [completedAt, completedAt.getTime() - startedAt.getTime(), err.message, runId],
      );
      throw err;
    }
  }

  private async getConnectedUsers(): Promise<string[]> {
    const result = await this.pool.query(
      `SELECT DISTINCT user_id FROM model_connections
       WHERE status = 'connected' AND api_key_encrypted IS NOT NULL AND api_key_encrypted != ''`,
    );
    return result.rows.map((r) => r.user_id);
  }
}
