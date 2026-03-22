CREATE TABLE profile_versions (
  id                              UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  profile_id                      UUID        NOT NULL REFERENCES lmef_profiles(id) ON DELETE CASCADE,
  version_number                  INTEGER     NOT NULL,
  factual_profile                 JSONB       NOT NULL DEFAULT '{}',
  reasoning_style                 JSONB       NOT NULL DEFAULT '{}',
  communication_profile           JSONB       NOT NULL DEFAULT '{}',
  knowledge_graph                 JSONB       NOT NULL DEFAULT '{}',
  emotional_fingerprint_encrypted TEXT        NOT NULL,  -- pgcrypto encrypted JSONB blob
  privacy_metadata                JSONB       NOT NULL DEFAULT '{}',
  checksum                        VARCHAR(64) NOT NULL,  -- SHA-256 of the full version blob
  created_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by                      UUID        NOT NULL REFERENCES users(id),
  UNIQUE (profile_id, version_number)
);

-- Constraint: version_number must be positive
ALTER TABLE profile_versions
  ADD CONSTRAINT chk_profile_versions_version_number_positive
  CHECK (version_number > 0);

-- Constraint: checksum must be a non-empty 64-char hex string (SHA-256)
ALTER TABLE profile_versions
  ADD CONSTRAINT chk_profile_versions_checksum_length
  CHECK (char_length(checksum) = 64);

-- Constraint: emotional_fingerprint_encrypted must be non-empty
ALTER TABLE profile_versions
  ADD CONSTRAINT chk_profile_versions_emotional_fingerprint_nonempty
  CHECK (char_length(emotional_fingerprint_encrypted) > 0);

-- Comment on table and columns for documentation
COMMENT ON TABLE profile_versions IS
  'Immutable versioned snapshots of an LMEF profile. Each row captures the full five-dimension state at a point in time. The emotional_fingerprint dimension is stored encrypted at the column level using pgcrypto symmetric encryption. All other JSONB dimensions may also contain application-layer encrypted fields for PII.';

COMMENT ON COLUMN profile_versions.id IS
  'Surrogate primary key (UUID v4).';

COMMENT ON COLUMN profile_versions.profile_id IS
  'Foreign key to lmef_profiles. Cascades on delete so versions are removed with their parent profile.';

COMMENT ON COLUMN profile_versions.version_number IS
  'Monotonically increasing integer version within a profile (starts at 1). Enforced unique per profile via composite unique constraint.';

COMMENT ON COLUMN profile_versions.factual_profile IS
  'JSONB blob for the factual_profile LMEF dimension (name, birthdate, location, etc.). PII fields encrypted at the application layer before storage.';

COMMENT ON COLUMN profile_versions.reasoning_style IS
  'JSONB blob for the reasoning_style LMEF dimension (cognitive patterns, decision-making heuristics, etc.).';

COMMENT ON COLUMN profile_versions.communication_profile IS
  'JSONB blob for the communication_profile LMEF dimension (tone preferences, verbosity, formality, etc.).';

COMMENT ON COLUMN profile_versions.knowledge_graph IS
  'JSONB blob for the knowledge_graph LMEF dimension (domain expertise, interests, skill levels, etc.).';

COMMENT ON COLUMN profile_versions.emotional_fingerprint_encrypted IS
  'pgcrypto-encrypted TEXT representation of the emotional_fingerprint JSONB dimension. Encrypted using pgp_sym_encrypt with the application encryption key. Decrypt at the application layer with pgp_sym_decrypt before use.';

COMMENT ON COLUMN profile_versions.privacy_metadata IS
  'JSONB blob for the privacy_metadata LMEF dimension (consent records, sharing rules, retention policy, etc.).';

COMMENT ON COLUMN profile_versions.checksum IS
  'SHA-256 hex digest of the canonical serialisation of the complete version blob (all five dimensions + privacy_metadata). Used for tamper detection and integrity verification.';

COMMENT ON COLUMN profile_versions.created_at IS
  'Timestamp when this version snapshot was persisted. Immutable after insert.';

COMMENT ON COLUMN profile_versions.created_by IS
  'UUID of the user who created this version (may differ from the profile owner in delegated-access scenarios). References users(id); retained even if the creating user is soft-deleted.';