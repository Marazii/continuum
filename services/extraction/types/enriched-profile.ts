/**
 * Enriched LMEF Profile Types
 *
 * Every extracted data point is wrapped in AnnotatedValue<T> which provides:
 * - Human-readable explanation of what the value means
 * - Evidence snippets from conversations that support it
 * - Whether it was explicitly stated or inferred by AI
 * - Confidence score and mention count
 */

// ─── Core Wrapper ─────────────────────────────────────────────────────────────

export interface AnnotatedValue<T> {
  value: T;
  confidence: number;         // 0.0–1.0
  evidence: string[];          // Up to 3 conversation snippets (max 50 words each)
  explanation: string;         // Human-readable explanation
  inferred: boolean;           // true = AI deduced it, false = user explicitly stated it
  mention_count: number;       // How many times this appeared across conversations
}

// ─── Enriched Factual Profile ─────────────────────────────────────────────────

export interface EnrichedFactualProfile {
  name?: AnnotatedValue<string>;
  age_range?: AnnotatedValue<string>;
  location?: AnnotatedValue<string>;
  occupation?: AnnotatedValue<string>;
  education_level?: AnnotatedValue<string>;
  life_events: AnnotatedValue<{
    description: string;
    approximate_date?: string;
    category: string;
  }>[];
  relationships: AnnotatedValue<{
    type: string;
    description: string;
  }>[];
  health_notes: AnnotatedValue<string>[];
  financial_indicators: AnnotatedValue<string>[];
}

// ─── Enriched Reasoning Style ─────────────────────────────────────────────────

export interface EnrichedReasoningStyle {
  primary_style: AnnotatedValue<string>;
  cognitive_biases: AnnotatedValue<string[]>;
  decision_making_speed: AnnotatedValue<number>;
  risk_tolerance: AnnotatedValue<number>;
  abstraction_level: AnnotatedValue<number>;
  systematic_thinking_score: AnnotatedValue<number>;
  creativity_index: AnnotatedValue<number>;
  confidence_calibration: AnnotatedValue<number>;
  personality_traits: {
    openness: AnnotatedValue<number>;
    conscientiousness: AnnotatedValue<number>;
    extraversion: AnnotatedValue<number>;
    agreeableness: AnnotatedValue<number>;
    neuroticism: AnnotatedValue<number>;
  };
}

// ─── Enriched Communication Profile ───────────────────────────────────────────

export interface EnrichedCommunicationProfile {
  formality_level: AnnotatedValue<string>;
  verbosity: AnnotatedValue<string>;
  preferred_formats: AnnotatedValue<string[]>;
  vocabulary_complexity: AnnotatedValue<string>;
  language_codes: AnnotatedValue<string[]>;
  humor_markers: AnnotatedValue<string[]>;
  directness_score: AnnotatedValue<number>;
  behavioral_insights: AnnotatedValue<string>[];
}

// ─── Enriched Knowledge Graph ─────────────────────────────────────────────────

export interface EnrichedKnowledgeDomain {
  name: string;
  category: string;            // "Programming", "Business", "Creative", "Science", etc.
  proficiency: string;
  confidence: number;
  explanation: string;
  evidence: string[];
  inferred: boolean;
}

export interface EnrichedTopicCluster {
  cluster_name: string;
  topics: string[];
  conversation_count: number;
}

export interface EnrichedKnowledgeGraph {
  domains: EnrichedKnowledgeDomain[];
  interests: AnnotatedValue<string>[];
  skill_indicators: AnnotatedValue<string>[];
  topic_clusters: EnrichedTopicCluster[];
}

// ─── Enriched Emotional Fingerprint ───────────────────────────────────────────

export interface EnrichedEmotionalFingerprint {
  baseline_sentiment: AnnotatedValue<string>;
  stress_indicators: AnnotatedValue<{
    indicator: string;
    frequency: string;
    context?: string;
  }>[];
  emotional_range: AnnotatedValue<{
    breadth: string;
    volatility: string;
    dominant_emotions: string[];
    suppressed_emotions: string[];
    emotional_awareness: string;
  }>;
  empathy_markers: AnnotatedValue<{
    type: string;
    strength: string;
  }>[];
  motivation_drivers: AnnotatedValue<{
    driver: string;
    category: string;
    salience: string;
  }>[];
}

// ─── AI Interaction Patterns ──────────────────────────────────────────────────

export interface AIInteractionPatterns {
  total_conversations: number;
  total_messages: number;
  avg_message_length: number;
  question_ratio: number;       // % of messages that are questions
  most_active_topics: string[];
}

// ─── Full Enriched Profile ────────────────────────────────────────────────────

export interface EnrichedLMEFProfile {
  identity_summary: string;     // AI-generated one-sentence identity description
  factual_profile: EnrichedFactualProfile;
  reasoning_style: EnrichedReasoningStyle;
  communication_profile: EnrichedCommunicationProfile;
  knowledge_graph: EnrichedKnowledgeGraph;
  emotional_fingerprint: EnrichedEmotionalFingerprint;
  interaction_patterns?: AIInteractionPatterns;
}
