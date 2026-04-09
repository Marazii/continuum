import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface CommunicationProfile {
  formality_level: FormalityLevel;
  verbosity: VerbosityLevel;
  preferred_formats: PreferredFormat[];
  vocabulary_complexity: VocabularyComplexity;
  language_codes: string[];
  humor_markers: HumorMarker[];
  directness_score: number; // 0.0–1.0, 0 = very indirect, 1 = very direct
}

export type FormalityLevel =
  | "very_formal"
  | "formal"
  | "neutral"
  | "informal"
  | "very_informal";

export type VerbosityLevel =
  | "very_terse"
  | "terse"
  | "balanced"
  | "verbose"
  | "very_verbose";

export type PreferredFormat =
  | "bullet_points"
  | "numbered_lists"
  | "prose"
  | "tables"
  | "code_blocks"
  | "headers"
  | "step_by_step"
  | "summary_first"
  | "examples"
  | "analogies"
  | "diagrams_requested"
  | "mixed";

export type VocabularyComplexity =
  | "basic"
  | "intermediate"
  | "advanced"
  | "expert"
  | "highly_technical";

export type HumorMarker =
  | "sarcasm"
  | "self_deprecation"
  | "wordplay"
  | "dark_humor"
  | "absurdist"
  | "dry_wit"
  | "pop_culture_references"
  | "none_detected";

// Raw LLM response shape before validation/normalization
interface RawCommunicationResponse {
  formality_level: string;
  verbosity: string;
  preferred_formats: string[];
  vocabulary_complexity: string;
  language_codes: string[];
  humor_markers: string[];
  directness_score: number;
  reasoning?: string; // chain-of-thought, ignored in final output
}

// ─── Constants ───────────────────────────────────────────────────────────────

const VALID_FORMALITY_LEVELS: FormalityLevel[] = [
  "very_formal",
  "formal",
  "neutral",
  "informal",
  "very_informal",
];

const VALID_VERBOSITY_LEVELS: VerbosityLevel[] = [
  "very_terse",
  "terse",
  "balanced",
  "verbose",
  "very_verbose",
];

const VALID_PREFERRED_FORMATS: PreferredFormat[] = [
  "bullet_points",
  "numbered_lists",
  "prose",
  "tables",
  "code_blocks",
  "headers",
  "step_by_step",
  "summary_first",
  "examples",
  "analogies",
  "diagrams_requested",
  "mixed",
];

const VALID_VOCABULARY_COMPLEXITY: VocabularyComplexity[] = [
  "basic",
  "intermediate",
  "advanced",
  "expert",
  "highly_technical",
];

const VALID_HUMOR_MARKERS: HumorMarker[] = [
  "sarcasm",
  "self_deprecation",
  "wordplay",
  "dark_humor",
  "absurdist",
  "dry_wit",
  "pop_culture_references",
  "none_detected",
];

// ─── System Prompt ────────────────────────────────────────────────────────────

const SYSTEM_PROMPT = `You are an expert linguist and communication analyst specializing in computational pragmatics and discourse analysis. Your task is to analyze conversation excerpts and extract a structured communication profile of the HUMAN user (not the AI assistant).

You will analyze:
1. **Formality Level** — How formal or informal is the user's language? Look at word choice, sentence structure, use of contractions, slang, and politeness markers.
2. **Verbosity** — How much does the user write? Are their messages terse and brief or lengthy and detailed?
3. **Preferred Formats** — Does the user ask for or demonstrate preference for bullet points, numbered lists, prose, tables, code blocks, step-by-step guides, summaries first, examples, analogies, diagrams, or mixed formats?
4. **Vocabulary Complexity** — What is the complexity and sophistication of the user's vocabulary? Consider domain-specific terminology, sentence complexity, and lexical diversity.
5. **Language Codes** — What languages does the user use? Use BCP-47 language codes (e.g., "en", "es", "fr", "de", "zh", "ja", "pt-BR").
6. **Humor Markers** — Does the user exhibit any humor styles? Look for sarcasm, self-deprecation, wordplay/puns, dark humor, absurdist humor, dry wit, or pop culture references.
7. **Directness Score** — On a scale of 0.0 to 1.0, how direct is the user? 0.0 = very indirect (hedges extensively, uses euphemisms, implies rather than states), 1.0 = very direct (states opinions plainly, gives commands, minimal hedging).

IMPORTANT RULES:
- Analyze ONLY the human/user messages, NOT the AI assistant's responses.
- Base your analysis on observable linguistic evidence in the text.
- If a signal is ambiguous or insufficient, default to the neutral/middle value.
- Preferred formats should reflect what the USER prefers, not just what they receive.
- Language codes must be valid BCP-47 codes.
- Return ONLY valid JSON matching the specified schema — no additional text.

OUTPUT SCHEMA (return exactly this structure):
{
  "formality_level": "<very_formal|formal|neutral|informal|very_informal>",
  "verbosity": "<very_terse|terse|balanced|verbose|very_verbose>",
  "preferred_formats": ["<format1>", "<format2>"],
  "vocabulary_complexity": "<basic|intermediate|advanced|expert|highly_technical>",
  "language_codes": ["<bcp47_code1>"],
  "humor_markers": ["<marker1>"],
  "directness_score": <0.0-1.0>,
  "reasoning": "<brief internal reasoning — will be discarded>"
}

Valid values:
- formality_level: very_formal, formal, neutral, informal, very_informal
- verbosity: very_terse, terse, balanced, verbose, very_verbose
- preferred_formats: bullet_points, numbered_lists, prose, tables, code_blocks, headers, step_by_step, summary_first, examples, analogies, diagrams_requested, mixed
- vocabulary_complexity: basic, intermediate, advanced, expert, highly_technical
- humor_markers: sarcasm, self_deprecation, wordplay, dark_humor, absurdist, dry_wit, pop_culture_references, none_detected
- directness_score: float between 0.0 and 1.0 inclusive`;

