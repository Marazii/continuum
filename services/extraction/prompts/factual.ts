import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";

export interface FactualProfile {
  name?: string;
  age_range?: string;
  location?: string;
  occupation?: string;
  education_level?: string;
  life_events: LifeEvent[];
  relationships: Relationship[];
  health_notes: string[];
  financial_indicators: string[];
}

export interface LifeEvent {
  description: string;
  approximate_date?: string;
  category: "career" | "education" | "family" | "relocation" | "health" | "financial" | "other";
  confidence: number;
}

export interface Relationship {
  type: "partner" | "spouse" | "child" | "parent" | "sibling" | "friend" | "colleague" | "other";
  description: string;
  mentioned_count: number;
}

const SYSTEM_PROMPT = `You are an expert personal profile analyst. Your task is to analyze conversation signals from a user's ChatGPT conversation history and extract factual biographical information about the user.

You must extract ONLY information that is clearly evidenced in the provided conversation text. Do not infer or guess beyond what is reasonably supported by the text. When confidence is low, omit the field rather than guess.

You will output a single JSON object matching this exact schema:

{
  "name": string | null,           // User's real name if explicitly mentioned
  "age_range": string | null,      // e.g. "25-34", "40s", "late 30s" — only if clearly evidenced
  "location": string | null,       // City, region, or country if mentioned
  "occupation": string | null,     // Job title or field of work
  "education_level": string | null, // e.g. "high school", "bachelor's", "master's", "phd", "some college"
  "life_events": [                 // Significant life events mentioned or clearly implied
    {
      "description": string,
      "approximate_date": string | null,  // ISO date or descriptive e.g. "2020", "last year"
      "category": "career" | "education" | "family" | "relocation" | "health" | "financial" | "other",
      "confidence": number          // 0.0 to 1.0
    }
  ],
  "relationships": [               // People in the user's life who are mentioned
    {
      "type": "partner" | "spouse" | "child" | "parent" | "sibling" | "friend" | "colleague" | "other",
      "description": string,       // Brief description of this person's role/context
      "mentioned_count": number    // Approximate number of times referenced
    }
  ],
  "health_notes": string[],        // Health conditions, medications, fitness goals explicitly mentioned
  "financial_indicators": string[] // Financial situation indicators e.g. "saving for house", "paying student loans", "investing"
}

Rules:
1. Output ONLY valid JSON — no markdown, no explanation, no preamble.
2. Use null for fields with no evidence. Use empty arrays [] for list fields with no evidence.
3. Do not hallucinate. If the user never mentions their age, set age_range to null.
4. Set confidence scores honestly: 0.9+ means explicitly stated, 0.7-0.9 means strongly implied, 0.5-0.7 means moderately implied, below 0.5 — omit the event entirely.
5. For health_notes and financial_indicators, include only concrete mentions, not vague references.
6. Scrub or anonymize third-party names — replace any real names of people other than the user with their relationship type (e.g. "my sister" not "Sarah").`;

const USER_PROMPT_TEMPLATE = `Below are conversation signal chunks extracted from a user's ChatGPT conversation history. Analyze them and extract all factual biographical information about the USER (not about topics they discussed).

Focus on:
- Direct statements the user makes about themselves ("I am", "I work at", "I live in", "my daughter", etc.)
- Implicit signals (asking for advice about their specific situation, context clues)
- Recurring themes that reveal life circumstances

Conversation signal chunks:
---
{SIGNAL_CHUNKS}
---

Remember: Extract ONLY information about the user themselves, not general knowledge they discussed. Output valid JSON only.`;

/**
 * Builds the ChatCompletion message array for the factual profile extraction prompt.
 * @param signalChunks - Array of conversation text chunks to analyze
 * @returns Array of ChatCompletionMessageParam ready for OpenAI API
 */
export function buildPrompt(signalChunks: string[]): ChatCompletionMessageParam[] {
  const chunksText = signalChunks
    .map((chunk, index) => `[Chunk ${index + 1}]\n${chunk.trim()}`)
    .join("\n\n---\n\n");

  const userContent = USER_PROMPT_TEMPLATE.replace("{SIGNAL_CHUNKS}", chunksText);

  return [
    {
      role: "system",
      content: SYSTEM_PROMPT,
    },
    {
      role: "user",
      content: userContent,
    },
  ];
}

/**
 * Parses the raw LLM JSON response into a validated FactualProfile object.
 * @param raw - Raw JSON string from LLM response
 * @returns Parsed and normalized FactualProfile
 * @throws Error if the response cannot be parsed or is structurally invalid
 */
