// packages/lmef-validator/src/types.ts
// TypeScript interfaces and union types mirroring every object and enum in the LMEF JSON schema

// ─── Scalar / enum union types ────────────────────────────────────────────────

export type UrbanRural = 'urban' | 'suburban' | 'rural' | 'unknown';

export type OccupationDomain =
  | 'technology'
  | 'healthcare'
  | 'education'
  | 'finance'
  | 'legal'
  | 'creative'
  | 'science'
  | 'business'
  | 'government'
  | 'other'
  | 'unknown';

export type LifeStage =
  | 'student'
  | 'early_career'
  | 'mid_career'
  | 'senior'
  | 'retired'
  | 'unknown';

export type LanguageProficiency = 'native' | 'fluent' | 'intermediate' | 'basic';

export type EducationLevel =
  | 'high_school'
  | 'undergraduate'
  | 'graduate'
  | 'postgraduate'
  | 'vocational'
  | 'unknown';

export type RelationshipStatus =
  | 'single'
  | 'partnered'
  | 'married'
  | 'divorced'
  | 'widowed'
  | 'unknown';

export type PrimaryMode =
  | 'analytical'
  | 'intuitive'
  | 'systematic'
  | 'creative'
  | 'pragmatic';

export type StructurePreference =
  | 'highly_structured'
  | 'moderately_structured'
  | 'flexible'
  | 'unstructured';

export type EvidenceThreshold =
  | 'anecdotal'
  | 'balanced'
  | 'data_driven'
  | 'empirical';

export type AbstractionLevel = 'concrete' | 'mixed' | 'abstract';

export type DecisionPattern =
  | 'deliberate'
  | 'spontaneous'
  | 'collaborative'
  | 'autonomous';

export type RiskTolerance =
  | 'averse'
  | 'cautious'
  | 'moderate'
  | 'tolerant'
  | 'seeking';

export type Formality =
  | 'informal'
  | 'casual'
  | 'neutral'
  | 'professional'
  | 'formal';

export type Verbosity =
  | 'terse'
  | 'concise'
  | 'balanced'
  | 'detailed'
  | 'exhaustive';

export type Directness =
  | 'indirect'
  | 'diplomatic'
  | 'neutral'
  | 'direct'
  | 'blunt';

export type PreferredFormat =
  | 'prose'
  | 'bullet_points'
  | 'numbered_lists'
  | 'tables'
  | 'code'
  | 'diagrams'
  | 'examples';

export type FeedbackStyle =
  | 'gentle'
  | 'constructive'
  | 'direct'
  | 'critical'
  | 'socratic';

export type HumorReceptivity = 'none' | 'light' | 'moderate' | 'high';

export type KnowledgeCategory =
  | 'expert'
  | 'advanced'
  | 'intermediate'
  | 'beginner'
  | 'curious';

export type DepthLevel = 'expert' | 'advanced' | 'intermediate' | 'beginner';

export type ConnectionType =
  | 'analogy'
  | 'application'
  | 'methodology'
  | 'theory'
  | 'practice';

export type LearningVelocity = 'slow' | 'moderate' | 'fast' | 'variable';

export type StressTrigger =
  | 'ambiguity'
  | 'conflict'
  | 'time_pressure'
  | 'social_pressure'
  | 'failure'
  | 'uncertainty'
  | 'overload';

export type MotivationDriver =
  | 'mastery'
  | 'purpose'
  | 'autonomy'
  | 'connection'
  | 'recognition'
  | 'security'
  | 'novelty'
  | 'impact';

export type PeakHour =
  | 'early_morning'
  | 'morning'
  | 'afternoon'
  | 'evening'
  | 'night';

export type SessionLength = 'micro' | 'short' | 'medium' | 'long' | 'variable';

export type ContextSwitching = 'low' | 'moderate' | 'high';

export type CognitiveLoadTolerance = 'low' | 'moderate' | 'high' | 'adaptive';

export type EmotionalExpression =
  | 'reserved'
  | 'measured'
  | 'open'
  | 'expressive';

export type ConflictResponse =
  | 'avoidant'
  | 'accommodating'
  | 'compromising'
  | 'collaborative'
  | 'assertive';

