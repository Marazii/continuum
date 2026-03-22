/** LMEF — Language Model Experience Format */

export type LMEFDimension = "factual" | "reasoning" | "communication" | "knowledge" | "emotional";

export interface FactualProfile {
  accuracy_preference: number;
  source_citation_preference: 'always' | 'when_relevant' | 'never';
  detail_level: 'concise' | 'balanced' | 'comprehensive';
  domains_of_expertise: string[];
  confidence_threshold: number;
}

export interface ReasoningStyle {
  approach: 'analytical' | 'intuitive' | 'structured' | 'creative';
  abstraction_level: 'concrete' | 'balanced' | 'abstract';
  decision_framework: 'data_driven' | 'principle_driven' | 'outcome_driven';
  complexity_tolerance: number;
  prefers_step_by_step: boolean;
}

export interface CommunicationProfile {
  tone: 'formal' | 'casual' | 'professional' | 'friendly';
  verbosity: 'terse' | 'moderate' | 'verbose';
  humor_appreciation: number;
  metaphor_preference: number;
  preferred_formats: ('text' | 'lists' | 'tables' | 'code' | 'diagrams')[];
  language: string;
}

export interface KnowledgeNode {
  id: string;
  label: string;
  category: string;
  proficiency: number;
  last_referenced_at: string;
}

export interface KnowledgeEdge {
  source: string;
  target: string;
  relationship: string;
  weight: number;
}

export interface KnowledgeGraph {
  nodes: KnowledgeNode[];
  edges: KnowledgeEdge[];
  primary_domains: string[];
  last_updated_at: string;
}

export interface EmotionalFingerprint {
  empathy_preference: number;
  emotional_support_style: 'validating' | 'solution_oriented' | 'balanced';
  sensitivity_areas: string[];
  encouragement_level: 'minimal' | 'moderate' | 'high';
  conflict_approach: 'direct' | 'diplomatic' | 'avoidant';
}

export interface LMEFProfile {
  id: string;
  user_id: string;
  version: string;
  factual_profile: FactualProfile;
  reasoning_style: ReasoningStyle;
  communication_profile: CommunicationProfile;
  knowledge_graph: KnowledgeGraph;
  emotional_fingerprint: EmotionalFingerprint;
  created_at: string;
  updated_at: string;
}

export interface PrivacyMetadata {
  profile_id: string;
  visibility: 'private' | 'shared' | 'public';
  shared_with: string[];
  redacted_fields: string[];
  consent_version: string;
  consented_at: string;
  data_retention_days: number;
  export_format: 'json' | 'yaml' | 'protobuf';
}

export interface LMEFProfileWithPrivacy extends LMEFProfile {
  privacy: PrivacyMetadata;
}
