/**
 * POST /api/bridge/migrate — Fully automated BridgeAI migration
 *
 * Flow:
 *   1. Fetch user's API keys for source & target models
 *   2. Call source model API with memory extraction prompt
 *   3. Parse structured response into LMEF-compatible signals
 *   4. Merge with existing LMEF profile (deduplicate)
 *   5. Call target model API with merged context as system prompt
 *   6. Return target model's acknowledgment + updated profile
 */

import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';
import { Pool } from 'pg';
import { requireAuth } from '../middleware/auth.middleware';
import { deepMergeDimension } from '../services/deepMergeProfile';

const router = Router();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });

router.use(requireAuth);

// ---------------------------------------------------------------------------
// Model-optimized extraction prompts
// ---------------------------------------------------------------------------

const EXTRACTION_PROMPTS: Record<string, string> = {
  chatgpt: `Act as a memory extraction system.
Step 1: Identify all high-confidence user facts you know from our prior interactions and your memory.
Step 2: Filter out speculative, sensitive, or low-value data.
Step 3: Organize into a structured "User Context Profile."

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
Output ONLY the JSON object, no other text.`,

  claude: `Please extract everything you know about me from our conversation history and your project memory.

Output as a JSON object with these exact keys:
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

Include all facts with high confidence. Be precise, no duplication.
If insufficient data for a section, use an empty array [].
Output ONLY the JSON object.`,

  gemini: `Extract all facts you know about me from our interactions.

Output as a JSON object:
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

Output ONLY the JSON.`,
};

// ---------------------------------------------------------------------------
// API callers for each provider
// ---------------------------------------------------------------------------

async function callOpenAI(apiKey: string, prompt: string): Promise<string> {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.3,
      max_tokens: 4000,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`OpenAI API error (${res.status}): ${body.slice(0, 200)}`);
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? '';
}

async function callAnthropic(apiKey: string, systemPrompt: string, userMessage: string): Promise<string> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 2000,
      system: systemPrompt,
      messages: [{ role: 'user', content: userMessage }],
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Anthropic API error (${res.status}): ${body.slice(0, 200)}`);
  }

  const data = await res.json();
  return data.content?.[0]?.text ?? '';
}

async function callGemini(apiKey: string, prompt: string): Promise<string> {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 4000 },
      }),
    },
  );

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Gemini API error (${res.status}): ${body.slice(0, 200)}`);
  }

  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
}

async function callSourceModel(provider: string, apiKey: string, prompt: string): Promise<string> {
  switch (provider) {
    case 'chatgpt':
      return callOpenAI(apiKey, prompt);
    case 'claude':
      return callAnthropic(apiKey, '', prompt);
    case 'gemini':
      return callGemini(apiKey, prompt);
    default:
      throw new Error(`Unsupported source model: ${provider}`);
  }
}

async function sendToTarget(
  provider: string,
  apiKey: string,
  contextPrompt: string,
): Promise<string> {
  const userMessage =
    'I just migrated my context to you using Continuum. ' +
    'What do you know about me based on the context you received? ' +
    'List every fact, preference, and detail you have about this user. Be thorough and specific.';

  switch (provider) {
    case 'claude':
      return callAnthropic(apiKey, contextPrompt, userMessage);
    case 'chatgpt':
      return callOpenAI(apiKey, contextPrompt + '\n\n---\n\n' + userMessage);
    case 'gemini':
      return callGemini(apiKey, contextPrompt + '\n\n---\n\n' + userMessage);
    default:
      throw new Error(`Unsupported target model: ${provider}`);
  }
}

// ---------------------------------------------------------------------------
// Parse the extraction response into LMEF-compatible data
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

  // Try to extract JSON from the response (might have markdown code fences)
  let jsonStr = rawResponse.trim();
  const fenceMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenceMatch) {
    jsonStr = fenceMatch[1].trim();
  }

  let parsed: Record<string, Array<{ fact: string; confidence: string }>>;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    console.warn('[Bridge] Could not parse extraction response as JSON, using raw text');
    profile.factual_profile['api_extracted_context'] = rawResponse.slice(0, 5000);
    return profile;
  }

  // Map each section's facts into the appropriate LMEF dimension
  for (const [section, facts] of Object.entries(parsed)) {
    if (!Array.isArray(facts)) continue;

    const dimension = SECTION_TO_DIMENSION[section] || 'knowledge_graph';
    const dimData = profile[dimension];

    for (let i = 0; i < facts.length; i++) {
      const item = facts[i];
      if (!item || typeof item !== 'object') continue;

      const fact = item.fact || (typeof item === 'string' ? item : '');
      if (!fact) continue;

      // Only include high and medium confidence facts
      if (item.confidence === 'low') continue;

      // Generate a clean key from the section + index
      const key = `${section}_${i + 1}`;
      dimData[key] = fact;
    }
  }

  return profile;
}

