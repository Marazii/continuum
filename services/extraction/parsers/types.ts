export interface MessageRef {
  conversationId: string;
  conversationTitle: string;
  messageId: string;
  role: 'user' | 'assistant' | 'system';
  timestamp: number | null;
  textSnippet: string;
}

export type LMEFDimension =
  | 'factual_profile'
  | 'reasoning_style'
  | 'communication_profile'
  | 'knowledge_graph'
  | 'emotional_fingerprint';

export interface ExtractionSignal {
  dimension: LMEFDimension;
  subKey: string;
  value: string | number | boolean;
  confidence: number;
  sourceRef: MessageRef;
}

export interface ExtractionResult {
  sourceType: 'chatgpt_export';
  exportedAt: string;
  conversationCount: number;
  messageCount: number;
  signals: ExtractionSignal[];
  errors: ExtractionError[];
}

export interface ExtractionError {
  conversationIndex: number;
  nodeId: string | null;
  reason: string;
}

export interface ParsedMessage {
  nodeId: string;
  messageId: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  timestamp: number | null;
  conversationIndex: number;
  conversationTitle: string;
}