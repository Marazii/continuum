import OpenAI from "openai";
import { createHash } from "crypto";
import Ajv from "ajv";
import addFormats from "ajv-formats";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";

import type { ParsedConversationSignals } from "../parser/chatgpt-parser";
import { buildPrompt as buildFactualPrompt, parseResponse as parseFactualResponse, buildEnrichedPrompt as buildEnrichedFactualPrompt, parseEnrichedResponse as parseEnrichedFactualResponse } from "./prompts/factual";
import { buildPrompt as buildReasoningPrompt, parseResponse as parseReasoningResponse, buildEnrichedPrompt as buildEnrichedReasoningPrompt, parseEnrichedResponse as parseEnrichedReasoningResponse } from "./prompts/reasoning";
import { buildPrompt as buildCommunicationPrompt, parseResponse as parseCommunicationResponse, buildEnrichedPrompt as buildEnrichedCommunicationPrompt, parseEnrichedResponse as parseEnrichedCommunicationResponse } from "./prompts/communication";
import { buildPrompt as buildKnowledgePrompt, parseResponse as parseKnowledgeResponse, buildEnrichedPrompt as buildEnrichedKnowledgePrompt, parseEnrichedResponse as parseEnrichedKnowledgeResponse } from "./prompts/knowledge";
import { buildPrompt as buildEmotionalPrompt, parseResponse as parseEmotionalResponse, buildEnrichedPrompt as buildEnrichedEmotionalPrompt, parseEnrichedResponse as parseEnrichedEmotionalResponse } from "./prompts/emotional";
import type { EnrichedLMEFProfile } from "./types/enriched-profile";

// ---------------------------------------------------------------------------
// LMEF Sub-types (aligned with lmef-v1.json schema)
// ---------------------------------------------------------------------------

export interface FactualProfile {
  name?: string;
  age_range?: string;
  location?: string;
  occupation?: string;
  education_level?: string;
  life_events: string[];
  relationships: Array<{
    type: string;
    description: string;
  }>;
  health_notes: string[];
  financial_indicators: string[];
}

export interface ReasoningStyle {
  primary_style: "deductive" | "inductive" | "abductive" | "analogical";
  cognitive_biases: string[];
  decision_making_speed: "slow" | "moderate" | "fast";
  risk_tolerance: "low" | "moderate" | "high";
  abstraction_level: "concrete" | "mixed" | "abstract";
  evidence_weighting: "anecdotal" | "balanced" | "empirical";
}

export interface CommunicationProfile {
  formality_level: "informal" | "neutral" | "formal";
  verbosity: "terse" | "moderate" | "verbose";
  preferred_formats: string[];
  vocabulary_complexity: "simple" | "moderate" | "complex";
  language_codes: string[];
  humor_markers: string[];
  directness_score: number; // 0–1
}

export interface KnowledgeDomain {
  name: string;
  proficiency: "beginner" | "intermediate" | "advanced" | "expert";
  evidence_phrases: string[];
}

export interface KnowledgeGraph {
  domains: KnowledgeDomain[];
  interests: string[];
  skill_indicators: string[];
}

export interface EmotionalFingerprint {
  baseline_sentiment: "negative" | "neutral" | "positive";
  stress_indicators: string[];
  emotional_range: "narrow" | "moderate" | "wide";
  empathy_markers: string[];
  motivation_drivers: string[];
}

export interface PrivacyMetadata {
  pii_scrubbed: boolean;
  consent_version: string;
  created_at: string;
  source_hash: string;
}

export interface LMEFProfile {
  factual_profile: FactualProfile;
  reasoning_style: ReasoningStyle;
  communication_profile: CommunicationProfile;
  knowledge_graph: KnowledgeGraph;
  emotional_fingerprint: EmotionalFingerprint;
  privacy_metadata: PrivacyMetadata;
  schema_version: "1.0";
  extracted_at: string;
  source: "chatgpt_export";
}

// ---------------------------------------------------------------------------
// Public API types
// ---------------------------------------------------------------------------