export type DataSensitivity =
  | 'public'
  | 'internal'
  | 'confidential'
  | 'restricted';

export type ExportFormat = 'lmef' | 'json' | 'csv';

// ─── Factual Profile ───────────────────────────────────────────────────────────

export type AgeRange = {
  min: number;
  max: number;
};

export type LocationContext = {
  country: string;
  timezone: string;
  urban_rural: UrbanRural;
};

export type Language = {
  code: string;
  proficiency: LanguageProficiency;
};

export type FamilyContext = {
  relationship_status: RelationshipStatus;
  has_dependents: boolean;
};

export type FactualProfile = {
  age_range: AgeRange;
  location_context: LocationContext;
  occupation_domain: OccupationDomain;
  life_stage: LifeStage;
  languages: Language[];
  education_level?: EducationLevel;
  family_context?: FamilyContext;
};

// ─── Reasoning Style ──────────────────────────────────────────────────────────

export type ReasoningStyle = {
  primary_mode: PrimaryMode;
  structure_preference: StructurePreference;
  evidence_threshold: EvidenceThreshold;
  abstraction_level: AbstractionLevel;
  decision_pattern: DecisionPattern;
  risk_tolerance?: RiskTolerance;
  contrarian_tendency?: number;
};

// ─── Communication Profile ────────────────────────────────────────────────────

export type JargonComfort = {
  technical: boolean;
  domain_specific: boolean;
};

export type CommunicationProfile = {
  formality: Formality;
  verbosity: Verbosity;
  directness: Directness;
  preferred_formats: PreferredFormat[];
  feedback_style: FeedbackStyle;
  humor_receptivity?: HumorReceptivity;
  jargon_comfort?: JargonComfort;
};

// ─── Knowledge Graph ──────────────────────────────────────────────────────────

export type KnowledgeDomain = {
  name: string;
  category: KnowledgeCategory;
  keywords: string[];
  confidence: number;
};

export type CrossDomainConnection = {
  domain_a: string;
  domain_b: string;
  connection_type: ConnectionType;
  strength: number;
};

export type DepthMap = {
  [domain: string]: DepthLevel;
};

export type KnowledgeGraph = {
  domains: KnowledgeDomain[];
  depth_map: DepthMap;
  cross_domain_connections: CrossDomainConnection[];
  known_blindspots?: string[];
  learning_velocity?: LearningVelocity;
};

// ─── Emotional Fingerprint ────────────────────────────────────────────────────

export type EngagementPatterns = {
  peak_hours: PeakHour[];
  session_length: SessionLength;
  context_switching: ContextSwitching;
};

export type EmotionalFingerprint = {
  stress_triggers: StressTrigger[];
  motivation_drivers: MotivationDriver[];
  engagement_patterns: EngagementPatterns;
  cognitive_load_tolerance: CognitiveLoadTolerance;
  emotional_expression?: EmotionalExpression;
  conflict_response?: ConflictResponse;
};

// ─── Privacy ──────────────────────────────────────────────────────────────────

export type SharingPermissions = {
  allow_model_training: boolean;
  allow_cross_session: boolean;
  allow_third_party: boolean;
  anonymization_required: boolean;
};

export type RetentionPolicy = {
  max_days: number;
  auto_purge: boolean;
  export_format: ExportFormat;
};

export type Privacy = {
  consent_version: string;
  data_sensitivity: DataSensitivity;
  sharing_permissions: SharingPermissions;
  retention_policy: RetentionPolicy;
  gdpr_applicable?: boolean;
  ccpa_applicable?: boolean;
  last_consent_date?: string;
};

// ─── Root LMEF Document ───────────────────────────────────────────────────────

export type LMEFDocument = {
  lmef_version: string;
  schema_version: '1.0.0';
  subject_id: string;
  created_at: string;
  updated_at: string;
  display_name?: string;
  tags?: string[];
  factual_profile: FactualProfile;
  reasoning_style: ReasoningStyle;
  communication_profile: CommunicationProfile;
  knowledge_graph: KnowledgeGraph;
  emotional_fingerprint: EmotionalFingerprint;
  privacy: Privacy;
};