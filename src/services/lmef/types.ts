export interface LmefProfileData {
  factual_profile: Record<string, unknown>;
  reasoning_style: Record<string, unknown>;
  communication_profile: Record<string, unknown>;
  knowledge_graph: Record<string, unknown>;
  emotional_fingerprint: Record<string, unknown>;
  privacy_metadata: Record<string, unknown>;
  [key: string]: unknown;
}

export interface LmefProfile {
  id: string;
  user_id: string;
  profile_data: LmefProfileData;
  encrypted_fields: string[];
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
}

export interface ProfileVersion {
  id: string;
  profile_id: string;
  version_number: number;
  profile_data: LmefProfileData;
  encrypted_fields: string[];
  created_by: string;
  created_at: Date;
  change_summary: string | null;
}

export interface CreateProfileInput {
  profile_data: LmefProfileData;
  change_summary?: string;
}

export interface UpdateProfileInput {
  profile_data: LmefProfileData;
  change_summary?: string;
}

// Fields within profile_data that must be encrypted before DB write
// These are dot-notation paths into profile_data
export const SENSITIVE_FIELDS: string[] = [
  'emotional_fingerprint.stress_indicators',
  'emotional_fingerprint.trauma_markers',
  'emotional_fingerprint.attachment_style',
  'factual_profile.date_of_birth',
  'factual_profile.location',
  'factual_profile.health_conditions',
];