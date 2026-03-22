-- Migration: 006_create_connected_models.sql
-- Purpose: Create the connected_models table with encrypted API key storage

CREATE TABLE connected_models (
  id                UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
  persona_id        UUID          NOT NULL REFERENCES personas(id) ON DELETE CASCADE,
  provider          VARCHAR(64)   NOT NULL,
  model_identifier  VARCHAR(128)  NOT NULL,
  api_key_encrypted TEXT          NOT NULL,
  endpoint_url      VARCHAR(512),
  sync_enabled      BOOLEAN       NOT NULL DEFAULT TRUE,
  last_synced_at    TIMESTAMPTZ,
  created_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  deleted_at        TIMESTAMPTZ
);

-- Trigger to auto-update updated_at
CREATE TRIGGER connected_models_set_updated_at
  BEFORE UPDATE ON connected_models
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Index for lookups by persona
CREATE INDEX idx_connected_models_persona_id
  ON connected_models (persona_id)
  WHERE deleted_at IS NULL;

-- Index for lookups by provider
CREATE INDEX idx_connected_models_provider
  ON connected_models (provider)
  WHERE deleted_at IS NULL;

-- Composite index for persona + provider uniqueness when not deleted
CREATE UNIQUE INDEX uq_connected_models_persona_provider_model
  ON connected_models (persona_id, provider, model_identifier)
  WHERE deleted_at IS NULL;

-- Comment on encrypted column for documentation
COMMENT ON COLUMN connected_models.api_key_encrypted IS
  'API key encrypted using pgcrypto pgp_sym_encrypt; decrypt with pgp_sym_decrypt using the application encryption key from APP_ENCRYPTION_KEY env var';