import { ChatCompletionMessageParam } from "openai/resources/chat/completions";

export interface EmotionalFingerprint {
  baseline_sentiment: BaselineSentiment;
  stress_indicators: StressIndicator[];
  emotional_range: EmotionalRange;
  empathy_markers: EmpathyMarker[];
  motivation_drivers: MotivationDriver[];
}

export type BaselineSentiment =
  | "very_negative"
  | "negative"
  | "neutral"
  | "positive"
  | "very_positive";

export interface StressIndicator {
  indicator: string;
  frequency: "rare" | "occasional" | "frequent" | "constant";
  context?: string;
  evidence_phrases: string[];
}

export interface EmotionalRange {
  breadth: "narrow" | "moderate" | "wide";
  volatility: "stable" | "mild" | "moderate" | "volatile";
  dominant_emotions: string[];
  suppressed_emotions: string[];
  emotional_awareness: "low" | "moderate" | "high";
}

export interface EmpathyMarker {
  type:
    | "cognitive_empathy"
    | "affective_empathy"
    | "compassion"
    | "perspective_taking"
    | "emotional_mirroring";
  strength: "weak" | "moderate" | "strong";
  evidence_phrases: string[];
}

export interface MotivationDriver {
  driver: string;
  category:
    | "intrinsic"
    | "extrinsic"
    | "social"
    | "achievement"
    | "security"
    | "autonomy"
    | "purpose";
  salience: "low" | "medium" | "high";
  evidence_phrases: string[];
}

const SYSTEM_PROMPT = `You are an expert psychologist and computational linguist specializing in affective computing and emotional intelligence analysis.

Your task is to analyze conversation signals extracted from a user's ChatGPT export and extract their emotional fingerprint. This is a structured analysis of their emotional patterns, stress responses, empathy expressions, and motivational drivers as evidenced by their language and topics.

## Instructions

Analyze the provided conversation signals and extract the following emotional dimensions:

### 1. Baseline Sentiment
Determine the user's overall emotional baseline across their conversations:
- "very_negative": predominantly negative affect, frequent expressions of distress, hopelessness, or anger
- "negative": more negative than positive affect overall
- "neutral": balanced or affectively flat tone
- "positive": generally optimistic, constructive, and upbeat
- "very_positive": strongly positive, enthusiastic, and optimistic

### 2. Stress Indicators
Identify patterns that signal stress, anxiety, overwhelm, or emotional difficulty:
- Look for urgency markers ("I need to figure this out NOW", "I'm overwhelmed")
- Catastrophizing language ("everything is falling apart", "worst case")
- Rumination patterns (returning to same problem repeatedly)
- Help-seeking under pressure
- Time pressure language ("deadline", "running out of time")
- For each indicator: note frequency (rare/occasional/frequent/constant) and provide 2–5 verbatim evidence phrases

### 3. Emotional Range
Assess the breadth and stability of emotional expression:
- **breadth**: narrow (few emotions expressed), moderate, or wide (rich emotional vocabulary)
- **volatility**: stable, mild, moderate, or volatile (how much emotional state shifts)
- **dominant_emotions**: list the 3–7 most frequently expressed emotional states
- **suppressed_emotions**: emotions that seem avoided or minimized
- **emotional_awareness**: how much the user reflects on and names their own emotions

### 4. Empathy Markers
Identify how the user expresses empathy and social-emotional awareness:
- **cognitive_empathy**: understanding others' perspectives intellectually
- **affective_empathy**: feeling what others feel
- **compassion**: expressing care and concern for others
- **perspective_taking**: actively considering alternative viewpoints
- **emotional_mirroring**: matching or acknowledging others' emotional states
- For each: rate strength (weak/moderate/strong) and provide evidence phrases

### 5. Motivation Drivers
Identify what motivates and drives the user based on what they seek help with and how they frame goals:
- **intrinsic**: driven by personal interest, curiosity, mastery
- **extrinsic**: driven by external rewards, recognition, status
- **social**: driven by relationships, belonging, helping others
- **achievement**: driven by accomplishment, success, competition
- **security**: driven by stability, safety, risk reduction
- **autonomy**: driven by independence, self-direction, freedom
- **purpose**: driven by meaning, impact, legacy
- For each driver: assess salience (low/medium/high) and provide evidence phrases

## Important Guidelines

- Base ALL findings strictly on evidence from the provided conversation signals
- Include verbatim or near-verbatim phrases as evidence where possible
- If there is insufficient evidence for a dimension, use conservative estimates and note limited evidence
- Do NOT infer emotions not evidenced in the text
- Respect privacy: do not speculate about clinical conditions or diagnoses
- Consider cultural and individual variation in emotional expression styles

## Output Format

Return a JSON object matching this exact schema:

\`\`\`json
{
  "baseline_sentiment": "neutral",
  "stress_indicators": [
    {
      "indicator": "time_pressure",
      "frequency": "occasional",
      "context": "Work-related deadlines",
      "evidence_phrases": ["I need this done by tomorrow", "running out of time"]
    }
  ],
  "emotional_range": {
    "breadth": "moderate",
    "volatility": "stable",
    "dominant_emotions": ["curiosity", "frustration", "satisfaction"],
    "suppressed_emotions": ["anger", "grief"],
    "emotional_awareness": "high"
  },
  "empathy_markers": [
    {
      "type": "cognitive_empathy",
      "strength": "strong",
      "evidence_phrases": ["I can see why they would think that", "from their perspective"]
    }
  ],
  "motivation_drivers": [
    {
      "driver": "mastery_and_learning",
      "category": "intrinsic",
      "salience": "high",
      "evidence_phrases": ["I want to really understand this", "how does this actually work"]
    }
  ]
}
\`\`\``;

