export type SupportedModel = 'chatgpt' | 'claude' | 'gemini' | 'perplexity';

export type RelayEventType =
  | 'handoff_initiated'
  | 'context_sent'
  | 'context_received'
  | 'handoff_completed'
  | 'handoff_failed'
  | 'model_response';

export interface RelayEvent {
  id: string;
  type: RelayEventType;
  source_model: SupportedModel;
  target_model: SupportedModel;
  persona_id: string;
  conversation_id: string;
  payload?: Record<string, unknown>;
  timestamp: string;
}

export interface HandoffRequest {
  source_model: SupportedModel;
  target_model: SupportedModel;
  persona_id: string;
  conversation_id?: string;
  context_elements?: string[];
  message?: string;
  options?: {
    include_history?: boolean;
    history_depth?: number;
    strip_sensitive?: boolean;
  };
}

export interface HandoffResult {
  id: string;
  status: 'success' | 'partial' | 'failed';
  source_model: SupportedModel;
  target_model: SupportedModel;
  elements_transferred: number;
  elements_skipped: number;
  target_conversation_url?: string;
  errors?: string[];
  duration_ms: number;
  created_at: string;
}
