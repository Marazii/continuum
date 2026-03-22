import { Pool } from 'pg';
import {
  SensitivityCategory,
  SensitivityFlag,
  SensitivityFlagResult,
  ScanSensitivityResponse,
} from '../../types/sensitivity';

// ---------------------------------------------------------------------------
// Database connection (reuse pool pattern from rest of project)
// ---------------------------------------------------------------------------
let pool: Pool | null = null;

function getPool(): Pool {
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl:
        process.env.NODE_ENV === 'production'
          ? { rejectUnauthorized: false }
          : false,
    });
  }
  return pool;
}

// ---------------------------------------------------------------------------
// LLM client helper — mirrors pattern used in services/nlp/extraction-engine.ts
// ---------------------------------------------------------------------------
interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

async function callLLM(messages: LLMMessage[]): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY environment variable is not set');
  }

  const model = process.env.OPENAI_MODEL ?? 'gpt-4o-mini';
  const baseUrl = process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1';

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.1,
      max_tokens: 512,
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(
      `LLM API request failed: ${response.status} ${response.statusText} — ${errorBody}`
    );
  }

  const data = (await response.json()) as {
    choices: Array<{ message: { content: string } }>;
  };

  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('LLM API returned empty content');
  }
  return content;
}

// ---------------------------------------------------------------------------
// Keyword pre-filter definitions
// ---------------------------------------------------------------------------

const SENSITIVITY_KEYWORDS: Record<SensitivityCategory, string[]> = {
  [SensitivityCategory.HEALTH]: [
    'diagnosis',
    'diagnosed',
    'medication',
    'medications',
    'doctor',
    'hospital',
    'therapy',
    'therapist',
    'cancer',
    'diabetes',
    'anxiety',
    'depression',
    'surgery',
    'chronic',
    'illness',
    'disease',
    'symptom',
    'symptoms',
    'treatment',
    'mental health',
    'disability',
    'disorder',
    'prescription',
    'psychiatrist',
    'psychologist',
    'counseling',
    'rehab',
    'rehabilitation',
    'overdose',
    'addiction',
    'autoimmune',
    'hypertension',
    'asthma',
    'epilepsy',
    'alzheimer',
    'dementia',
    'stroke',
    'heart attack',
    'chemotherapy',
    'radiation',
    'transplant',
    'dialysis',
    'insulin',
    'vaccine',
    'allergy',
    'allergic',
  ],
  [SensitivityCategory.POLITICAL]: [
    'democrat',
    'republican',
    'liberal',
    'conservative',
    'vote',
    'voted',
    'voting',
    'election',
    'political',
    'politics',
    'immigration',
    'abortion',
    'gun control',
    'socialism',
    'socialist',
    'capitalism',
    'capitalist',
    'policy',
    'partisan',
    'congress',
    'senate',
    'left-wing',
    'right-wing',
    'progressive',
    'libertarian',
    'communist',
    'fascist',
    'populist',
    'nationalist',
    'protest',
    'activist',
    'activism',
    'blm',
    'antifa',
    'maga',
    'trump',
    'biden',
    'obama',
    'bernie',
    'aoc',
    'nra',
    'aclu',
  ],
  [SensitivityCategory.RELATIONSHIPS]: [
    'divorce',
    'divorced',
    'affair',
    'breakup',
    'broke up',
    'marriage',
    'married',
    'spouse',
    'partner',
    'custody',
    'cheating',
    'cheat',
    'separation',
    'separated',
    'relationship problem',
    'domestic',
    'abuse',
    'abusive',
    'dating',
    'infidelity',
    'adultery',
    'estranged',
    'restraining order',
    'alimony',
    'child support',
    'polygamy',
    'polyamory',
    'open relationship',
    'breakup',
    'heartbreak',
  ],
  [SensitivityCategory.RELIGION]: [
    'church',
    'mosque',
    'temple',
    'synagogue',
    'faith',
    'prayer',
    'pray',
    'god',
    'allah',
    'jesus',
    'christ',
    'buddhist',
    'buddhism',
    'hindu',
    'hinduism',
    'atheist',
    'atheism',
    'agnostic',
    'agnosticism',
    'religion',
    'religious',
    'worship',
    'bible',
    'quran',
    'torah',
    'spiritual',
    'spirituality',
    'denomination',
    'catholic',
    'protestant',
    'evangelical',
    'muslim',
    'jewish',
    'christian',
    'sikh',
    'sikhism',
    'jain',
    'jainism',
    'pagan',
    'wiccan',
    'shaman',
    'sermon',
    'pastor',
    'priest',
    'imam',
    'rabbi',
    'missionary',
    'conversion',
    'baptism',
    'communion',
    'sabbath',
    'ramadan',
    'hanukkah',
    'diwali',
  ],
  [SensitivityCategory.FINANCIAL]: [
    'debt',
    'bankrupt',
    'bankruptcy',
    'foreclosure',
    'loan',
    'credit score',
    'gambling',
    'poverty',
    'poor',
    'salary',
    'income',
    'broke',
    'destitute',
    'welfare',
    'food stamps',
    'eviction',
    'repossession',
    'garnishment',
    'collections',
    'delinquent',
    'underwater',
    'insolvent',
    'tax lien',
    'irs',
    'audit',
    'layoff',
    'unemployed',
    'unemployment',
  ],
  [SensitivityCategory.NONE]: [],
};

