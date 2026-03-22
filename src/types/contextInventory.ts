export type LMEFDimension =
  | 'factual_profile'
  | 'reasoning_style'
  | 'communication_profile'
  | 'knowledge_graph'
  | 'emotional_fingerprint';

export interface ContextElementRecord {
  id: string;                       // UUID
  profile_id: string;
  user_id: string;
  dimension: LMEFDimension;
  element_key: string;
  element_value: unknown;           // parsed JSONB
  source_conversation_id: string;
  source_model: string;
  extracted_at: string;             // ISO 8601
  raw_excerpt_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface InventoryResponseItem {
  id: string;
  dimension: LMEFDimension;
  element_key: string;
  element_value: unknown;
  source_conversation_id: string;
  source_model: string;
  extracted_at: string;
}

export interface InventoryResponse {
  profile_id: string;
  user_id: string;
  total_count: number;
  dimensions_summary: Record<LMEFDimension, number>;
  elements: InventoryResponseItem[];
}

export interface ConversationExcerptRecord {
  id: string;
  source_conversation_id: string;
  source_model: string;
  message_role: 'user' | 'assistant';
  message_timestamp: string | null;
  excerpt_text: string;
  full_message_hash: string | null;
  created_at: string;
}

export interface SourceAttributionResponse {
  element_id: string;
  dimension: LMEFDimension;
  element_key: string;
  source_conversation_id: string;
  source_model: string;
  extracted_at: string;
  excerpt: {
    id: string;
    message_role: 'user' | 'assistant';
    message_timestamp: string | null;
    excerpt_text: string;
  } | null;
}

// Used internally by the NLP engine when persisting extracted elements
export interface StoreContextElementInput {
  profile_id: string;
  user_id: string;
  dimension: LMEFDimension;
  element_key: string;
  element_value: unknown;
  source_conversation_id: string;
  source_model: string;
  excerpt?: {
    message_role: 'user' | 'assistant';
    message_timestamp?: Date;
    excerpt_text: string;
    full_message_hash?: string;
  };
}