export interface ExtractionInput {
  userId: string;
  signals: ParsedConversationSignals;
  existingProfileId?: string;
  jobId: string;
}

export interface ExtractionConfidence {
  factual_profile: number;
  reasoning_style: number;
  communication_profile: number;
  knowledge_graph: number;
  emotional_fingerprint: number;
  overall: number;
}

export interface ExtractionResult {
  profileId: string;
  lmefProfile: LMEFProfile;
  confidence: ExtractionConfidence;
  tokensUsed: number;
  durationMs: number;
}

// ---------------------------------------------------------------------------
// Internal types
// ---------------------------------------------------------------------------

interface LLMResponse {
  content: string;
  tokensUsed: number;
  dimension: keyof Omit<LMEFProfile, "privacy_metadata" | "schema_version" | "extracted_at" | "source">;
  parseSuccess: boolean;
}

interface LLMClient {
  openai: OpenAI;
  model: string;
}

// ---------------------------------------------------------------------------
// LLM client factory
// ---------------------------------------------------------------------------

function createLLMClient(): LLMClient {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY environment variable is not set");
  }
  return {
    openai: new OpenAI({ apiKey }),
    model: process.env.OPENAI_MODEL ?? "gpt-4o",
  };
}

// ---------------------------------------------------------------------------
// Retry helper with exponential backoff
// ---------------------------------------------------------------------------

async function withRetry<T>(
  fn: () => Promise<T>,
  maxAttempts = 3,
  baseDelayMs = 1000
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const isRetryable =
        err instanceof OpenAI.RateLimitError ||
        err instanceof OpenAI.InternalServerError ||
        err instanceof OpenAI.APIConnectionError ||
        (err instanceof OpenAI.APIError && err.status !== undefined && err.status >= 500);

      if (!isRetryable || attempt === maxAttempts) {
        throw err;
      }

      const delay = baseDelayMs * Math.pow(2, attempt - 1);
      console.warn(
        `[nlp-extractor] LLM call failed (attempt ${attempt}/${maxAttempts}), retrying in ${delay}ms:`,
        err instanceof Error ? err.message : err
      );
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}

// ---------------------------------------------------------------------------
// Core LLM caller
// ---------------------------------------------------------------------------

async function callLLM(
  messages: ChatCompletionMessageParam[],
  client: LLMClient
): Promise<{ content: string; tokensUsed: number }> {
  const response = await withRetry(() =>
    client.openai.chat.completions.create({
      model: client.model,
      messages,
      response_format: { type: "json_object" },
      temperature: 0.2,
    })
  );

  const content = response.choices[0]?.message?.content ?? "{}";
  const tokensUsed = response.usage?.total_tokens ?? 0;
  return { content, tokensUsed };
}

// ---------------------------------------------------------------------------
// Signal chunking
// ---------------------------------------------------------------------------

export function chunkSignals(
  signals: ParsedConversationSignals,
  maxTokens = 6000
): string[] {
  // Approximate 4 chars per token
  const charsPerChunk = maxTokens * 4;

  // Flatten signals into a single text corpus
  const parts: string[] = [];

  if (signals.messages && Array.isArray(signals.messages)) {
    for (const msg of signals.messages) {
      if (msg && typeof msg === "object") {
        const role = (msg as Record<string, unknown>).role ?? "unknown";
        const content = (msg as Record<string, unknown>).content ?? "";
        if (typeof content === "string" && content.trim()) {
          parts.push(`[${role}]: ${content.trim()}`);
        }
      }
    }
  }

  // Also include any top-level string fields
  for (const [key, value] of Object.entries(signals)) {
    if (key === "messages") continue;
    if (typeof value === "string" && value.trim()) {
      parts.push(`[${key}]: ${value.trim()}`);
    } else if (Array.isArray(value) && key !== "messages") {
      const joined = value.filter((v) => typeof v === "string").join(" | ");
      if (joined.trim()) {
        parts.push(`[${key}]: ${joined.trim()}`);
      }
    }
  }

  const fullText = parts.join("\n");

  if (fullText.length <= charsPerChunk) {
    return [fullText];
  }

  const chunks: string[] = [];
  let start = 0;
  while (start < fullText.length) {
    chunks.push(fullText.slice(start, start + charsPerChunk));
    start += charsPerChunk;
  }
  return chunks;
}