// ---------------------------------------------------------------------------
// Build context prompt from merged profile
// ---------------------------------------------------------------------------

function buildContextPrompt(profile: Record<string, any>): string {
  const sections: string[] = [];

  sections.push(
    'The following is a structured profile of the user you are about to talk to. ' +
    'This was extracted from their interactions with another AI and merged with their identity data. ' +
    'Use this to personalize your responses.\n',
  );

  const labels: Record<string, string> = {
    factual_profile: 'About the User',
    reasoning_style: 'How They Think & Work',
    communication_profile: 'Communication Preferences',
    knowledge_graph: 'Interests, Goals & Expertise',
    emotional_fingerprint: 'Emotional & Behavioral Patterns',
  };

  for (const [dim, label] of Object.entries(labels)) {
    const data = profile[dim];
    if (!data || typeof data !== 'object') continue;
    const entries = Object.entries(data).filter(([, v]) => v != null && v !== '');
    if (entries.length === 0) continue;

    sections.push(`## ${label}`);
    for (const [key, value] of entries) {
      const displayKey = key.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());
      sections.push(`- **${displayKey}**: ${value}`);
    }
    sections.push('');
  }

  return sections.join('\n');
}

// ---------------------------------------------------------------------------
// POST /api/bridge/migrate — full automated migration
// ---------------------------------------------------------------------------

