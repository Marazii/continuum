CREATE TABLE personas (
  id                    UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id               UUID          NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  profile_id            UUID          NOT NULL REFERENCES lmef_profiles(id) ON DELETE CASCADE,
  persona_name          VARCHAR(128)  NOT NULL,
  description_encrypted TEXT,                    -- pgcrypto encrypted free-text description
  context_tags          TEXT[]        NOT NULL DEFAULT '{}',
  is_active             BOOLEAN       NOT NULL DEFAULT TRUE,
  created_at            TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  deleted_at            TIMESTAMPTZ
);

-- Ensure persona names are unique per user (excluding soft-deleted rows)
CREATE UNIQUE INDEX uq_personas_name_per_user
  ON personas (user_id, persona_name)
  WHERE deleted_at IS NULL;

-- Auto-update updated_at on row modification
CREATE TRIGGER personas_set_updated_at
  BEFORE UPDATE ON personas
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Index for fast lookup of active personas belonging to a user
CREATE INDEX idx_personas_user_id_active
  ON personas (user_id)
  WHERE is_active = TRUE AND deleted_at IS NULL;

-- Index for fast lookup of personas tied to a specific LMEF profile
CREATE INDEX idx_personas_profile_id
  ON personas (profile_id)
  WHERE deleted_at IS NULL;

-- GIN index for efficient querying/filtering on the context_tags array
CREATE INDEX idx_personas_context_tags
  ON personas USING GIN (context_tags);