// ---------------------------------------------------------------------------
// Per-dimension extractors
// ---------------------------------------------------------------------------

async function extractFactualProfile(
  chunks: string[],
  client: LLMClient
): Promise<{ result: FactualProfile; response: LLMResponse }> {
  const messages = buildFactualPrompt(chunks);
  const { content, tokensUsed } = await callLLM(messages, client);

  let result: FactualProfile;
  let parseSuccess = true;
  try {
    result = parseFactualResponse(content);
  } catch (e) {
    console.error("[nlp-extractor] Failed to parse factual profile response:", e);
    parseSuccess = false;
    result = {
      life_events: [],
      relationships: [],
      health_notes: [],
      financial_indicators: [],
    };
  }

  return {
    result,
    response: { content, tokensUsed, dimension: "factual_profile", parseSuccess },
  };
}

async function extractReasoningStyle(
  chunks: string[],
  client: LLMClient
): Promise<{ result: ReasoningStyle; response: LLMResponse }> {
  const messages = buildReasoningPrompt(chunks);
  const { content, tokensUsed } = await callLLM(messages, client);

  let result: ReasoningStyle;
  let parseSuccess = true;
  try {
    result = parseReasoningResponse(content);
  } catch (e) {
    console.error("[nlp-extractor] Failed to parse reasoning style response:", e);
    parseSuccess = false;
    result = {
      primary_style: "inductive",
      cognitive_biases: [],
      decision_making_speed: "moderate",
      risk_tolerance: "moderate",
      abstraction_level: "mixed",
      evidence_weighting: "balanced",
    };
  }

  return {
    result,
    response: { content, tokensUsed, dimension: "reasoning_style", parseSuccess },
  };
}

async function extractCommunicationProfile(
  chunks: string[],
  client: LLMClient
): Promise<{ result: CommunicationProfile; response: LLMResponse }> {
  const messages = buildCommunicationPrompt(chunks);
  const { content, tokensUsed } = await callLLM(messages, client);

  let result: CommunicationProfile;
  let parseSuccess = true;
  try {
    result = parseCommunicationResponse(content);
  } catch (e) {
    console.error("[nlp-extractor] Failed to parse communication profile response:", e);
    parseSuccess = false;
    result = {
      formality_level: "neutral",
      verbosity: "moderate",
      preferred_formats: [],
      vocabulary_complexity: "moderate",
      language_codes: ["en"],
      humor_markers: [],
      directness_score: 0.5,
    };
  }

  return {
    result,
    response: { content, tokensUsed, dimension: "communication_profile", parseSuccess },
  };
}

async function extractKnowledgeGraph(
  chunks: string[],
  client: LLMClient
): Promise<{ result: KnowledgeGraph; response: LLMResponse }> {
  const messages = buildKnowledgePrompt(chunks);
  const { content, tokensUsed } = await callLLM(messages, client);

  let result: KnowledgeGraph;
  let parseSuccess = true;
  try {
    result = parseKnowledgeResponse(content);
  } catch (e) {
    console.error("[nlp-extractor] Failed to parse knowledge graph response:", e);
    parseSuccess = false;
    result = {
      domains: [],
      interests: [],
      skill_indicators: [],
    };
  }

  return {
    result,
    response: { content, tokensUsed, dimension: "knowledge_graph", parseSuccess },
  };
}