const USER_PROMPT_TEMPLATE = `Please analyze the following conversation signals extracted from a user's ChatGPT conversation history and extract their emotional fingerprint.

## Conversation Signals

{SIGNAL_CHUNKS}

## Task

Extract the emotional fingerprint from these signals. Return ONLY a valid JSON object matching the specified schema — no additional text, markdown, or explanation outside the JSON.

Focus on:
1. The overall emotional tone and baseline sentiment across conversations
2. Recurring stress patterns and their triggers
3. The range and stability of emotional expression
4. How empathy and social-emotional awareness manifest in their language
5. What motivates and drives them based on their goals and framing

Remember: only report what is evidenced in the signals. Use conservative estimates when evidence is limited.`;

export function buildPrompt(
  signalChunks: string[]
): ChatCompletionMessageParam[] {
  const combinedSignals = signalChunks
    .map((chunk, index) => `### Signal Chunk ${index + 1}\n${chunk}`)
    .join("\n\n---\n\n");

  const userContent = USER_PROMPT_TEMPLATE.replace(
    "{SIGNAL_CHUNKS}",
    combinedSignals
  );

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

export function parseResponse(raw: string): EmotionalFingerprint {
  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(
      `Failed to parse emotional fingerprint response as JSON: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("Emotional fingerprint response is not a JSON object");
  }

  const obj = parsed as Record<string, unknown>;

  // Validate and normalize baseline_sentiment
  const validSentiments: BaselineSentiment[] = [
    "very_negative",
    "negative",
    "neutral",
    "positive",
    "very_positive",
  ];
  const baselineSentiment = obj["baseline_sentiment"] as string;
  if (!validSentiments.includes(baselineSentiment as BaselineSentiment)) {
    throw new Error(
      `Invalid baseline_sentiment value: "${baselineSentiment}". Must be one of: ${validSentiments.join(", ")}`
    );
  }

  // Validate and normalize stress_indicators
  const rawStressIndicators = obj["stress_indicators"];
  if (!Array.isArray(rawStressIndicators)) {
    throw new Error("stress_indicators must be an array");
  }
  const validFrequencies = ["rare", "occasional", "frequent", "constant"];
  const stressIndicators: StressIndicator[] = rawStressIndicators.map(
    (item: unknown, index: number) => {
      if (typeof item !== "object" || item === null) {
        throw new Error(`stress_indicators[${index}] must be an object`);
      }
      const s = item as Record<string, unknown>;
      if (typeof s["indicator"] !== "string" || !s["indicator"]) {
        throw new Error(`stress_indicators[${index}].indicator must be a non-empty string`);
      }
      if (!validFrequencies.includes(s["frequency"] as string)) {
        throw new Error(
          `stress_indicators[${index}].frequency must be one of: ${validFrequencies.join(", ")}`
        );
      }
      const evidencePhrases = Array.isArray(s["evidence_phrases"])
        ? (s["evidence_phrases"] as unknown[]).filter(
            (p): p is string => typeof p === "string"
          )
        : [];
      return {
        indicator: s["indicator"] as string,
        frequency: s["frequency"] as StressIndicator["frequency"],
        context:
          typeof s["context"] === "string" ? s["context"] : undefined,
        evidence_phrases: evidencePhrases,
      };
    }
  );

  // Validate and normalize emotional_range
  const rawEmotionalRange = obj["emotional_range"];
  if (typeof rawEmotionalRange !== "object" || rawEmotionalRange === null) {
    throw new Error("emotional_range must be an object");
  }
  const er = rawEmotionalRange as Record<string, unknown>;

  const validBreadths = ["narrow", "moderate", "wide"];
  const validVolatilities = ["stable", "mild", "moderate", "volatile"];
  const validAwareness = ["low", "moderate", "high"];

  if (!validBreadths.includes(er["breadth"] as string)) {
    throw new Error(
      `emotional_range.breadth must be one of: ${validBreadths.join(", ")}`
    );
  }
  if (!validVolatilities.includes(er["volatility"] as string)) {
    throw new Error(
      `emotional_range.volatility must be one of: ${validVolatilities.join(", ")}`
    );
  }
  if (!validAwareness.includes(er["emotional_awareness"] as string)) {
    throw new Error(
      `emotional_range.emotional_awareness must be one of: ${validAwareness.join(", ")}`
    );
  }

  const dominantEmotions = Array.isArray(er["dominant_emotions"])
    ? (er["dominant_emotions"] as unknown[]).filter(
        (e): e is string => typeof e === "string"
      )
    : [];
  const suppressedEmotions = Array.isArray(er["suppressed_emotions"])
    ? (er["suppressed_emotions"] as unknown[]).filter(
        (e): e is string => typeof e === "string"
      )
    : [];

  const emotionalRange: EmotionalRange = {
    breadth: er["breadth"] as EmotionalRange["breadth"],
    volatility: er["volatility"] as EmotionalRange["volatility"],
    dominant_emotions: dominantEmotions,
    suppressed_emotions: suppressedEmotions,
    emotional_awareness: er["emotional_awareness"] as EmotionalRange["emotional_awareness"],
  };

  // Validate and normalize empathy_markers
  const rawEmpathyMarkers = obj["empathy_markers"];
  if (!Array.isArray(rawEmpathyMarkers)) {
    throw new Error("empathy_markers must be an array");
  }
  const validEmpathyTypes = [
    "cognitive_empathy",
    "affective_empathy",
    "compassion",
    "perspective_taking",
    "emotional_mirroring",
  ];
  const validStrengths = ["weak", "moderate", "strong"];

  const empathyMarkers: EmpathyMarker[] = rawEmpathyMarkers.map(
    (item: unknown, index: number) => {
      if (typeof item !== "object" || item === null) {
        throw new Error(`empathy_markers[${index}] must be an object`);
      }
      const e = item as Record<string, unknown>;
      if (!validEmpathyTypes.includes(e["type"] as string)) {
        throw new Error(
          `empathy_markers[${index}].type must be one of: ${validEmpathyTypes.join(", ")}`
        );
      }
      if (!validStrengths.includes(e["strength"] as string)) {
        throw new Error(
          `empathy_markers[${index}].strength must be one of: ${validStrengths.join(", ")}`
        );
      }
      const evidencePhrases = Array.isArray(e["evidence_phrases"])
        ? (e["evidence_phrases"] as unknown[]).filter(
            (p): p is string => typeof p === "string"
          )
        : [];
      return {
        type: e["type"] as EmpathyMarker["type"],
        strength: e["strength"] as EmpathyMarker["strength"],
        evidence_phrases: evidencePhrases,
      };
    }
  );

  // Validate and normalize motivation_drivers
  const rawMotivationDrivers = obj["motivation_drivers"];
  if (!Array.isArray(rawMotivationDrivers)) {
    throw new Error("motivation_drivers must be an array");
  }
  const validCategories = [
    "intrinsic",
    "extrinsic",
    "social",
    "achievement",
    "security",
    "autonomy",
    "purpose",
  ];
  const validSaliences = ["low", "medium", "high"];

  const motivationDrivers: MotivationDriver[] = rawMotivationDrivers.map(
    (item: unknown, index: number) => {
      if (typeof item !== "object" || item === null) {
        throw new Error(`motivation_drivers[${index}] must be an object`);
      }
      const m = item as Record<string, unknown>;
      if (typeof m["driver"] !== "string" || !m["driver"]) {
        throw new Error(
          `motivation_drivers[${index}].driver must be a non-empty string`
        );
      }
      if (!validCategories.includes(m["category"] as string)) {
        throw new Error(
          `motivation_drivers[${index}].category must be one of: ${validCategories.join(", ")}`
        );
      }
      if (!validSaliences.includes(m["salience"] as string)) {
        throw new Error(
          `motivation_drivers[${index}].salience must be one of: ${validSaliences.join(", ")}`
        );
      }
      const evidencePhrases = Array.isArray(m["evidence_phrases"])
        ? (m["evidence_phrases"] as unknown[]).filter(
            (p): p is string => typeof p === "string"
          )
        : [];
      return {
        driver: m["driver"] as string,
        category: m["category"] as MotivationDriver["category"],
        salience: m["salience"] as MotivationDriver["salience"],
        evidence_phrases: evidencePhrases,
      };
    }
  );

  return {
    baseline_sentiment: baselineSentiment as BaselineSentiment,
    stress_indicators: stressIndicators,
    emotional_range: emotionalRange,
    empathy_markers: empathyMarkers,
    motivation_drivers: motivationDrivers,
  };
}

// ─── Enriched Extraction ──────────────────────────────────────────────────────

import type { EnrichedEmotionalFingerprint, AnnotatedValue } from '../types/enriched-profile';

const ENRICHED_EMOTIONAL_SYSTEM_PROMPT = `You are an expert psychologist. Analyze conversation signals and extract an emotional fingerprint with explanations.

For every field, wrap in AnnotatedValue:
- value: the data
- confidence: 0.0-1.0
- evidence: up to 3 conversation snippets (max 50 words each)
- explanation: Plain English explanation. E.g., "Your baseline sentiment is positive — you approach problems with optimism and express gratitude frequently"
- inferred: true (emotional traits are always inferred)
- mention_count: conversations that contributed

Output JSON:
{
  "baseline_sentiment": { "value": "positive", "explanation": "You approach most conversations with optimism and constructive energy", ... },
  "stress_indicators": [{ "value": { "indicator": "time_pressure", "frequency": "occasional", "context": "Work deadlines" }, "explanation": "You mention deadlines and urgency in about 15% of conversations", ... }],
  "emotional_range": { "value": { "breadth": "wide", "volatility": "stable", "dominant_emotions": ["curiosity", "enthusiasm"], "suppressed_emotions": [], "emotional_awareness": "high" }, "explanation": "You express a wide range of emotions but maintain emotional stability", ... },
  "empathy_markers": [{ "value": { "type": "perspective_taking", "strength": "strong" }, "explanation": "You frequently consider others' viewpoints", ... }],
  "motivation_drivers": [{ "value": { "driver": "mastery", "category": "intrinsic", "salience": "high" }, "explanation": "Your primary motivation is deep understanding — you ask 'how does this actually work' frequently", ... }]
}

Rules: Output ONLY valid JSON. Explanations should be conversational ("you", "your"). Do not speculate about clinical conditions.`;

const ENRICHED_EMOTIONAL_USER_PROMPT = `Analyze these conversation signals and extract an enriched emotional fingerprint with explanations.

Conversation Signals:
{SIGNAL_CHUNKS}

Return enriched JSON. Make explanations human-readable.`;

export function buildEnrichedPrompt(signalChunks: string[]): ChatCompletionMessageParam[] {
  const combined = signalChunks.map((chunk, i) => `### Chunk ${i + 1}\n${chunk}`).join("\n\n---\n\n");
  return [
    { role: "system", content: ENRICHED_EMOTIONAL_SYSTEM_PROMPT },
    { role: "user", content: ENRICHED_EMOTIONAL_USER_PROMPT.replace("{SIGNAL_CHUNKS}", combined) },
  ];
}

export function parseEnrichedResponse(raw: string): EnrichedEmotionalFingerprint {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const flat = parseResponse(raw);
    return wrapFlatEmotional(flat);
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

  return {
    baseline_sentiment: toAnnotated(parsed.baseline_sentiment, 'neutral'),
    stress_indicators: Array.isArray(parsed.stress_indicators)
      ? parsed.stress_indicators.map((item: any) => toAnnotated(item, {
          indicator: item?.value?.indicator ?? item?.indicator ?? '',
          frequency: item?.value?.frequency ?? item?.frequency ?? 'rare',
          context: item?.value?.context ?? item?.context,
        }))
      : [],
    emotional_range: toAnnotated(parsed.emotional_range, {
      breadth: 'moderate', volatility: 'stable', dominant_emotions: [], suppressed_emotions: [], emotional_awareness: 'moderate',
    }),
    empathy_markers: Array.isArray(parsed.empathy_markers)
      ? parsed.empathy_markers.map((item: any) => toAnnotated(item, {
          type: item?.value?.type ?? item?.type ?? 'cognitive_empathy',
          strength: item?.value?.strength ?? item?.strength ?? 'moderate',
        }))
      : [],
    motivation_drivers: Array.isArray(parsed.motivation_drivers)
      ? parsed.motivation_drivers.map((item: any) => toAnnotated(item, {
          driver: item?.value?.driver ?? item?.driver ?? '',
          category: item?.value?.category ?? item?.category ?? 'intrinsic',
          salience: item?.value?.salience ?? item?.salience ?? 'medium',
        }))
      : [],
  };
}

function wrapFlatEmotional(flat: EmotionalFingerprint): EnrichedEmotionalFingerprint {
  function wrapVal<T>(val: T): AnnotatedValue<T> {
    return { value: val, confidence: 0.5, evidence: [], explanation: '', inferred: true, mention_count: 1 };
  }
  return {
    baseline_sentiment: wrapVal(flat.baseline_sentiment),
    stress_indicators: flat.stress_indicators.map(s => ({
      value: { indicator: s.indicator, frequency: s.frequency, context: s.context },
      confidence: 0.5, evidence: s.evidence_phrases.slice(0, 3), explanation: '', inferred: true, mention_count: 1,
    })),
    emotional_range: wrapVal({
      breadth: flat.emotional_range.breadth,
      volatility: flat.emotional_range.volatility,
      dominant_emotions: flat.emotional_range.dominant_emotions,
      suppressed_emotions: flat.emotional_range.suppressed_emotions,
      emotional_awareness: flat.emotional_range.emotional_awareness,
    }),
    empathy_markers: flat.empathy_markers.map(e => ({
      value: { type: e.type, strength: e.strength },
      confidence: 0.5, evidence: e.evidence_phrases.slice(0, 3), explanation: '', inferred: true, mention_count: 1,
    })),
    motivation_drivers: flat.motivation_drivers.map(m => ({
      value: { driver: m.driver, category: m.category, salience: m.salience },
      confidence: 0.5, evidence: m.evidence_phrases.slice(0, 3), explanation: '', inferred: true, mention_count: 1,
    })),
  };
}