export type TaskType =
  | 'coding'
  | 'writing'
  | 'research'
  | 'analysis'
  | 'creative'
  | 'math'
  | 'conversation'
  | 'unknown';

export interface RouterSuggestRequest {
  /** Free-text task description (required, 1–2000 chars) */
  task_description: string;
  /** Optional — scope scoring to a specific persona's LMEF profile */
  persona_id?: string;
  /** Max results to return (default 3, max 10) */
  top_k?: number;
}

export interface ConnectedModelRecord {
  id: string;
  user_id: string;
  model_provider: string;
  model_name: string;
  display_name: string;
  is_active: boolean;
  metadata: Record<string, unknown>;
}

export interface ModelStrengthProfile {
  /** Primary task types this model excels at */
  task_types: TaskType[];
  /** 0–100 composite strength score for primary task types */
  strength_score: number;
  /** Maximum context window size in tokens */
  context_window: number;
  /** Human-readable description of this model's capabilities */
  description: string;
}

export interface ModelScore {
  /** ID of the connected model record in the database */
  connected_model_id: string;
  /** Provider identifier (e.g. 'openai', 'anthropic') */
  model_provider: string;
  /** Model name as registered with the provider (e.g. 'gpt-4o') */
  model_name: string;
  /** User-facing display name for the model */
  display_name: string;
  /** Composite score from 0–100 */
  score: number;
  /** Human-readable explanation of why this model was ranked here */
  rationale: string;
  /** The detected task type this model was scored against */
  task_type_match: TaskType;
  /** Raw per-task-type scores sourced from routing rules */
  strength_scores: Partial<Record<TaskType, number>>;
}

export interface RouterSuggestResponse {
  /** The task type detected from the task description */
  detected_task_type: TaskType;
  /** First 120 characters of the input description, trimmed */
  task_description_summary: string;
  /** Models ranked from best to worst match */
  ranked_models: ModelScore[];
  /** Total number of active connected models that were evaluated */
  total_connected_models: number;
  /** Persona ID used for LMEF scoping, or null if not provided */
  persona_id: string | null;
  /** ISO 8601 timestamp of when scoring was performed */
  evaluated_at: string;
}

export interface RoutingRule {
  /** Canonical lookup key in the format "${provider}/${modelName}" e.g. "openai/gpt-4o" */
  model_key: string;
  /** Human-readable label for this model */
  display_label: string;
  /** Per-task-type scores from 0–100 */
  task_scores: Record<TaskType, number>;
  /** Maximum context window size in tokens */
  context_window: number;
  /** Additional notes about this model's capabilities or limitations */
  notes: string;
}

/**
 * Minimal LMEF profile shape used internally by the router for affinity scoring.
 * Import from src/types/lmef.ts or src/services/lmef/lmef.types.ts if those exist;
 * otherwise this local definition is used as a fallback.
 */
export interface RouterLmefProfile {
  reasoning_style?: {
    primary_mode?: string;
    secondary_modes?: string[];
    [key: string]: unknown;
  };
  communication_profile?: {
    preferred_style?: string;
    tone?: string;
    [key: string]: unknown;
  };
  knowledge_graph?: {
    primary_domains?: string[];
    expertise_level?: string;
    [key: string]: unknown;
  };
  factual_profile?: {
    [key: string]: unknown;
  };
  emotional_fingerprint?: {
    [key: string]: unknown;
  };
  privacy?: {
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

/**
 * Domain alignment map — maps TaskType values to knowledge domain keywords
 * that would indicate a strong LMEF affinity for that task type.
 */
export type TaskDomainAlignment = Partial<Record<TaskType, string[]>>;

/**
 * Internal intermediate structure used during the scoring pipeline before
 * rationale strings are generated.
 */
export interface ScoringIntermediate {
  connectedModel: ConnectedModelRecord;
  rule: RoutingRule | undefined;
  taskTypeScore: number;
  affinityBonus: number;
  compositeScore: number;
}

/**
 * Configuration options for the ModelRouterService constructor.
 */
export interface ModelRouterServiceOptions {
  /** Default number of top results to return when top_k is not specified */
  defaultTopK?: number;
  /** Maximum allowed value for top_k */
  maxTopK?: number;
  /** Maximum character length for task_description */
  maxTaskDescriptionLength?: number;
  /** Number of characters to include in task_description_summary */
  summaryLength?: number;
}

/**
 * Weights used when computing composite model scores.
 */
export interface ScoringWeights {
  /** Weight applied to the raw task-type score from routing rules (0–1) */
  taskTypeWeight: number;
  /** Weight applied to the LMEF affinity bonus (0–1) */
  affinityWeight: number;
}

/**
 * Breakdown of how the LMEF affinity bonus was computed for a single model.
 * Used internally for rationale generation.
 */
export interface AffinityBonusBreakdown {
  /** Points added due to reasoning style alignment (0–10) */
  reasoningStyleBonus: number;
  /** Points added due to communication profile alignment (0–10) */
  communicationStyleBonus: number;
  /** Points added due to knowledge graph domain alignment (0–10) */
  knowledgeDomainBonus: number;
  /** Total bonus (sum of above, 0–30) */
  total: number;
  /** Human-readable description of why bonuses were awarded */
  explanation: string;
}

/**
 * Error codes specific to the model router service.
 */
export enum RouterErrorCode {
  TASK_DESCRIPTION_REQUIRED = 'TASK_DESCRIPTION_REQUIRED',
  TASK_DESCRIPTION_TOO_LONG = 'TASK_DESCRIPTION_TOO_LONG',
  NO_ACTIVE_MODELS = 'NO_ACTIVE_MODELS',
  PERSONA_NOT_FOUND = 'PERSONA_NOT_FOUND',
  PERSONA_ACCESS_DENIED = 'PERSONA_ACCESS_DENIED',
  INVALID_TOP_K = 'INVALID_TOP_K',
  INTERNAL_ERROR = 'INTERNAL_ERROR',
}

/**
 * Structured error thrown by the model router service.
 */
export interface RouterServiceError {
  code: RouterErrorCode;
  message: string;
  details?: Record<string, unknown>;
}