async function extractEmotionalFingerprint(
  chunks: string[],
  client: LLMClient
): Promise<{ result: EmotionalFingerprint; response: LLMResponse }> {
  const messages = buildEmotionalPrompt(chunks);
  const { content, tokensUsed } = await callLLM(messages, client);

  let result: EmotionalFingerprint;
  let parseSuccess = true;
  try {
    result = parseEmotionalResponse(content);
  } catch (e) {
    console.error("[nlp-extractor] Failed to parse emotional fingerprint response:", e);
    parseSuccess = false;
    result = {
      baseline_sentiment: "neutral",
      stress_indicators: [],
      emotional_range: "moderate",
      empathy_markers: [],
      motivation_drivers: [],
    };
  }

  return {
    result,
    response: { content, tokensUsed, dimension: "emotional_fingerprint", parseSuccess },
  };
}

// ---------------------------------------------------------------------------
// Schema validation
// ---------------------------------------------------------------------------

let ajvInstance: Ajv | null = null;

function getAjv(): Ajv {
  if (!ajvInstance) {
    ajvInstance = new Ajv({ allErrors: true, strict: false });
    addFormats(ajvInstance);
  }
  return ajvInstance;
}

export function validateAgainstSchema(profile: LMEFProfile): { valid: boolean; errors: string[] } {
  const ajv = getAjv();

  // Inline schema derived from lmef-v1.json spec
  const schema = {
    type: "object",
    required: [
      "factual_profile",
      "reasoning_style",
      "communication_profile",
      "knowledge_graph",
      "emotional_fingerprint",
      "privacy_metadata",
      "schema_version",
      "extracted_at",
      "source",
    ],
    properties: {
      schema_version: { type: "string", enum: ["1.0"] },
      source: { type: "string", enum: ["chatgpt_export"] },
      extracted_at: { type: "string", format: "date-time" },
      factual_profile: {
        type: "object",
        required: ["life_events", "relationships", "health_notes", "financial_indicators"],
        properties: {
          name: { type: "string" },
          age_range: { type: "string" },
          location: { type: "string" },
          occupation: { type: "string" },
          education_level: { type: "string" },
          life_events: { type: "array", items: { type: "string" } },
          relationships: {
            type: "array",
            items: {
              type: "object",
              required: ["type", "description"],
              properties: {
                type: { type: "string" },
                description: { type: "string" },
              },
            },
          },
          health_notes: { type: "array", items: { type: "string" } },
          financial_indicators: { type: "array", items: { type: "string" } },
        },
      },
      reasoning_style: {
        type: "object",
        required: [
          "primary_style",
          "cognitive_biases",
          "decision_making_speed",
          "risk_tolerance",
          "abstraction_level",
          "evidence_weighting",
        ],
        properties: {
          primary_style: {
            type: "string",
            enum: ["deductive", "inductive", "abductive", "analogical"],
          },
          cognitive_biases: { type: "array", items: { type: "string" } },
          decision_making_speed: {
            type: "string",
            enum: ["slow", "moderate", "fast"],
          },
          risk_tolerance: { type: "string", enum: ["low", "moderate", "high"] },
          abstraction_level: {
            type: "string",
            enum: ["concrete", "mixed", "abstract"],
          },
          evidence_weighting: {
            type: "string",
            enum: ["anecdotal", "balanced", "empirical"],
          },
        },
      },
      communication_profile: {
        type: "object",
        required: [
          "formality_level",
          "verbosity",
          "preferred_formats",
          "vocabulary_complexity",
          "language_codes",
          "humor_markers",
          "directness_score",
        ],
        properties: {
          formality_level: {
            type: "string",
            enum: ["informal", "neutral", "formal"],
          },
          verbosity: { type: "string", enum: ["terse", "moderate", "verbose"] },
          preferred_formats: { type: "array", items: { type: "string" } },
          vocabulary_complexity: {
            type: "string",
            enum: ["simple", "moderate", "complex"],
          },
          language_codes: { type: "array", items: { type: "string" } },
          humor_markers: { type: "array", items: { type: "string" } },
          directness_score: { type: "number", minimum: 0, maximum: 1 },
        },
      },
      knowledge_graph: {
        type: "object",
        required: ["domains", "interests", "skill_indicators"],
        properties: {
          domains: {
            type: "array",
            items: {
              type: "object",
              required: ["name", "proficiency", "evidence_phrases"],
              properties: {
                name: { type: "string" },
                proficiency: {
                  type: "string",
                  enum: ["beginner", "intermediate", "advanced", "expert"],
                },
                evidence_phrases: { type: "array", items: { type: "string" } },
              },
            },
          },
          interests: { type: "array", items: { type: "string" } },
          skill_indicators: { type: "array", items: { type: "string" } },
        },
      },
      emotional_fingerprint: {
        type: "object",
        required: [
          "baseline_sentiment",
          "stress_indicators",
          "emotional_range",
          "empathy_markers",
          "motivation_drivers",
        ],
        properties: {
          baseline_sentiment: {
            type: "string",
            enum: ["negative", "neutral", "positive"],
          },
          stress_indicators: { type: "array", items: { type: "string" } },
          emotional_range: {
            type: "string",
            enum: ["narrow", "moderate", "wide"],
          },
          empathy_markers: { type: "array", items: { type: "string" } },
          motivation_drivers: { type: "array", items: { type: "string" } },
        },
      },
      privacy_metadata: {
        type: "object",
        required: ["pii_scrubbed", "consent_version", "created_at", "source_hash"],
        properties: {
          pii_scrubbed: { type: "boolean" },
          consent_version: { type: "string" },
          created_at: { type: "string", format: "date-time" },
          source_hash: { type: "string" },
        },
      },
    },
  };

  const validate = ajv.compile(schema);
  const valid = validate(profile) as boolean;
  const errors = valid
    ? []
    : (validate.errors ?? []).map((e) => `${e.instancePath} ${e.message}`);

  return { valid, errors };
}