export function parseResponse(raw: string): FactualProfile {
  let parsed: Record<string, unknown>;

  try {
    parsed = JSON.parse(raw.trim());
  } catch (err) {
    throw new Error(
      `Failed to parse factual profile LLM response as JSON: ${err instanceof Error ? err.message : String(err)}. Raw response: ${raw.slice(0, 200)}`
    );
  }

  // Normalize and validate each field with safe defaults
  const profile: FactualProfile = {
    name: normalizeStringOrNull(parsed.name),
    age_range: normalizeStringOrNull(parsed.age_range),
    location: normalizeStringOrNull(parsed.location),
    occupation: normalizeStringOrNull(parsed.occupation),
    education_level: normalizeStringOrNull(parsed.education_level),
    life_events: normalizeLifeEvents(parsed.life_events),
    relationships: normalizeRelationships(parsed.relationships),
    health_notes: normalizeStringArray(parsed.health_notes),
    financial_indicators: normalizeStringArray(parsed.financial_indicators),
  };

  return profile;
}

// ---------------------------------------------------------------------------
// Internal normalization helpers
// ---------------------------------------------------------------------------

function normalizeStringOrNull(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  return undefined;
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    .map((item) => item.trim());
}

function normalizeLifeEvents(value: unknown): LifeEvent[] {
  if (!Array.isArray(value)) return [];

  const VALID_CATEGORIES = new Set<LifeEvent["category"]>([
    "career",
    "education",
    "family",
    "relocation",
    "health",
    "financial",
    "other",
  ]);

  const events: LifeEvent[] = [];

  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const record = item as Record<string, unknown>;

    const description = normalizeStringOrNull(record.description);
    if (!description) continue;

    const rawConfidence = typeof record.confidence === "number" ? record.confidence : 0;
    const confidence = Math.max(0, Math.min(1, rawConfidence));

    // Filter out low-confidence events at parse time
    if (confidence < 0.5) continue;

    const rawCategory = normalizeStringOrNull(record.category) ?? "other";
    const category: LifeEvent["category"] = VALID_CATEGORIES.has(rawCategory as LifeEvent["category"])
      ? (rawCategory as LifeEvent["category"])
      : "other";

    const approximate_date = normalizeStringOrNull(record.approximate_date);

    events.push({
      description,
      approximate_date,
      category,
      confidence,
    });
  }

  return events;
}

function normalizeRelationships(value: unknown): Relationship[] {
  if (!Array.isArray(value)) return [];

  const VALID_TYPES = new Set<Relationship["type"]>([
    "partner",
    "spouse",
    "child",
    "parent",
    "sibling",
    "friend",
    "colleague",
    "other",
  ]);

  const relationships: Relationship[] = [];

  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const record = item as Record<string, unknown>;

    const description = normalizeStringOrNull(record.description);
    if (!description) continue;

    const rawType = normalizeStringOrNull(record.type) ?? "other";
    const type: Relationship["type"] = VALID_TYPES.has(rawType as Relationship["type"])
      ? (rawType as Relationship["type"])
      : "other";

    const rawMentionedCount = typeof record.mentioned_count === "number" ? record.mentioned_count : 1;
    const mentioned_count = Math.max(1, Math.round(rawMentionedCount));

    relationships.push({
      type,
      description,
      mentioned_count,
    });
  }

  return relationships;
}

// ─── Enriched Extraction ──────────────────────────────────────────────────────

import type { EnrichedFactualProfile, AnnotatedValue } from '../types/enriched-profile';

const ENRICHED_SYSTEM_PROMPT = `You are an expert personal profile analyst. Analyze conversation signals and extract factual biographical information about the user.

For EVERY extracted value, you must provide:
- value: the data point
- confidence: 0.0-1.0 score
- evidence: up to 3 short conversation snippets (max 50 words each) that support this
- explanation: 1-2 sentence human-readable explanation of what this means and why you believe it
- inferred: false if the user explicitly stated it, true if you deduced it from context
- mention_count: how many times this appeared across conversations

Output a JSON object matching this schema:
{
  "name": { "value": "string", "confidence": 0.9, "evidence": ["..."], "explanation": "...", "inferred": false, "mention_count": 5 } | null,
  "age_range": { "value": "string", ... } | null,
  "location": { "value": "string", ... } | null,
  "occupation": { "value": "string", ... } | null,
  "education_level": { "value": "string", ... } | null,
  "life_events": [{ "value": { "description": "string", "approximate_date": "string|null", "category": "string" }, "confidence": 0.8, "evidence": ["..."], "explanation": "...", "inferred": false, "mention_count": 1 }],
  "relationships": [{ "value": { "type": "string", "description": "string" }, ... }],
  "health_notes": [{ "value": "string", ... }],
  "financial_indicators": [{ "value": "string", ... }]
}

Rules:
1. Output ONLY valid JSON.
2. Use null for fields with no evidence.
3. Do not hallucinate.
4. For "inferred": set false when the user directly stated something ("I'm a developer"), true when you deduced it from patterns.
5. Explanations should be conversational: "Based on 12 conversations about React and TypeScript, you appear to be a frontend developer" not "The user is a developer."`;

