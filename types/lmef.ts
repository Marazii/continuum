import { SensitivityFlag } from './sensitivity';

// Base context element with sensitivity fields
export interface ContextElementBase {
  sensitivity_flags?: SensitivityFlag[];
  is_sensitive?: boolean;
}

// Factual Profile
export interface HealthCondition extends ContextElementBase {
  condition: string;
  diagnosed_at?: string;
  notes?: string;
}

export interface Medication extends ContextElementBase {
  name: string;
  dosage?: string;
  frequency?: string;
}

export interface FactualProfile extends ContextElementBase {
  occupation?: string;
  location?: string;
  age?: number;
  education?: string;
  languages?: string[];
  hobbies?: string[];
  interests?: string[];
  health_conditions?: (string | HealthCondition)[];
  medications?: (string | Medication)[];
  relationships?: string[];
  religion?: string;
  political_views?: string;
  financial_situation?: string;
  [key: string]: unknown;
}

// Reasoning Style
export interface ReasoningStyle extends ContextElementBase {
  approach?: string;
  decision_making?: string;
  problem_solving?: string;
  cognitive_biases?: string[];
  thinking_speed?: string;
  abstraction_level?: string;
  [key: string]: unknown;
}

// Communication Profile
export interface CommunicationProfile extends ContextElementBase {
  preferred_tone?: string;
  verbosity?: string;
  formality?: string;
  preferred_format?: string;
  response_length?: string;
  use_of_humor?: boolean;
  directness?: string;
  [key: string]: unknown;
}

// Knowledge Graph
export interface KnowledgeNode extends ContextElementBase {
  domain: string;
  proficiency?: string;
  keywords?: string[];
  last_updated?: string;
}

export interface KnowledgeGraph extends ContextElementBase {
  domains?: KnowledgeNode[];
  expertise_areas?: string[];
  learning_goals?: string[];
  knowledge_gaps?: string[];
  [key: string]: unknown;
}

// Emotional Fingerprint
export interface EmotionalState extends ContextElementBase {
  label: string;
  intensity?: number;
  triggers?: string[];
  timestamp?: string;
}

export interface EmotionalFingerprint extends ContextElementBase {
  baseline_mood?: string;
  emotional_patterns?: EmotionalState[];
  stress_triggers?: string[];
  coping_mechanisms?: string[];
  attachment_style?: string;
  emotional_intelligence?: string;
  [key: string]: unknown;
}

// Top-level LMEF Profile
export interface LMEFProfile {
  id: string;
  user_id: string;
  version?: number;
  created_at?: string;
  updated_at?: string;
  factual_profile?: FactualProfile;
  reasoning_style?: ReasoningStyle;
  communication_profile?: CommunicationProfile;
  knowledge_graph?: KnowledgeGraph;
  emotional_fingerprint?: EmotionalFingerprint;
  sensitivity_flags?: SensitivityFlag[];
  is_sensitive?: boolean;
  sensitivity_scanned_at?: string;
  sensitivity_scan_results?: import('./sensitivity').SensitivityFlagResult[];
  [key: string]: unknown;
}

// Profile Version
export interface ProfileVersion {
  id: string;
  profile_id: string;
  version: number;
  snapshot: LMEFProfile;
  created_at: string;
  sensitivity_scan_results?: import('./sensitivity').SensitivityFlagResult[];
}

// Generic context element wrapper — can wrap any value with sensitivity info
export interface ContextElement<T = unknown> extends ContextElementBase {
  id?: string;
  path?: string;
  value?: T;
  created_at?: string;
  updated_at?: string;
}

// LMEF dimension names
export type LMEFDimension =
  | 'factual_profile'
  | 'reasoning_style'
  | 'communication_profile'
  | 'knowledge_graph'
  | 'emotional_fingerprint';

// Update payload (partial profile)
export type LMEFProfileUpdate = Partial<Omit<LMEFProfile, 'id' | 'user_id' | 'created_at' | 'updated_at'>>;

// Query filters for context inventory
export interface ContextInventoryQuery {
  user_id?: string;
  is_sensitive?: boolean;
  dimension?: LMEFDimension;
  limit?: number;
  offset?: number;
}