// ─── User Prompt Builder ──────────────────────────────────────────────────────

function buildUserMessage(signalChunks: string[]): string {
  const combinedSignals = signalChunks
    .map((chunk, idx) => `--- Conversation Excerpt ${idx + 1} ---\n${chunk}`)
    .join("\n\n");

  return `Analyze the following conversation excerpts and extract the communication profile of the HUMAN user.

${combinedSignals}

Remember:
- Focus exclusively on the human's messages and communication style.
- Return valid JSON only — no markdown fences, no preamble.
- If humor_markers detects no humor, return ["none_detected"].
- preferred_formats should reflect formats the user ASKS for or clearly prefers, not just what they receive.
- directness_score must be a float between 0.0 and 1.0.`;
}

// ─── Exported Prompt Builder ──────────────────────────────────────────────────

/**
 * Builds the array of ChatCompletionMessageParam objects to send to the LLM
 * for extracting the communication_profile dimension.
 *
 * @param signalChunks - Array of conversation text chunks from chunkSignals()
 * @returns Array of messages suitable for OpenAI chat completions API
 */
export function buildPrompt(
  signalChunks: string[]
): ChatCompletionMessageParam[] {
  if (!signalChunks || signalChunks.length === 0) {
    throw new Error(
      "[communication] buildPrompt: signalChunks must be a non-empty array"
    );
  }

  return [
    {
      role: "system",
      content: SYSTEM_PROMPT,
    },
    {
      role: "user",
      content: buildUserMessage(signalChunks),
    },
  ];
}

// ─── Response Parser ──────────────────────────────────────────────────────────

/**
 * Parses and validates the raw LLM JSON response into a typed CommunicationProfile.
 * Applies normalization and falls back to safe defaults for invalid/missing values.
 *
 * @param raw - Raw string response from the LLM (should be valid JSON)
 * @returns Validated CommunicationProfile object
 * @throws Error if the response cannot be parsed as JSON at all
 */