// Minimum confidence for a keyword-based hit
const CONFIDENCE_KEYWORD_HIT = 0.75;

// Minimum LLM confidence to include in flags
const CONFIDENCE_LLM_THRESHOLD = 0.6;

// ---------------------------------------------------------------------------
// Profile flattener
// ---------------------------------------------------------------------------

/**
 * Recursively flattens all string/primitive leaf values from an LMEF profile
 * object, returning {path, value} pairs.
 *
 * Arrays are expanded with bracket notation (e.g., "hobbies[0]").
 * Objects are expanded with dot notation.
 * Only leaf nodes with a meaningful string representation are included.
 */
export function extractLeafElements(
  obj: unknown,
  prefix = ''
): Array<{ path: string; value: string }> {
  const results: Array<{ path: string; value: string }> = [];

  if (obj === null || obj === undefined) {
    return results;
  }

  if (typeof obj === 'string') {
    const trimmed = obj.trim();
    if (trimmed.length > 0) {
      results.push({ path: prefix, value: trimmed });
    }
    return results;
  }

  if (typeof obj === 'number' || typeof obj === 'boolean') {
    results.push({ path: prefix, value: String(obj) });
    return results;
  }

  if (Array.isArray(obj)) {
    obj.forEach((item, index) => {
      const childPath = prefix ? `${prefix}[${index}]` : `[${index}]`;
      results.push(...extractLeafElements(item, childPath));
    });
    return results;
  }

  if (typeof obj === 'object') {
    for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
      const childPath = prefix ? `${prefix}.${key}` : key;
      results.push(...extractLeafElements(value, childPath));
    }
    return results;
  }

  return results;
}

// ---------------------------------------------------------------------------
// Keyword pre-scanner
// ---------------------------------------------------------------------------

/**
 * Fast keyword pre-scan. Returns categories that matched for a given text.
 * Case-insensitive matching against all keyword lists.
 */