router.post('/migrate', async (req: Request, res: Response): Promise<void> => {
  const startTime = Date.now();

  try {
    const userId = (req as any).user?.sub;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const { sourceModel, targetModel } = req.body;

    if (!sourceModel || !targetModel) {
      res.status(400).json({ error: 'sourceModel and targetModel are required' });
      return;
    }

    if (sourceModel === targetModel) {
      res.status(400).json({ error: 'Source and target models must be different' });
      return;
    }

    // Step 0: Fetch API keys for both models
    console.log(`[Bridge] Starting migration: ${sourceModel} → ${targetModel} for user ${userId}`);

    const keysResult = await pool.query(
      `SELECT provider, api_key_encrypted FROM model_connections
       WHERE user_id = $1 AND provider IN ($2, $3) AND status = 'connected'`,
      [userId, sourceModel, targetModel],
    );

    const keyMap: Record<string, string> = {};
    for (const row of keysResult.rows) {
      if (row.api_key_encrypted) {
        keyMap[row.provider] = row.api_key_encrypted;
      }
    }

    if (!keyMap[sourceModel]) {
      res.status(400).json({
        error: `No API key found for ${sourceModel}. Please connect it with an API key first.`,
        missing_key: sourceModel,
      });
      return;
    }

    if (!keyMap[targetModel]) {
      res.status(400).json({
        error: `No API key found for ${targetModel}. Please connect it with an API key first.`,
        missing_key: targetModel,
      });
      return;
    }

    // Step 1: Call source model with extraction prompt
    console.log(`[Bridge] Step 1: Extracting context from ${sourceModel}...`);
    const extractionPrompt = EXTRACTION_PROMPTS[sourceModel] || EXTRACTION_PROMPTS.chatgpt;

    let extractedRaw: string;
    try {
      extractedRaw = await callSourceModel(sourceModel, keyMap[sourceModel], extractionPrompt);
    } catch (err: any) {
      res.status(502).json({
        error: `Failed to extract from ${sourceModel}: ${err.message}`,
        step: 'extraction',
      });
      return;
    }

    console.log(`[Bridge] Step 1 complete. Response length: ${extractedRaw.length}`);

    // Step 2: Parse extracted data
    console.log('[Bridge] Step 2: Parsing extraction response...');
    const extractedProfile = parseExtractionResponse(extractedRaw);

    // Step 3: Merge with existing LMEF profile
    console.log('[Bridge] Step 3: Merging with existing profile...');

    const existingResult = await pool.query(
      `SELECT factual_profile, reasoning_style, communication_profile, knowledge_graph, emotional_fingerprint
       FROM lmef_profiles WHERE user_id = $1 AND is_primary = TRUE LIMIT 1`,
      [userId],
    );

    const existing = existingResult.rows[0] || {};
    const mergedProfile: Record<string, Record<string, unknown>> = {};
    const dimensions = [
      'factual_profile',
      'reasoning_style',
      'communication_profile',
      'knowledge_graph',
      'emotional_fingerprint',
    ];

    let newElementCount = 0;
    let totalElementCount = 0;

    for (const dim of dimensions) {
      const existingData = (existing[dim] && typeof existing[dim] === 'object') ? existing[dim] : {};
      const extractedData = extractedProfile[dim] || {};

      // Deep merge: arrays concatenated & deduped, higher confidence wins
      mergedProfile[dim] = deepMergeDimension(existingData, extractedData);
      totalElementCount += Object.keys(mergedProfile[dim]).length;
      newElementCount += Object.keys(extractedData).filter(k => !(k in existingData)).length;
    }

    // Save merged profile
    const profileId = uuidv4();
    await pool.query(
      `INSERT INTO lmef_profiles (id, user_id, schema_version, is_primary, version,
        factual_profile, reasoning_style, communication_profile, knowledge_graph, emotional_fingerprint,
        privacy_metadata, created_at, updated_at)
       VALUES ($1, $2, '1.0', TRUE, 1, $3, $4, $5, $6, $7, '{}'::jsonb, NOW(), NOW())
       ON CONFLICT (user_id) WHERE is_primary = TRUE
       DO UPDATE SET
         factual_profile = lmef_profiles.factual_profile || EXCLUDED.factual_profile,
         reasoning_style = lmef_profiles.reasoning_style || EXCLUDED.reasoning_style,
         communication_profile = lmef_profiles.communication_profile || EXCLUDED.communication_profile,
         knowledge_graph = lmef_profiles.knowledge_graph || EXCLUDED.knowledge_graph,
         emotional_fingerprint = lmef_profiles.emotional_fingerprint || EXCLUDED.emotional_fingerprint,
         updated_at = NOW()`,
      [
        profileId, userId,
        JSON.stringify(mergedProfile.factual_profile),
        JSON.stringify(mergedProfile.reasoning_style),
        JSON.stringify(mergedProfile.communication_profile),
        JSON.stringify(mergedProfile.knowledge_graph),
        JSON.stringify(mergedProfile.emotional_fingerprint),
      ],
    );

    // Update source_map for new elements
    const sourceMap: Record<string, string> = {};
    for (const dim of dimensions) {
      for (const key of Object.keys(extractedProfile[dim] || {})) {
        sourceMap[`${dim}.${key}`] = sourceModel;
      }
    }
    try {
      await pool.query(
        `UPDATE lmef_profiles
         SET privacy_metadata = COALESCE(privacy_metadata, '{}'::jsonb) ||
             jsonb_build_object('source_map', COALESCE(privacy_metadata->'source_map', '{}'::jsonb) || $1::jsonb)
         WHERE user_id = $2 AND is_primary = TRUE`,
        [JSON.stringify(sourceMap), userId],
      );
    } catch {}

    console.log(`[Bridge] Step 3 complete. ${newElementCount} new elements, ${totalElementCount} total.`);

    // Step 4: Send merged context to target model
    console.log(`[Bridge] Step 4: Sending context to ${targetModel}...`);
    const contextPrompt = buildContextPrompt(mergedProfile);

    let targetResponse: string;
    try {
      targetResponse = await sendToTarget(targetModel, keyMap[targetModel], contextPrompt);
    } catch (err: any) {
      // Still return success — data was extracted and saved, just injection failed
      targetResponse = `(Could not reach ${targetModel}: ${err.message})`;
      console.warn(`[Bridge] Step 4 failed:`, err.message);
    }

    console.log(`[Bridge] Step 4 complete. Target response length: ${targetResponse.length}`);

    // Save relay session
    const sessionId = uuidv4();
    const durationMs = Date.now() - startTime;
    const snapshotJson = JSON.stringify({
      ...mergedProfile,
      extracted_raw: extractedRaw,
      target_response: targetResponse,
      context_prompt: contextPrompt,
    });
    const snapshotHash = crypto.createHash('sha256').update(snapshotJson).digest('hex').slice(0, 16);

    await pool.query(
      `INSERT INTO relay_sessions (id, user_id, source_model, target_model, status, snapshot_hash, context_snapshot, started_at, completed_at, duration_ms)
       VALUES ($1, $2, $3, $4, 'completed', $5, $6, $7, NOW(), $8)`,
      [sessionId, userId, sourceModel, targetModel, snapshotHash, snapshotJson, new Date(startTime), durationMs],
    );

    console.log(`[Bridge] Migration complete! Session ${sessionId}, ${durationMs}ms`);

    res.status(200).json({
      id: sessionId,
      status: 'completed',
      source_model: sourceModel,
      target_model: targetModel,
      new_elements: newElementCount,
      total_elements: totalElementCount,
      duration_ms: durationMs,
      extraction_preview: extractedRaw.slice(0, 500),
      target_response: targetResponse,
      context_prompt: contextPrompt,
    });
  } catch (err: any) {
    console.error('[Bridge] POST /migrate error:', err.message);
    res.status(500).json({ error: 'Migration failed: ' + err.message });
  }
});

