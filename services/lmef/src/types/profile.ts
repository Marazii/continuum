export interface LmefProfileRow {
  id: string;
  user_id: string;
  profile_data: EncryptedLmefPayload;
  created_at: Date;
  updated_at: Date;
  is_deleted: boolean;
}

export interface ProfileVersionRow {
  id: string;
  profile_id: string;
  version_number: number;
  profile_data: EncryptedLmefPayload;
  created_by: string;
  created_at: Date;
  change_summary: string | null;
}

export interface EncryptedLmefPayload {
  factual_profile: Record<string, unknown>;
  reasoning_style: Record<string, unknown>;
  communication_profile: Record<string, unknown>;
  knowledge_graph: Record<string, unknown>;
  emotional_fingerprint: EncryptedField;
  privacy_metadata: Record<string, unknown>;
}

export interface EncryptedField {
  __encrypted: true;
  iv: string;
  tag: string;
  ciphertext: string;
}

export interface CreateProfileBody {
  profile_data: Record<string, unknown>;
  change_summary?: string;
}

export interface UpdateProfileBody {
  profile_data: Record<string, unknown>;
  change_summary?: string;
}

export interface ProfileResponse {
  id: string;
  user_id: string;
  profile_data: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  current_version: number;
}

export interface VersionListResponse {
  profile_id: string;
  versions: VersionSummary[];
}

export interface VersionSummary {
  version_number: number;
  created_by: string;
  created_at: string;
  change_summary: string | null;
}