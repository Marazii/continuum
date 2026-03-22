export interface ArchiveMetadata {
  lmef_version: string;
  exported_at: string;
  profile_id: string;
  user_id: string;
  checksum: string;
}

export interface LMEFProfile {
  id: string;
  user_id: string;
  version: number;
  factual_profile: Record<string, unknown>;
  reasoning_style: Record<string, unknown>;
  communication_profile: Record<string, unknown>;
  knowledge_graph: Record<string, unknown>;
  emotional_fingerprint: Record<string, unknown>;
  privacy_metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface ArchivePayload {
  metadata: ArchiveMetadata;
  profile: LMEFProfile;
}