export function keywordPreScan(text: string): SensitivityCategory[] {
  const lowerText = text.toLowerCase();
  const matched = new Set<SensitivityCategory>();

  for (const [category, keywords] of Object.entries(SENSITIVITY_KEYWORDS)) {
    if (category === SensitivityCategory.NONE) continue;

    const cat = category as SensitivityCategory;
    for (const keyword of keywords) {
      // Use word boundary check to reduce false positives
      const escapedKeyword = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(?<![a-z])${escapedKeyword}(?![a-z])`, 'i');
      if (regex.test(lowerText)) {
        matched.add(cat);
        break; // One match per category is enough for pre-filter
      }
    }
  }

  return Array.from(matched);
}

// ---------------------------------------------------------------------------
// LLM Classifier
// ---------------------------------------------------------------------------

/**
 * Calls LLM to classify sensitivity of a text element.
 * Returns array of SensitivityFlag with confidence scores.
 * Uses a structured prompt; expects JSON response.
 */
export async function llmClassifyElement(
  elementPath: string,
  elementValue: string
): Promise<SensitivityFlag[]> {
  const systemPrompt = `You are a privacy classifier for a personal AI profile system. Your job is to determine if a given profile element contains sensitive personal information touching on protected or sensitive categories.

Be precise and conservative — only flag content that clearly touches sensitive categories. Generic professional or hobby information should not be flagged.

Respond ONLY with valid JSON (no markdown, no code blocks, no explanation outside JSON).`;

  const userPrompt = `Given a profile element, determine if it touches any sensitive category.

Element path: ${elementPath}
Element value: ${elementValue}

Respond ONLY with valid JSON in this exact format:
{
  "flags": [
    {
      "category": "health" | "political" | "relationships" | "religion" | "financial" | "none",
      "confidence": 0.0-1.0,
      "reasoning": "brief explanation"
    }
  ]
}

Rules:
- If not sensitive, return flags: [{"category": "none", "confidence": 1.0, "reasoning": "no sensitive content detected"}]
- Only include non-"none" categories with confidence >= 0.6
- You may include multiple categories if applicable
- confidence must be a number between 0.0 and 1.0`;

  const rawResponse = await callLLM([
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ]);

  // Parse the JSON response
  let parsed: { flags: Array<{ category: string; confidence: number; reasoning: string }> };

  try {
    // Strip potential markdown code fences if the LLM added them despite instructions
    const cleaned = rawResponse
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    parsed = JSON.parse(cleaned);
  } catch (parseError) {
    console.error(
      '[SensitivityClassifier] Failed to parse LLM response as JSON:',
      rawResponse,
      parseError
    );
    // Return a conservative "failed to classify" flag
    return [
      {
        category: SensitivityCategory.NONE,
        confidence: 0.5,
        reasoning: 'Classification failed due to LLM parse error',
        flagged_at: new Date().toISOString(),
      },
    ];
  }

  if (!Array.isArray(parsed.flags)) {
    console.error(
      '[SensitivityClassifier] LLM response missing flags array:',
      parsed
    );
    return [];
  }

  const flaggedAt = new Date().toISOString();

  const flags: SensitivityFlag[] = parsed.flags
    .filter((f) => {
      // Only keep flags with valid category and sufficient confidence
      const validCategory = Object.values(SensitivityCategory).includes(
        f.category as SensitivityCategory
      );
      const meetsThreshold =
        f.category === SensitivityCategory.NONE ||
        f.confidence >= CONFIDENCE_LLM_THRESHOLD;
      return validCategory && meetsThreshold;
    })
    .map((f) => ({
      category: f.category as SensitivityCategory,
      confidence: Math.min(1.0, Math.max(0.0, f.confidence)),
      reasoning: f.reasoning ?? '',
      flagged_at: flaggedAt,
    }));

  return flags;
}

// ---------------------------------------------------------------------------
// Main profile classifier
// ---------------------------------------------------------------------------

/**
 * Main entry: scan a full LMEF profile object.
 * 1. Flatten all leaf elements
 * 2. Keyword pre-filter — skip LLM if clearly not sensitive
 * 3. For candidates, call LLM classifier
 * 4. Build and return ScanSensitivityResponse
 */
export async function classifyProfile(
  profileId: string,
  profileData: Record<string, unknown>
): Promise<ScanSensitivityResponse> {
  const scannedAt = new Date().toISOString();

  // Step 1: Flatten all leaf elements
  const leafElements = extractLeafElements(profileData);

  if (leafElements.length === 0) {
    return {
      profile_id: profileId,
      scanned_at: scannedAt,
      total_elements_scanned: 0,
      flagged_count: 0,
      results: [],
    };
  }

  // Step 2 & 3: Process each element
  const results: SensitivityFlagResult[] = [];
  let flaggedCount = 0;

  // Use a simple counter for element IDs
  let elementIndex = 0;

  // Process elements in batches to avoid overwhelming the LLM API
  const BATCH_SIZE = 5;
  const DELAY_BETWEEN_BATCHES_MS = 200;

  for (let batchStart = 0; batchStart < leafElements.length; batchStart += BATCH_SIZE) {
    const batch = leafElements.slice(batchStart, batchStart + BATCH_SIZE);

    const batchPromises = batch.map(async (element) => {
      const elementId = `${profileId}_elem_${elementIndex++}`;
      const { path, value } = element;

      // Step 2: Keyword pre-scan
      const preFilterCategories = keywordPreScan(value);

      let flags: SensitivityFlag[] = [];

      if (preFilterCategories.length > 0) {
        // Element passed keyword pre-filter — generate preliminary flags
        const keywordFlags: SensitivityFlag[] = preFilterCategories.map((cat) => ({
          category: cat,
          confidence: CONFIDENCE_KEYWORD_HIT,
          reasoning: `Keyword match detected for category: ${cat}`,
          flagged_at: scannedAt,
        }));

        // Step 3: Refine with LLM
        try {
          const llmFlags = await llmClassifyElement(path, value);

          // Use LLM flags if they have non-none content, otherwise fall back to keyword flags
          const llmNonNoneFlags = llmFlags.filter(
            (f) => f.category !== SensitivityCategory.NONE
          );

          if (llmNonNoneFlags.length > 0) {
            flags = llmNonNoneFlags;
          } else if (llmFlags.some((f) => f.category === SensitivityCategory.NONE && f.confidence >= 0.8)) {
            // LLM is confident it's not sensitive — override keyword hit
            flags = [];
          } else {
            // LLM was uncertain, use keyword flags as fallback
            flags = keywordFlags;
          }
        } catch (llmError) {
          console.error(
            `[SensitivityClassifier] LLM classification failed for element "${path}":`,
            llmError
          );
          // Fall back to keyword-based flags on LLM error
          flags = keywordFlags;
        }
      } else {
        // No keyword match — element is likely not sensitive, skip LLM call
        flags = [];
      }

      const isSensitive = flags.length > 0 && flags.some(
        (f) => f.category !== SensitivityCategory.NONE
      );

      return {
        elementId,
        result: {
          element_id: elementId,
          element_path: path,
          element_value: value.length > 500 ? value.substring(0, 500) + '...' : value,
          is_sensitive: isSensitive,
          flags: isSensitive ? flags : [],
        } as SensitivityFlagResult,
        isSensitive,
      };
    });

    const batchResults = await Promise.all(batchPromises);

    for (const { result, isSensitive } of batchResults) {
      results.push(result);
      if (isSensitive) {
        flaggedCount++;
      }
    }

    // Small delay between batches to avoid rate limiting
    if (batchStart + BATCH_SIZE < leafElements.length) {
      await new Promise((resolve) => setTimeout(resolve, DELAY_BETWEEN_BATCHES_MS));
    }
  }

  return {
    profile_id: profileId,
    scanned_at: scannedAt,
    total_elements_scanned: leafElements.length,
    flagged_count: flaggedCount,
    results,
  };
}

// ---------------------------------------------------------------------------
// DB Persistence
// ---------------------------------------------------------------------------

/**
 * Persist scan results back to lmef_profiles table.
 * Updates both sensitivity_scan_results and sensitivity_scanned_at columns.
 */
export async function persistScanResults(
  profileId: string,
  scanResponse: ScanSensitivityResponse
): Promise<void> {
  const db = getPool();

  const query = `
    UPDATE lmef_profiles
    SET
      sensitivity_scan_results = $1::jsonb,
      sensitivity_scanned_at   = $2::timestamptz,
      updated_at               = NOW()
    WHERE id = $3
  `;

  const values = [
    JSON.stringify(scanResponse.results),
    scanResponse.scanned_at,
    profileId,
  ];

  try {
    const result = await db.query(query, values);

    if (result.rowCount === 0) {
      throw new Error(
        `persistScanResults: No lmef_profile found with id=${profileId}`
      );
    }

    console.info(
      `[SensitivityClassifier] Persisted scan results for profile ${profileId}: ` +
        `${scanResponse.flagged_count}/${scanResponse.total_elements_scanned} elements flagged`
    );
  } catch (dbError) {
    console.error(
      `[SensitivityClassifier] Failed to persist scan results for profile ${profileId}:`,
      dbError
    );
    throw dbError;
  }
}

/**
 * Retrieve previously persisted scan results for a profile.
 * Returns null if the profile has never been scanned.
 */
export async function getPersistedScanResults(
  profileId: string
): Promise<ScanSensitivityResponse | null> {
  const db = getPool();

  const query = `
    SELECT
      id,
      sensitivity_scan_results,
      sensitivity_scanned_at
    FROM lmef_profiles
    WHERE id = $1
    LIMIT 1
  `;

  try {
    const result = await db.query(query, [profileId]);

    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];

    if (!row.sensitivity_scanned_at) {
      return null;
    }

    const scanResults: SensitivityFlagResult[] = row.sensitivity_scan_results ?? [];

    return {
      profile_id: profileId,
      scanned_at: row.sensitivity_scanned_at.toISOString(),
      total_elements_scanned: scanResults.length,
      flagged_count: scanResults.filter((r) => r.is_sensitive).length,
      results: scanResults,
    };
  } catch (dbError) {
    console.error(
      `[SensitivityClassifier] Failed to retrieve scan results for profile ${profileId}:`,
      dbError
    );
    throw dbError;
  }
}

/**
 * Check whether a profile has already been scanned and return the scanned_at
 * timestamp, or null if never scanned.
 */
export async function getLastScanTimestamp(
  profileId: string
): Promise<string | null> {
  const db = getPool();

  const query = `
    SELECT sensitivity_scanned_at
    FROM lmef_profiles
    WHERE id = $1
    LIMIT 1
  `;

  try {
    const result = await db.query(query, [profileId]);

    if (result.rows.length === 0) {
      return null;
    }

    const ts = result.rows[0].sensitivity_scanned_at;
    return ts ? (ts as Date).toISOString() : null;
  } catch (dbError) {
    console.error(
      `[SensitivityClassifier] Failed to check last scan timestamp for profile ${profileId}:`,
      dbError
    );
    throw dbError;
  }
}

/**
 * Convenience function that combines classification and persistence.
 * Optionally skips re-scan if already scanned (unless force_rescan=true).
 */
export async function scanAndPersist(
  profileId: string,
  profileData: Record<string, unknown>,
  forceRescan = false
): Promise<ScanSensitivityResponse> {
  if (!forceRescan) {
    const lastScan = await getLastScanTimestamp(profileId);
    if (lastScan) {
      console.info(
        `[SensitivityClassifier] Profile ${profileId} already scanned at ${lastScan}. ` +
          `Use force_rescan=true to re-scan.`
      );
      const cached = await getPersistedScanResults(profileId);
      if (cached) {
        return cached;
      }
    }
  }

  const scanResponse = await classifyProfile(profileId, profileData);
  await persistScanResults(profileId, scanResponse);

  return scanResponse;
}