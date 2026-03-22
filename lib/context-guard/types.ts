export type LMEFDimension =
  | 'factual_profile'
  | 'reasoning_style'
  | 'communication_profile'
  | 'knowledge_graph'
  | 'emotional_fingerprint';

export type SensitivityCategory =
  | 'health'
  | 'political_views'
  | 'relationships'
  | 'religion'
  | 'none';

export interface SourceAttribution {
  conversationId: string;
  date: string;
  model: string;
}

export interface ContextElement {
  id: string;
  dimension: LMEFDimension;
  key: string;
  value: string | number | boolean | Record<string, unknown>;
  sensitivityCategory: SensitivityCategory;
  isSensitive: boolean;
  source: SourceAttribution;
  lastModified: string;
  isRedacted: boolean;
}

export interface SensitivityFlag {
  elementId: string;
  category: SensitivityCategory;
  confidence: number;
}

export interface ConsentEvent {
  id: string;
  timestamp: string;
  eventType: 'shared' | 'migrated' | 'deleted' | 'redacted' | 'edited' | 'consented';
  elementId?: string;
  elementKey?: string;
  dimension?: LMEFDimension;
  targetModel?: string;
  actorType: 'user' | 'system';
  detail: string;
}

export interface InventoryResponse {
  elements: ContextElement[];
  totalCount: number;
}

export interface ConsentTimelineResponse {
  events: ConsentEvent[];
  totalCount: number;
}

export interface EditElementPayload {
  value: string | number | boolean | Record<string, unknown>;
}

export interface EditElementResponse {
  element: ContextElement;
}