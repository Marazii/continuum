// --- Raw ChatGPT Export Types ---

export interface ChatGPTAuthor {
  role: 'user' | 'assistant' | 'system' | 'tool';
  name?: string;
  metadata?: Record<string, unknown>;
}

export interface ChatGPTContent {
  content_type: 'text' | 'multimodal_text' | 'code' | 'tether_quote' | string;
  parts: (string | object)[];
}

export interface ChatGPTMessage {
  id: string;
  author: ChatGPTAuthor;
  create_time: number | null;
  update_time?: number | null;
  content: ChatGPTContent | null;
  status?: string;
  end_turn?: boolean | null;
  weight?: number;
  metadata?: Record<string, unknown>;
  recipient?: string;
}

export interface ChatGPTNode {
  id: string;
  message: ChatGPTMessage | null;
  parent: string | null;
  children: string[];
}

export interface ChatGPTConversation {
  title: string;
  create_time: number;
  update_time: number;
  mapping: Record<string, ChatGPTNode>;
  conversation_id: string;
  current_node: string;
  moderation_results?: unknown[];
  gizmo_id?: string | null;
  is_archived?: boolean;
}

export type ChatGPTExport = ChatGPTConversation[];

// --- Intermediate Extraction Schema Types ---

export type LMEFDimension =
  | 'factual_profile'
  | 'reasoning_style'
  | 'communication_profile'
  | 'knowledge_graph'
  | 'emotional_fingerprint';

export interface SourceReference {
  conversation_id: string;
  message_id: string;
  author_role: 'user' | 'assistant' | 'system' | 'tool';
  timestamp: number | null;
  excerpt: string; // max 300 chars of the relevant text
}

export interface ExtractedSignal {
  signal_id: string; // UUID v4
  dimension: LMEFDimension;
  sub_dimension: string; // e.g. "occupation", "vocabulary_richness", "topic_affinity"
  value: string | number | boolean | string[];
  confidence: number; // 0.0–1.0, heuristic-based
  sources: SourceReference[]; // one or more message refs that produced this signal
  extraction_method: 'pattern_match' | 'heuristic' | 'frequency_analysis' | 'keyword_detection';
  raw_evidence: string[]; // verbatim snippets
}

export interface ExtractionResult {
  schema_version: '1.0';
  source_type: 'chatgpt_export';
  user_id: string;
  extracted_at: string; // ISO 8601
  conversation_count: number;
  message_count: number;
  signals: ExtractedSignal[];
  extraction_errors: ExtractionError[];
  stats: ExtractionStats;
}

export interface ExtractionError {
  conversation_id?: string;
  message_id?: string;
  error_type: 'parse_error' | 'invalid_content' | 'missing_field' | 'schema_violation';
  message: string;
}

export interface ExtractionStats {
  signals_by_dimension: Record<LMEFDimension, number>;
  conversations_processed: number;
  messages_processed: number;
  user_messages: number;
  assistant_messages: number;
  skipped_nodes: number;
}

// --- Internal Pipeline Types ---

/**
 * Flattened message representation used during the extraction pipeline.
 * Combines message data with conversation context for easier signal extraction.
 */
export interface FlatMessage {
  conversation_id: string;
  conversation_title: string;
  message_id: string;
  author_role: 'user' | 'assistant' | 'system' | 'tool';
  timestamp: number | null;
  text: string;
  content_type: string;
  model_slug?: string;
  node_id: string;
}

/**
 * Intermediate signal candidate before UUID assignment and validation.
 * Used internally during extraction to accumulate evidence before finalizing.
 */
export interface SignalCandidate {
  dimension: LMEFDimension;
  sub_dimension: string;
  value: string | number | boolean | string[];
  confidence: number;
  sources: SourceReference[];
  extraction_method: 'pattern_match' | 'heuristic' | 'frequency_analysis' | 'keyword_detection';
  raw_evidence: string[];
}

/**
 * Pattern definition for regex-based signal extraction.
 */
export interface ExtractionPattern {
  regex: RegExp;
  sub_dimension: string;
  confidence: number;
  extraction_method: 'pattern_match' | 'heuristic' | 'frequency_analysis' | 'keyword_detection';
  /** Optional transform applied to the captured group before storing as value */
  transform?: (match: RegExpMatchArray) => string | number | boolean | string[];
}

/**
 * Keyword category definition for keyword_detection extraction.
 */
export interface KeywordCategory {
  sub_dimension: string;
  keywords: string[];
  confidence: number;
  dimension: LMEFDimension;
}

/**
 * Aggregated topic frequency data used for knowledge_graph extraction.
 */
export interface TopicFrequencyEntry {
  topic: string;
  count: number;
  sources: SourceReference[];
  raw_evidence: string[];
}

/**
 * Aggregated vocabulary statistics used for communication_profile extraction.
 */
export interface VocabularyStats {
  total_words: number;
  unique_words: number;
  avg_sentence_length: number;
  avg_message_length: number;
  formality_score: number; // 0.0 (casual) – 1.0 (formal)
  richness_ratio: number;  // unique_words / total_words
}

/**
 * Emotional tone detection result for a single message.
 */
export interface EmotionalToneResult {
  dominant_tone: string;
  intensity: number; // 0.0–1.0
  indicators: string[];
}

/**
 * Parser configuration options.
 */
export interface ParserOptions {
  /** Maximum number of characters to include in an excerpt. Default: 300 */
  maxExcerptLength?: number;
  /** Minimum confidence threshold for including a signal. Default: 0.1 */
  minConfidence?: number;
  /** Maximum number of signals per dimension. Default: unlimited */
  maxSignalsPerDimension?: number;
  /** Whether to include assistant messages in factual extraction. Default: false */
  includeAssistantInFactual?: boolean;
  /** Whether to skip archived conversations. Default: false */
  skipArchived?: boolean;
}

/**
 * Result from the raw input parsing step before signal extraction.
 */
export interface ParsedInputResult {
  conversations: ChatGPTExport;
  errors: ExtractionError[];
}

/**
 * Context object passed through the extraction pipeline.
 */
export interface ExtractionContext {
  userId: string;
  options: Required<ParserOptions>;
  errors: ExtractionError[];
  stats: ExtractionStats;
}