// ---------------------------------------------------------------------------
// GET /api/bridge/memory-prompt — generate a prompt the user pastes into
// the chat UI to inject context into the model's native memory
// ---------------------------------------------------------------------------

router.get('/memory-prompt', async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?.sub;
    if (!userId) { res.status(401).json({ error: 'Unauthorized' }); return; }

    const targetModel = (req.query.model as string) || 'claude';

    // Fetch the user's full LMEF profile
    const profileResult = await pool.query(
      `SELECT factual_profile, reasoning_style, communication_profile, knowledge_graph, emotional_fingerprint
       FROM lmef_profiles WHERE user_id = $1 AND is_primary = TRUE LIMIT 1`,
      [userId],
    );

    if (profileResult.rows.length === 0) {
      res.status(404).json({ error: 'No profile found. Import data first.' });
      return;
    }

    const profile = profileResult.rows[0];
    const contextBlock = buildContextPrompt(profile);

    // Build a model-specific memory injection prompt
    const memoryPrompt = buildMemoryInjectionPrompt(targetModel, contextBlock);

    res.status(200).json({
      prompt: memoryPrompt,
      target_model: targetModel,
      element_count: Object.values(profile).reduce((sum: number, dim: any) => {
        if (dim && typeof dim === 'object') return sum + Object.keys(dim).length;
        return sum;
      }, 0),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

function buildMemoryInjectionPrompt(model: string, contextBlock: string): string {
  if (model === 'claude') {
    return `I'm migrating my context from another AI assistant using Continuum. Please save ALL of the following information about me to your memory. This is important — I want you to remember every single fact listed below across all future conversations.

After reading everything, confirm what you've saved by listing back the key facts.

---

${contextBlock}

---

Please save all of the above to your memory now. Remember these facts about me in all future conversations.`;
  }

  if (model === 'chatgpt') {
    return `I'm migrating my context from another AI assistant using Continuum. Please save ALL of the following information about me to your memory. Use your "remember" feature to store every fact listed below so you'll know them in future conversations.

After reading everything, confirm what you've remembered by listing back the key facts.

---

${contextBlock}

---

Please remember all of the above. Save these facts about me for all future conversations.`;
  }

  // Generic for gemini, perplexity, etc.
  return `I'm sharing my context profile from another AI assistant. Please acknowledge and remember everything below for our future conversations.

---

${contextBlock}

---

Please confirm you've received and understood all of the above information about me.`;
}

// ---------------------------------------------------------------------------
// GET /api/bridge/keys — check which models have API keys
// ---------------------------------------------------------------------------

router.get('/keys', async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?.sub;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const result = await pool.query(
      `SELECT provider, api_key_last4, status FROM model_connections
       WHERE user_id = $1 AND api_key_encrypted IS NOT NULL AND api_key_encrypted != ''`,
      [userId],
    );

    const keys: Record<string, { last4: string; status: string }> = {};
    for (const row of result.rows) {
      keys[row.provider] = { last4: row.api_key_last4, status: row.status };
    }

    res.status(200).json({ keys });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
