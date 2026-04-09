import { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import { ReasoningStyle } from "../nlp-extractor";

const SYSTEM_PROMPT = `You are an expert cognitive psychologist and behavioral analyst specializing in extracting reasoning patterns from conversational data.

Your task is to analyze conversation signals from a ChatGPT export and extract the user's reasoning style profile across multiple cognitive dimensions.

You MUST respond with a valid JSON object matching EXACTLY this structure:
{
  "primary_style": "<one of: deductive|inductive|abductive|analogical>",
  "cognitive_biases": ["<bias name>", ...],
  "decision_making_speed": <number between 0.0 and 1.0>,
  "risk_tolerance": <number between 0.0 and 1.0>,
  "abstraction_level": <number between 0.0 and 1.0>,
  "evidence_weighting": {
    "empirical": <number between 0.0 and 1.0>,
    "anecdotal": <number between 0.0 and 1.0>,
    "authoritative": <number between 0.0 and 1.0>,
    "intuitive": <number between 0.0 and 1.0>
  },
  "systematic_thinking_score": <number between 0.0 and 1.0>,
  "creativity_index": <number between 0.0 and 1.0>,
  "confidence_calibration": <number between 0.0 and 1.0>
}

Field definitions:
- primary_style: The dominant reasoning pattern observed across conversations
  - deductive: Draws specific conclusions from general principles/rules
  - inductive: Forms general conclusions from specific observations
  - abductive: Infers the most likely explanation from incomplete information
  - analogical: Reasons by drawing parallels to known situations
- cognitive_biases: Array of observed cognitive biases (e.g., "confirmation_bias", "availability_heuristic", "anchoring", "dunning_kruger", "sunk_cost_fallacy", "optimism_bias"). Return empty array if none clearly observed.
- decision_making_speed: 0.0 = very deliberate/slow, 1.0 = very fast/impulsive
- risk_tolerance: 0.0 = highly risk-averse, 1.0 = highly risk-seeking
- abstraction_level: 0.0 = very concrete/literal thinking, 1.0 = highly abstract/conceptual
- evidence_weighting: How much the user relies on each type of evidence (must sum to approximately 1.0)
  - empirical: Data, statistics, experiments
  - anecdotal: Personal stories, examples
  - authoritative: Expert opinions, citations
  - intuitive: Gut feelings, intuition
- systematic_thinking_score: 0.0 = scattered/associative, 1.0 = highly structured/methodical
- creativity_index: 0.0 = conventional/by-the-book, 1.0 = highly creative/novel approaches
- confidence_calibration: 0.0 = poorly calibrated (over/under confident), 1.0 = well-calibrated

Be conservative and evidence-based. Only assert values you can reasonably infer from the signals. If evidence is sparse for a field, use 0.5 as a neutral default.`;

const USER_PROMPT_TEMPLATE = `Analyze the following conversation signals extracted from a user's ChatGPT export and extract their reasoning style profile.

CONVERSATION SIGNALS:
---
{SIGNAL_CHUNKS}
---

Based on these signals, identify:
1. How the user structures their questions and arguments
2. Whether they reason from principles (deductive) or observations (inductive)
3. How quickly they make decisions vs. deliberate
4. Their tolerance for uncertainty and risk
5. Whether they prefer abstract concepts or concrete examples
6. What types of evidence they find most compelling
7. Any observable cognitive biases in their thinking patterns
8. How systematic vs. associative their thinking appears
9. How creative or conventional their problem-solving approaches are
10. How well-calibrated their confidence appears to be

Return ONLY the JSON object with no additional text, markdown formatting, or explanation.`;

export function buildPrompt(signalChunks: string[]): ChatCompletionMessageParam[] {
  const combinedSignals = signalChunks
    .map((chunk, index) => `[Chunk ${index + 1}/${signalChunks.length}]\n${chunk}`)
    .join("\n\n---\n\n");

  const userContent = USER_PROMPT_TEMPLATE.replace("{SIGNAL_CHUNKS}", combinedSignals);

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

export function parseResponse(raw: string): ReasoningStyle {
  let parsed: Record<string, unknown>;

  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Failed to parse reasoning style response as JSON: ${error instanceof Error ? error.message : String(error)}\nRaw response: ${raw.substring(0, 500)}`);
  }

  // Validate and normalize primary_style
  const validPrimaryStyles = ["deductive", "inductive", "abductive", "analogical"] as const;
  type PrimaryStyle = typeof validPrimaryStyles[number];

  const rawPrimaryStyle = (parsed.primary_style as string)?.toLowerCase()?.trim();
  if (!rawPrimaryStyle || !validPrimaryStyles.includes(rawPrimaryStyle as PrimaryStyle)) {
    throw new Error(
      `Invalid primary_style: "${parsed.primary_style}". Must be one of: ${validPrimaryStyles.join(", ")}`
    );
  }
  const primary_style = rawPrimaryStyle as PrimaryStyle;

  // Validate and normalize cognitive_biases
  const rawBiases = parsed.cognitive_biases;
  if (!Array.isArray(rawBiases)) {
    throw new Error(`cognitive_biases must be an array, got: ${typeof rawBiases}`);
  }
  const cognitive_biases: string[] = rawBiases
    .filter((b) => typeof b === "string" && b.trim().length > 0)
    .map((b) => (b as string).trim().toLowerCase().replace(/\s+/g, "_"));

  // Helper to validate a 0–1 numeric field
  function validateScore(value: unknown, fieldName: string, defaultValue = 0.5): number {
    if (value === null || value === undefined) {
      return defaultValue;
    }
    const num = typeof value === "string" ? parseFloat(value) : Number(value);
    if (isNaN(num)) {
      throw new Error(`${fieldName} must be a number, got: ${value}`);
    }
    if (num < 0 || num > 1) {
      // Clamp instead of throwing, with a warning
      return Math.max(0, Math.min(1, num));
    }
    return num;
  }

  const decision_making_speed = validateScore(parsed.decision_making_speed, "decision_making_speed");
  const risk_tolerance = validateScore(parsed.risk_tolerance, "risk_tolerance");
  const abstraction_level = validateScore(parsed.abstraction_level, "abstraction_level");
  const systematic_thinking_score = validateScore(parsed.systematic_thinking_score, "systematic_thinking_score");
  const creativity_index = validateScore(parsed.creativity_index, "creativity_index");
  const confidence_calibration = validateScore(parsed.confidence_calibration, "confidence_calibration");

  // Validate evidence_weighting
  const rawEvidenceWeighting = parsed.evidence_weighting as Record<string, unknown> | undefined;

  let evidence_weighting: ReasoningStyle["evidence_weighting"];

  if (!rawEvidenceWeighting || typeof rawEvidenceWeighting !== "object") {
    // Provide a neutral default if missing
    evidence_weighting = {
      empirical: 0.25,
      anecdotal: 0.25,
      authoritative: 0.25,
      intuitive: 0.25,
    };
  } else {
    const empirical = validateScore(rawEvidenceWeighting.empirical, "evidence_weighting.empirical", 0.25);
    const anecdotal = validateScore(rawEvidenceWeighting.anecdotal, "evidence_weighting.anecdotal", 0.25);
    const authoritative = validateScore(rawEvidenceWeighting.authoritative, "evidence_weighting.authoritative", 0.25);
    const intuitive = validateScore(rawEvidenceWeighting.intuitive, "evidence_weighting.intuitive", 0.25);

    // Normalize to sum to 1.0
    const total = empirical + anecdotal + authoritative + intuitive;
    if (total === 0) {
      evidence_weighting = {
        empirical: 0.25,
        anecdotal: 0.25,
        authoritative: 0.25,
        intuitive: 0.25,
      };
    } else {
      evidence_weighting = {
        empirical: empirical / total,
        anecdotal: anecdotal / total,
        authoritative: authoritative / total,
        intuitive: intuitive / total,
      };
    }
  }

  const result: ReasoningStyle = {
    primary_style,
    cognitive_biases,
    decision_making_speed,
    risk_tolerance,
    abstraction_level,
    evidence_weighting,
    systematic_thinking_score,
    creativity_index,
    confidence_calibration,
  };

  return result;
}

// ─── Enriched Extraction ──────────────────────────────────────────────────────

import type { EnrichedReasoningStyle, AnnotatedValue } from '../types/enriched-profile';

const ENRICHED_REASONING_SYSTEM_PROMPT = `You are an expert cognitive psychologist. Analyze conversation signals and extract the user's reasoning style with explanations.

For EVERY field, provide an AnnotatedValue with:
- value: the score or label
- confidence: 0.0-1.0
- evidence: up to 3 conversation snippets (max 50 words each)
- explanation: 1-2 sentences explaining what this score means in plain English. For numerical scores, contextualize them (e.g., "Your risk tolerance of 0.72 is moderately high — you often explore experimental approaches before they're proven stable")
- inferred: true (reasoning traits are always inferred from patterns)
- mention_count: how many conversations contributed to this assessment

ALSO extract Big Five personality traits:
- openness: 0-1 (curiosity, creativity, openness to new experiences)
- conscientiousness: 0-1 (organization, dependability, self-discipline)
- extraversion: 0-1 (sociability, assertiveness, positive emotions)
- agreeableness: 0-1 (cooperation, trust, empathy)
- neuroticism: 0-1 (emotional instability, anxiety, moodiness)

Output JSON matching this schema:
{
  "primary_style": { "value": "deductive|inductive|abductive|analogical", "confidence": 0.8, "evidence": [...], "explanation": "...", "inferred": true, "mention_count": 20 },
  "cognitive_biases": { "value": ["bias1", "bias2"], ... },
  "decision_making_speed": { "value": 0.6, ... },
  "risk_tolerance": { "value": 0.7, "explanation": "Your risk tolerance is moderately high — you frequently try cutting-edge tools and experimental approaches", ... },
  "abstraction_level": { "value": 0.8, ... },
  "systematic_thinking_score": { "value": 0.7, ... },
  "creativity_index": { "value": 0.6, ... },
  "confidence_calibration": { "value": 0.8, ... },
  "personality_traits": {
    "openness": { "value": 0.85, "explanation": "Very high openness — you consistently explore new technologies, ask creative what-if questions, and embrace unconventional solutions", ... },
    "conscientiousness": { "value": 0.7, ... },
    "extraversion": { "value": 0.5, ... },
    "agreeableness": { "value": 0.6, ... },
    "neuroticism": { "value": 0.3, ... }
  }
}

Rules: Output ONLY valid JSON. All explanations should be conversational and address the user directly ("you", "your").`;

const ENRICHED_REASONING_USER_PROMPT = `Analyze these conversation signals and extract an enriched reasoning style profile with Big Five personality traits.

CONVERSATION SIGNALS:
---
{SIGNAL_CHUNKS}
---

Return the enriched JSON. Every value must include confidence, evidence, explanation, inferred flag, and mention_count. Make explanations human-readable and conversational.`;

export function buildEnrichedPrompt(signalChunks: string[]): ChatCompletionMessageParam[] {
  const combined = signalChunks.map((chunk, i) => `[Chunk ${i + 1}]\n${chunk}`).join("\n\n---\n\n");
  return [
    { role: "system", content: ENRICHED_REASONING_SYSTEM_PROMPT },
    { role: "user", content: ENRICHED_REASONING_USER_PROMPT.replace("{SIGNAL_CHUNKS}", combined) },
  ];
}

export function parseEnrichedResponse(raw: string): EnrichedReasoningStyle {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const flat = parseResponse(raw);
    return wrapFlatReasoning(flat);
  }

  function toAnnotated<T>(val: unknown, fallback: T): AnnotatedValue<T> {
    if (val && typeof val === 'object' && 'value' in (val as any)) {
      const a = val as any;
      return {
        value: a.value ?? fallback,
        confidence: typeof a.confidence === 'number' ? Math.max(0, Math.min(1, a.confidence)) : 0.5,
        evidence: Array.isArray(a.evidence) ? a.evidence.filter((e: any) => typeof e === 'string').slice(0, 3) : [],
        explanation: typeof a.explanation === 'string' ? a.explanation : '',
        inferred: typeof a.inferred === 'boolean' ? a.inferred : true,
        mention_count: typeof a.mention_count === 'number' ? a.mention_count : 1,
      };
    }
    return { value: fallback, confidence: 0.5, evidence: [], explanation: '', inferred: true, mention_count: 1 };
  }

  const traits = parsed.personality_traits as Record<string, unknown> | undefined;

  return {
    primary_style: toAnnotated(parsed.primary_style, 'inductive'),
    cognitive_biases: toAnnotated(parsed.cognitive_biases, []),
    decision_making_speed: toAnnotated(parsed.decision_making_speed, 0.5),
    risk_tolerance: toAnnotated(parsed.risk_tolerance, 0.5),
    abstraction_level: toAnnotated(parsed.abstraction_level, 0.5),
    systematic_thinking_score: toAnnotated(parsed.systematic_thinking_score, 0.5),
    creativity_index: toAnnotated(parsed.creativity_index, 0.5),
    confidence_calibration: toAnnotated(parsed.confidence_calibration, 0.5),
    personality_traits: {
      openness: toAnnotated(traits?.openness, 0.5),
      conscientiousness: toAnnotated(traits?.conscientiousness, 0.5),
      extraversion: toAnnotated(traits?.extraversion, 0.5),
      agreeableness: toAnnotated(traits?.agreeableness, 0.5),
      neuroticism: toAnnotated(traits?.neuroticism, 0.5),
    },
  };
}

function wrapFlatReasoning(flat: ReasoningStyle): EnrichedReasoningStyle {
  function wrapVal<T>(val: T): AnnotatedValue<T> {
    return { value: val, confidence: 0.5, evidence: [], explanation: '', inferred: true, mention_count: 1 };
  }
  return {
    primary_style: wrapVal(flat.primary_style),
    cognitive_biases: wrapVal(flat.cognitive_biases),
    decision_making_speed: wrapVal(flat.decision_making_speed),
    risk_tolerance: wrapVal(flat.risk_tolerance),
    abstraction_level: wrapVal(flat.abstraction_level),
    systematic_thinking_score: wrapVal(flat.systematic_thinking_score),
    creativity_index: wrapVal(flat.creativity_index),
    confidence_calibration: wrapVal(flat.confidence_calibration),
    personality_traits: {
      openness: wrapVal(0.5),
      conscientiousness: wrapVal(0.5),
      extraversion: wrapVal(0.5),
      agreeableness: wrapVal(0.5),
      neuroticism: wrapVal(0.5),
    },
  };
}