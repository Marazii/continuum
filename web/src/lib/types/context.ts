export type ContextElementType =
  | 'preference'
  | 'fact'
  | 'instruction'
  | 'memory'
  | 'skill'
  | 'relationship';

export interface ContextElement {
  id: string;
  user_id: string;
  persona_id?: string;
  type: ContextElementType;
  key: string;
  value: string;
  confidence: number;
  source_model: string;
  source_conversation_id?: string;
  tags: string[];
  is_pinned: boolean;
  is_redacted: boolean;
  created_at: string;
  updated_at: string;
  last_used_at?: string;
}

export interface InventoryResponse {
  elements: ContextElement[];
  total: number;
  page: number;
  per_page: number;
  filters_applied: InventoryFilters;
}

export interface InventoryFilters {
  type?: ContextElementType;
  persona_id?: string;
  source_model?: string;
  tags?: string[];
  search?: string;
  pinned_only?: boolean;
}

export type EditOperationType = 'update' | 'delete' | 'pin' | 'unpin' | 'redact' | 'merge';

export interface EditOperation {
  type: EditOperationType;
  element_ids: string[];
  payload?: {
    key?: string;
    value?: string;
    tags?: string[];
    merge_target_id?: string;
  };
}

export interface EditOperationResult {
  operation: EditOperationType;
  affected_count: number;
  elements: ContextElement[];
}