const ENRICHED_USER_PROMPT_TEMPLATE = `Analyze these conversation signals and extract an enriched factual profile with explanations and evidence for each data point.

Conversation signals:
---
{SIGNAL_CHUNKS}
---

Return the enriched JSON object. Every value must include confidence, evidence, explanation, inferred flag, and mention_count.`;

export function buildEnrichedPrompt(signalChunks: string[]): ChatCompletionMessageParam[] {
  const chunksText = signalChunks
    .map((chunk, index) => `[Chunk ${index + 1}]\n${chunk.trim()}`)
    .join("\n\n---\n\n");

  return [
    { role: "system", content: ENRICHED_SYSTEM_PROMPT },
    { role: "user", content: ENRICHED_USER_PROMPT_TEMPLATE.replace("{SIGNAL_CHUNKS}", chunksText) },
  ];
}

export function parseEnrichedResponse(raw: string): EnrichedFactualProfile {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    // Fall back to flat parsing wrapped in default annotations
    const flat = parseResponse(raw);
    return wrapFlatFactual(flat);
  }

  function toAnnotated<T>(val: unknown, fallbackValue: T): AnnotatedValue<T> {
    if (val && typeof val === 'object' && 'value' in (val as any)) {
      const a = val as any;
      return {
        value: a.value ?? fallbackValue,
        confidence: typeof a.confidence === 'number' ? a.confidence : 0.5,
        evidence: Array.isArray(a.evidence) ? a.evidence.filter((e: any) => typeof e === 'string').slice(0, 3) : [],
        explanation: typeof a.explanation === 'string' ? a.explanation : '',
        inferred: typeof a.inferred === 'boolean' ? a.inferred : true,
        mention_count: typeof a.mention_count === 'number' ? a.mention_count : 1,
      };
    }
    return { value: fallbackValue, confidence: 0.5, evidence: [], explanation: '', inferred: true, mention_count: 1 };
  }

  function toAnnotatedArray<T>(arr: unknown, mapFn: (item: any) => T): AnnotatedValue<T>[] {
    if (!Array.isArray(arr)) return [];
    return arr.map(item => toAnnotated(item, mapFn(typeof item === 'object' && item && 'value' in item ? (item as any).value : item)));
  }

  return {
    name: parsed.name ? toAnnotated(parsed.name, (parsed.name as any)?.value ?? '') : undefined,
    age_range: parsed.age_range ? toAnnotated(parsed.age_range, (parsed.age_range as any)?.value ?? '') : undefined,
    location: parsed.location ? toAnnotated(parsed.location, (parsed.location as any)?.value ?? '') : undefined,
    occupation: parsed.occupation ? toAnnotated(parsed.occupation, (parsed.occupation as any)?.value ?? '') : undefined,
    education_level: parsed.education_level ? toAnnotated(parsed.education_level, (parsed.education_level as any)?.value ?? '') : undefined,
    life_events: toAnnotatedArray(parsed.life_events, (v: any) => ({ description: v?.description ?? '', approximate_date: v?.approximate_date, category: v?.category ?? 'other' })),
    relationships: toAnnotatedArray(parsed.relationships, (v: any) => ({ type: v?.type ?? 'other', description: v?.description ?? '' })),
    health_notes: toAnnotatedArray(parsed.health_notes, (v: any) => typeof v === 'string' ? v : v?.toString() ?? ''),
    financial_indicators: toAnnotatedArray(parsed.financial_indicators, (v: any) => typeof v === 'string' ? v : v?.toString() ?? ''),
  };
}

function wrapFlatFactual(flat: FactualProfile): EnrichedFactualProfile {
  function wrapStr(val: string | undefined): AnnotatedValue<string> | undefined {
    if (!val) return undefined;
    return { value: val, confidence: 0.6, evidence: [], explanation: '', inferred: true, mention_count: 1 };
  }
  return {
    name: wrapStr(flat.name),
    age_range: wrapStr(flat.age_range),
    location: wrapStr(flat.location),
    occupation: wrapStr(flat.occupation),
    education_level: wrapStr(flat.education_level),
    life_events: flat.life_events.map(e => ({
      value: { description: e.description, approximate_date: e.approximate_date, category: e.category },
      confidence: e.confidence, evidence: [], explanation: '', inferred: true, mention_count: 1,
    })),
    relationships: flat.relationships.map(r => ({
      value: { type: r.type, description: r.description },
      confidence: 0.6, evidence: [], explanation: '', inferred: true, mention_count: r.mentioned_count,
    })),
    health_notes: flat.health_notes.map(h => ({ value: h, confidence: 0.6, evidence: [], explanation: '', inferred: true, mention_count: 1 })),
    financial_indicators: flat.financial_indicators.map(f => ({ value: f, confidence: 0.6, evidence: [], explanation: '', inferred: true, mention_count: 1 })),
  };
}