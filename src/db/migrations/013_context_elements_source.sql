-- Migration 013: Add conversation_excerpts and context_elements tables
-- NOTE: conversation_excerpts must be created before context_elements due to FK reference

-- Create conversation_excerpts table first (referenced by context_elements)
CREATE TABLE IF NOT EXISTS conversation_excerpts (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_conversation_id TEXT NOT NULL,
  source_model          TEXT NOT NULL,
  message_role          TEXT NOT NULL CHECK (message_role IN ('user', 'assistant')),
  message_timestamp     TIMESTAMPTZ,
  excerpt_text          TEXT NOT NULL,
  full_message_hash     TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create context_elements table (references conversation_excerpts)
CREATE TABLE IF NOT EXISTS context_elements (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id             UUID NOT NULL REFERENCES lmef_profiles(id) ON DELETE CASCADE,
  user_id                UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dimension              TEXT NOT NULL CHECK (dimension IN (
                           'factual_profile',
                           'reasoning_style',
                           'communication_profile',
                           'knowledge_graph',
                           'emotional_fingerprint'
                         )),
  element_key            TEXT NOT NULL,
  element_value          JSONB NOT NULL,
  source_conversation_id TEXT NOT NULL,
  source_model           TEXT NOT NULL,
  extracted_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  raw_excerpt_id         UUID REFERENCES conversation_excerpts(id),
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast inventory queries on context_elements
CREATE INDEX IF NOT EXISTS idx_context_elements_profile_id
  ON context_elements(profile_id);

CREATE INDEX IF NOT EXISTS idx_context_elements_user_id
  ON context_elements(user_id);

CREATE INDEX IF NOT EXISTS idx_context_elements_dimension
  ON context_elements(dimension);

-- Composite index for common ownership + profile queries
CREATE INDEX IF NOT EXISTS idx_context_elements_profile_user
  ON context_elements(profile_id, user_id);

-- Index for raw_excerpt_id FK lookups
CREATE INDEX IF NOT EXISTS idx_context_elements_raw_excerpt_id
  ON context_elements(raw_excerpt_id)
  WHERE raw_excerpt_id IS NOT NULL;

-- Index for fast excerpt lookups by conversation
CREATE INDEX IF NOT EXISTS idx_excerpts_conversation_id
  ON conversation_excerpts(source_conversation_id);

-- Index for deduplication lookups by full_message_hash
CREATE INDEX IF NOT EXISTS idx_excerpts_full_message_hash
  ON conversation_excerpts(full_message_hash)
  WHERE full_message_hash IS NOT NULL;

-- Composite index for dedup query: full_message_hash + source_conversation_id
CREATE INDEX IF NOT EXISTS idx_excerpts_hash_conversation
  ON conversation_excerpts(full_message_hash, source_conversation_id)
  WHERE full_message_hash IS NOT NULL;

-- Record this migration in migration_history if that table exists
INSERT INTO migration_history (migration_name, applied_at)
VALUES ('013_context_elements_source', NOW())
ON CONFLICT (migration_name) DO NOTHING;