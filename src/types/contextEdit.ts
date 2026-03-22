export type EditOperation = 'edit' | 'delete' | 'redact';

export interface UserEditLogEntry {
  logId: string;
  timestamp: string;
  operation: EditOperation;
  elementId: string;
  dimension: string;
  key: string;
  previousValue: unknown;
  newValue: unknown;
  userId: string;
}

export interface MutationRequest {
  userId: string;
  elementId: string;
  newValue?: unknown;
}

export interface PropagationResult {
  connectedModelId: string;
  provider: string;
  success: boolean;
  error?: string;
}

export interface MutationResult {
  elementId: string;
  operation: EditOperation;
  logEntry: UserEditLogEntry;
  propagationResults: PropagationResult[];
}

export interface EditElementBody {
  value: unknown;
}

export interface RedactElementBody {
  // empty — no body required
}