// ---------------------------------------------------------------------------
// Confidence computation
// ---------------------------------------------------------------------------

export function computeConfidence(rawResponses: LLMResponse[]): ExtractionConfidence {
  const dimensionScore = (
    dimension: LLMResponse["dimension"]
  ): number => {
    const resp = rawResponses.find((r) => r.dimension === dimension);
    if (!resp) return 0;
    if (!resp.parseSuccess) return 0.2;

    // Heuristic: longer, more structured content → higher confidence
    const length = resp.content.length;
    let score = 0.5;

    if (length > 500) score += 0.15;
    if (length > 1000) score += 0.1;
    if (length > 2000) score += 0.05;

    // Check if the JSON has meaningful fields
    try {
      const parsed = JSON.parse(resp.content);
      const keys = Object.keys(parsed);
      if (keys.length >= 3) score += 0.1;
      if (keys.length >= 5) score += 0.1;
    } catch {
      score -= 0.1;
    }

    return Math.min(1, Math.max(0, score));
  };

  const factual_profile = dimensionScore("factual_profile");
  const reasoning_style = dimensionScore("reasoning_style");
  const communication_profile = dimensionScore("communication_profile");
  const knowledge_graph = dimensionScore("knowledge_graph");
  const emotional_fingerprint = dimensionScore("emotional_fingerprint");

  const overall =
    (factual_profile +
      reasoning_style +
      communication_profile +
      knowledge_graph +
      emotional_fingerprint) /
    5;

  return {
    factual_profile,
    reasoning_style,
    communication_profile,
    knowledge_graph,
    emotional_fingerprint,
    overall,
  };
}

// ---------------------------------------------------------------------------
// PII scrubbing
// ---------------------------------------------------------------------------