export function parseResponse(raw: string): CommunicationProfile {
  let parsed: Partial<RawCommunicationResponse>;

  // Strip markdown code fences if the model added them despite instructions
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    parsed = JSON.parse(cleaned) as Partial<RawCommunicationResponse>;
  } catch (err) {
    throw new Error(
      `[communication] parseResponse: Failed to parse LLM response as JSON. Raw response: ${raw.slice(
        0,
        500
      )}. Error: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  // ── formality_level ────────────────────────────────────────────────────────
  const formalityRaw = (parsed.formality_level ?? "").toLowerCase().trim();
  const formalityLevel: FormalityLevel = (
    VALID_FORMALITY_LEVELS.includes(formalityRaw as FormalityLevel)
      ? formalityRaw
      : "neutral"
  ) as FormalityLevel;

  // ── verbosity ─────────────────────────────────────────────────────────────
  const verbosityRaw = (parsed.verbosity ?? "").toLowerCase().trim();
  const verbosity: VerbosityLevel = (
    VALID_VERBOSITY_LEVELS.includes(verbosityRaw as VerbosityLevel)
      ? verbosityRaw
      : "balanced"
  ) as VerbosityLevel;

  // ── preferred_formats ─────────────────────────────────────────────────────
  const rawFormats = Array.isArray(parsed.preferred_formats)
    ? parsed.preferred_formats
    : [];
  const preferredFormats: PreferredFormat[] = rawFormats
    .map((f) => (typeof f === "string" ? f.toLowerCase().trim() : ""))
    .filter((f): f is PreferredFormat =>
      VALID_PREFERRED_FORMATS.includes(f as PreferredFormat)
    );

  // Default to prose if nothing valid was extracted
  const finalFormats: PreferredFormat[] =
    preferredFormats.length > 0 ? preferredFormats : ["prose"];

  // ── vocabulary_complexity ─────────────────────────────────────────────────
  const vocabRaw = (parsed.vocabulary_complexity ?? "").toLowerCase().trim();
  const vocabularyComplexity: VocabularyComplexity = (
    VALID_VOCABULARY_COMPLEXITY.includes(vocabRaw as VocabularyComplexity)
      ? vocabRaw
      : "intermediate"
  ) as VocabularyComplexity;

  // ── language_codes ────────────────────────────────────────────────────────
  const rawLangs = Array.isArray(parsed.language_codes)
    ? parsed.language_codes
    : [];
  const languageCodes: string[] = rawLangs
    .map((l) => (typeof l === "string" ? l.trim() : ""))
    .filter((l) => l.length > 0 && isValidBCP47(l));

  // Default to English if nothing valid was detected
  const finalLanguageCodes: string[] =
    languageCodes.length > 0 ? languageCodes : ["en"];

  // ── humor_markers ─────────────────────────────────────────────────────────
  const rawHumor = Array.isArray(parsed.humor_markers)
    ? parsed.humor_markers
    : [];
  const humorMarkers: HumorMarker[] = rawHumor
    .map((h) => (typeof h === "string" ? h.toLowerCase().trim() : ""))
    .filter((h): h is HumorMarker =>
      VALID_HUMOR_MARKERS.includes(h as HumorMarker)
    );

  // Default to none_detected if nothing valid was extracted
  const finalHumorMarkers: HumorMarker[] =
    humorMarkers.length > 0 ? humorMarkers : ["none_detected"];

  // ── directness_score ──────────────────────────────────────────────────────
  let directnessScore = 0.5; // default: neutral
  if (typeof parsed.directness_score === "number") {
    directnessScore = clamp(parsed.directness_score, 0.0, 1.0);
  } else if (typeof parsed.directness_score === "string") {
    const asNum = parseFloat(parsed.directness_score);
    if (!isNaN(asNum)) {
      directnessScore = clamp(asNum, 0.0, 1.0);
    }
  }
  // Round to 2 decimal places for consistency
  directnessScore = Math.round(directnessScore * 100) / 100;

  return {
    formality_level: formalityLevel,
    verbosity: verbosity,
    preferred_formats: finalFormats,
    vocabulary_complexity: vocabularyComplexity,
    language_codes: finalLanguageCodes,
    humor_markers: finalHumorMarkers,
    directness_score: directnessScore,
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Clamps a number between min and max (inclusive).
 */
function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Basic BCP-47 language code validation.
 * Accepts codes like "en", "en-US", "zh-Hant-TW", "pt-BR", etc.
 * This is a permissive check — it validates format, not the IANA registry.
 */
function isValidBCP47(code: string): boolean {
  // BCP-47: subtags separated by hyphens, each subtag is 1–8 alphanumeric chars
  // Primary language subtag: 2–3 alpha chars (ISO 639), or 4+ for private use
  const bcp47Pattern =
    /^[a-zA-Z]{2,8}(-[a-zA-Z0-9]{1,8})*(-x(-[a-zA-Z0-9]{1,8})+)?$/;
  return bcp47Pattern.test(code.trim());
}

// ─── Re-exports for convenience ───────────────────────────────────────────────

export type { RawCommunicationResponse };

// ─── Enriched Extraction ──────────────────────────────────────────────────────

import type { EnrichedCommunicationProfile, AnnotatedValue } from '../types/enriched-profile';

const ENRICHED_COMM_SYSTEM_PROMPT = `You are an expert linguist and communication analyst. Analyze conversation signals and extract a communication profile with explanations.

For every field, provide an AnnotatedValue:
- value: the label or score
- confidence: 0.0-1.0
- evidence: up to 3 conversation snippets (max 50 words each)
- explanation: Plain English explanation. For example: "Your communication is informal — you use contractions, casual language, and rarely use formal greetings"
- inferred: true (communication style is always inferred from patterns)
- mention_count: conversations that contributed

ALSO extract behavioral_insights — specific patterns in how the user communicates with AI:
- Examples: "Prefers code examples over theoretical explanations", "Asks for step-by-step breakdowns", "Frequently requests alternatives", "Tends to iterate on responses"

Output JSON:
{
  "formality_level": { "value": "informal", "explanation": "You write casually — contractions, slang, and no formal greetings", ... },
  "verbosity": { "value": "balanced", ... },
  "preferred_formats": { "value": ["code_blocks", "bullet_points"], ... },
  "vocabulary_complexity": { "value": "advanced", ... },
  "language_codes": { "value": ["en"], ... },
  "humor_markers": { "value": ["dry_wit"], ... },
  "directness_score": { "value": 0.8, "explanation": "You're very direct — you state requirements clearly and rarely hedge", ... },
  "behavioral_insights": [
    { "value": "Prefers code examples over theoretical explanations", "confidence": 0.85, "evidence": ["Can you show me an example?", "Just show me the code"], "explanation": "In 73% of technical conversations, you ask for code before prose", "inferred": true, "mention_count": 15 }
  ]
}

Rules: Output ONLY valid JSON. Explanations address the user directly.`;

const ENRICHED_COMM_USER_PROMPT = `Analyze these conversation signals and extract an enriched communication profile with behavioral insights.

Conversation signals:
---
{SIGNAL_CHUNKS}
---

Return enriched JSON with explanations. Focus on the HUMAN's messages only.`;

export function buildEnrichedPrompt(signalChunks: string[]): ChatCompletionMessageParam[] {
  const combined = signalChunks.map((chunk, idx) => `--- Excerpt ${idx + 1} ---\n${chunk}`).join("\n\n");
  return [
    { role: "system", content: ENRICHED_COMM_SYSTEM_PROMPT },
    { role: "user", content: ENRICHED_COMM_USER_PROMPT.replace("{SIGNAL_CHUNKS}", combined) },
  ];
}

export function parseEnrichedResponse(raw: string): EnrichedCommunicationProfile {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const flat = parseResponse(raw);
    return wrapFlatComm(flat);
  }

  function toAnnotated<T>(val: unknown, fallback: T): AnnotatedValue<T> {
    if (val && typeof val === 'object' && 'value' in (val as any)) {
      const a = val as any;
      return {
        value: a.value ?? fallback,
        confidence: typeof a.confidence === 'number' ? clamp(a.confidence, 0, 1) : 0.5,
        evidence: Array.isArray(a.evidence) ? a.evidence.filter((e: any) => typeof e === 'string').slice(0, 3) : [],
        explanation: typeof a.explanation === 'string' ? a.explanation : '',
        inferred: typeof a.inferred === 'boolean' ? a.inferred : true,
        mention_count: typeof a.mention_count === 'number' ? a.mention_count : 1,
      };
    }
    return { value: fallback, confidence: 0.5, evidence: [], explanation: '', inferred: true, mention_count: 1 };
  }

  const insights = Array.isArray(parsed.behavioral_insights)
    ? parsed.behavioral_insights.map((item: any) => toAnnotated(item, typeof item === 'string' ? item : item?.value ?? ''))
    : [];

  return {
    formality_level: toAnnotated(parsed.formality_level, 'neutral'),
    verbosity: toAnnotated(parsed.verbosity, 'balanced'),
    preferred_formats: toAnnotated(parsed.preferred_formats, ['prose']),
    vocabulary_complexity: toAnnotated(parsed.vocabulary_complexity, 'intermediate'),
    language_codes: toAnnotated(parsed.language_codes, ['en']),
    humor_markers: toAnnotated(parsed.humor_markers, ['none_detected']),
    directness_score: toAnnotated(parsed.directness_score, 0.5),
    behavioral_insights: insights,
  };
}

function wrapFlatComm(flat: CommunicationProfile): EnrichedCommunicationProfile {
  function wrapVal<T>(val: T): AnnotatedValue<T> {
    return { value: val, confidence: 0.5, evidence: [], explanation: '', inferred: true, mention_count: 1 };
  }
  return {
    formality_level: wrapVal(flat.formality_level),
    verbosity: wrapVal(flat.verbosity),
    preferred_formats: wrapVal(flat.preferred_formats as string[]),
    vocabulary_complexity: wrapVal(flat.vocabulary_complexity),
    language_codes: wrapVal(flat.language_codes),
    humor_markers: wrapVal(flat.humor_markers as string[]),
    directness_score: wrapVal(flat.directness_score),
    behavioral_insights: [],
  };
}