const PII_PATTERNS: Array<{ pattern: RegExp; replacement: string }> = [
  // Email addresses
  {
    pattern: /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g,
    replacement: "[EMAIL_REDACTED]",
  },
  // Phone numbers (US and international)
  {
    pattern: /(\+?\d{1,3}[\s\-.]?)?\(?\d{3}\)?[\s\-.]?\d{3}[\s\-.]?\d{4}/g,
    replacement: "[PHONE_REDACTED]",
  },
  // Social Security Numbers
  {
    pattern: /\b\d{3}[-\s]?\d{2}[-\s]?\d{4}\b/g,
    replacement: "[SSN_REDACTED]",
  },
  // Credit card numbers
  {
    pattern: /\b(?:\d{4}[\s\-]?){3}\d{4}\b/g,
    replacement: "[CARD_REDACTED]",
  },
  // Street addresses (heuristic)
  {
    pattern: /\b\d{1,5}\s+[A-Za-z0-9\s,\.]+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Way|Place|Pl)\b/gi,
    replacement: "[ADDRESS_REDACTED]",
  },
];

function scrubStringPII(value: string): string {
  let result = value;
  for (const { pattern, replacement } of PII_PATTERNS) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

function scrubArrayPII(arr: string[]): string[] {
  return arr.map((item) => scrubStringPII(item));
}

export function scrubPII(profile: LMEFProfile): LMEFProfile {
  const scrubbed: LMEFProfile = JSON.parse(JSON.stringify(profile)); // deep clone

  // Factual profile — most likely to contain PII
  const fp = scrubbed.factual_profile;
  if (fp.name) fp.name = "[NAME_REDACTED]";
  if (fp.location) fp.location = scrubStringPII(fp.location);
  if (fp.occupation) fp.occupation = scrubStringPII(fp.occupation);
  fp.life_events = scrubArrayPII(fp.life_events);
  fp.relationships = fp.relationships.map((r) => ({
    ...r,
    description: scrubStringPII(r.description),
  }));
  fp.health_notes = scrubArrayPII(fp.health_notes);
  fp.financial_indicators = scrubArrayPII(fp.financial_indicators);

  // Communication profile — may contain language hints but generally low PII risk
  scrubbed.communication_profile.humor_markers = scrubArrayPII(
    scrubbed.communication_profile.humor_markers
  );

  // Knowledge graph — evidence phrases may contain PII
  scrubbed.knowledge_graph.domains = scrubbed.knowledge_graph.domains.map((d) => ({
    ...d,
    evidence_phrases: scrubArrayPII(d.evidence_phrases),
  }));

  // Emotional fingerprint
  scrubbed.emotional_fingerprint.stress_indicators = scrubArrayPII(
    scrubbed.emotional_fingerprint.stress_indicators
  );
  scrubbed.emotional_fingerprint.empathy_markers = scrubArrayPII(
    scrubbed.emotional_fingerprint.empathy_markers
  );
  scrubbed.emotional_fingerprint.motivation_drivers = scrubArrayPII(
    scrubbed.emotional_fingerprint.motivation_drivers
  );

  scrubbed.privacy_metadata.pii_scrubbed = true;

  return scrubbed;
}

// ---------------------------------------------------------------------------
// Source hash computation
// ---------------------------------------------------------------------------

function computeSourceHash(signals: ParsedConversationSignals): string {
  const canonical = JSON.stringify(signals, Object.keys(signals as object).sort());
  return createHash("sha256").update(canonical).digest("hex");
}

// ---------------------------------------------------------------------------
// Main exported function
// ---------------------------------------------------------------------------

export async function extractLMEFProfile(
  input: ExtractionInput
): Promise<ExtractionResult> {
  const startTime = Date.now();
  const client = createLLMClient();

  console.log(`[nlp-extractor] Starting extraction for job=${input.jobId} user=${input.userId}`);

  // Chunk signals for LLM consumption
  const chunks = chunkSignals(input.signals, 6000);
  console.log(`[nlp-extractor] Signal chunked into ${chunks.length} chunk(s)`);

  // Run all five dimension extractions in parallel
  const [
    factualResult,
    reasoningResult,
    communicationResult,
    knowledgeResult,
    emotionalResult,
  ] = await Promise.all([
    extractFactualProfile(chunks, client),
    extractReasoningStyle(chunks, client),
    extractCommunicationProfile(chunks, client),
    extractKnowledgeGraph(chunks, client),
    extractEmotionalFingerprint(chunks, client),
  ]);

  const allResponses: LLMResponse[] = [
    factualResult.response,
    reasoningResult.response,
    communicationResult.response,
    knowledgeResult.response,
    emotionalResult.response,
  ];

  const totalTokens = allResponses.reduce((sum, r) => sum + r.tokensUsed, 0);

  const now = new Date().toISOString();
  const sourceHash = computeSourceHash(input.signals);

  // Assemble raw profile
  let profile: LMEFProfile = {
    factual_profile: factualResult.result,
    reasoning_style: reasoningResult.result,
    communication_profile: communicationResult.result,
    knowledge_graph: knowledgeResult.result,
    emotional_fingerprint: emotionalResult.result,
    privacy_metadata: {
      pii_scrubbed: false,
      consent_version: "1.0",
      created_at: now,
      source_hash: sourceHash,
    },
    schema_version: "1.0",
    extracted_at: now,
    source: "chatgpt_export",
  };

  // Scrub PII
  profile = scrubPII(profile);

  // Validate against schema
  const { valid, errors } = validateAgainstSchema(profile);
  if (!valid) {
    console.warn(
      `[nlp-extractor] Profile schema validation failed for job=${input.jobId}:`,
      errors
    );
    // Log but do not throw — partial profiles are still valuable
  }

  // Compute confidence scores
  const confidence = computeConfidence(allResponses);

  const durationMs = Date.now() - startTime;

  // Profile ID: use existing if merging, otherwise generate a placeholder
  // (the actual DB-assigned UUID will be set by the DB writer)
  const profileId = input.existingProfileId ?? `pending-${input.jobId}`;

  console.log(
    `[nlp-extractor] Extraction complete for job=${input.jobId}: tokens=${totalTokens} duration=${durationMs}ms confidence=${confidence.overall.toFixed(2)}`
  );

  return {
    profileId,
    lmefProfile: profile,
    confidence,
    tokensUsed: totalTokens,
    durationMs,
  };
}

// ---------------------------------------------------------------------------
// Enriched extraction (produces AnnotatedValue-wrapped profiles)
// ---------------------------------------------------------------------------

export interface EnrichedExtractionResult {
  enrichedProfile: EnrichedLMEFProfile;
  tokensUsed: number;
  durationMs: number;
}

export async function extractEnrichedLMEFProfile(
  input: ExtractionInput
): Promise<EnrichedExtractionResult> {
  const startTime = Date.now();
  const client = createLLMClient();

  console.log(`[nlp-extractor] Starting ENRICHED extraction for job=${input.jobId}`);

  const chunks = chunkSignals(input.signals, 6000);

  // Run all 5 enriched extractions in parallel
  const [factual, reasoning, communication, knowledge, emotional] = await Promise.all([
    (async () => {
      const messages = buildEnrichedFactualPrompt(chunks);
      const { content, tokensUsed } = await callLLM(messages, client);
      try { return { result: parseEnrichedFactualResponse(content), tokensUsed }; }
      catch (e) { console.error("[enriched] factual parse failed:", e); return { result: parseEnrichedFactualResponse("{}"), tokensUsed }; }
    })(),
    (async () => {
      const messages = buildEnrichedReasoningPrompt(chunks);
      const { content, tokensUsed } = await callLLM(messages, client);
      try { return { result: parseEnrichedReasoningResponse(content), tokensUsed }; }
      catch (e) { console.error("[enriched] reasoning parse failed:", e); return { result: parseEnrichedReasoningResponse("{}"), tokensUsed }; }
    })(),
    (async () => {
      const messages = buildEnrichedCommunicationPrompt(chunks);
      const { content, tokensUsed } = await callLLM(messages, client);
      try { return { result: parseEnrichedCommunicationResponse(content), tokensUsed }; }
      catch (e) { console.error("[enriched] communication parse failed:", e); return { result: parseEnrichedCommunicationResponse("{}"), tokensUsed }; }
    })(),
    (async () => {
      const messages = buildEnrichedKnowledgePrompt(chunks);
      const { content, tokensUsed } = await callLLM(messages, client);
      try { return { result: parseEnrichedKnowledgeResponse(content), tokensUsed }; }
      catch (e) { console.error("[enriched] knowledge parse failed:", e); return { result: parseEnrichedKnowledgeResponse("{}"), tokensUsed }; }
    })(),
    (async () => {
      const messages = buildEnrichedEmotionalPrompt(chunks);
      const { content, tokensUsed } = await callLLM(messages, client);
      try { return { result: parseEnrichedEmotionalResponse(content), tokensUsed }; }
      catch (e) { console.error("[enriched] emotional parse failed:", e); return { result: parseEnrichedEmotionalResponse("{}"), tokensUsed }; }
    })(),
  ]);

  // Generate identity summary with a lightweight prompt
  let identitySummary = "";
  try {
    // Build profile facts safely — only include fields that have actual values
    const profileFacts: string[] = [];
    const occupation = factual.result.occupation?.value ?? factual.result.role?.value;
    if (occupation) profileFacts.push(`- Occupation: ${occupation}`);
    const location = factual.result.location?.value;
    if (location) profileFacts.push(`- Location: ${location}`);
    const domains = knowledge.result.domains?.slice?.(0, 3)?.map?.((d: any) => d.name || d.value || d).filter(Boolean);
    if (domains?.length) profileFacts.push(`- Top domains: ${domains.join(', ')}`);
    const formality = communication.result.formality_level?.value;
    const verbosity = communication.result.verbosity?.value;
    if (formality || verbosity) profileFacts.push(`- Communication: ${[formality, verbosity].filter(Boolean).join(', ')}`);
    const sentiment = emotional.result.baseline_sentiment?.value;
    if (sentiment) profileFacts.push(`- Sentiment: ${sentiment}`);
    const thinkingStyle = reasoning.result.primary_style?.value;
    if (thinkingStyle) profileFacts.push(`- Key trait: ${thinkingStyle} thinker`);

    const profileText = profileFacts.length > 0 ? profileFacts.join('\n') : '- General AI user with varied interests';

    const summaryMessages: ChatCompletionMessageParam[] = [
      {
        role: "system",
        content: "Generate a single sentence (max 30 words) describing this person's identity based on the profile data. Address them in third person by name if available, otherwise second person. Example: 'Maya is a creative product manager and developer in Israel, keen on AI, coding, and family, who enjoys innovative problem-solving while balancing work and personal life.' Output ONLY the sentence, no JSON, no quotes.",
      },
      {
        role: "user",
        content: `Profile summary:\n${profileText}`,
      },
    ];
    const { content: summaryContent } = await callLLM(summaryMessages, client);
    identitySummary = summaryContent.replace(/^["']|["']$/g, '').replace(/^\{.*\}$/s, '').trim();
    // If result looks like JSON, extract the sentence field
    if (identitySummary.startsWith('{')) {
      try {
        const parsed = JSON.parse(identitySummary);
        identitySummary = parsed.sentence || parsed.summary || parsed.identity_summary || '';
      } catch {}
    }
  } catch (e) {
    console.warn("[enriched] Summary generation failed:", e);
  }
  if (!identitySummary) {
    identitySummary = "Your AI identity profile is being built.";
  }

  const totalTokens = factual.tokensUsed + reasoning.tokensUsed + communication.tokensUsed + knowledge.tokensUsed + emotional.tokensUsed;
  const durationMs = Date.now() - startTime;

  console.log(`[nlp-extractor] Enriched extraction complete: tokens=${totalTokens} duration=${durationMs}ms`);

  return {
    enrichedProfile: {
      identity_summary: identitySummary,
      factual_profile: factual.result,
      reasoning_style: reasoning.result,
      communication_profile: communication.result,
      knowledge_graph: knowledge.result,
      emotional_fingerprint: emotional.result,
    },
    tokensUsed: totalTokens,
    durationMs,
  };
}