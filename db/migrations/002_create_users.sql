-- Migration: 002_create_users.sql
-- Purpose: Create the users table with encrypted PII columns and updated_at trigger

CREATE TABLE users (
  id                     UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  email_encrypted        TEXT        NOT NULL UNIQUE,
  email_hash             VARCHAR(64) NOT NULL UNIQUE,
  username               VARCHAR(64) NOT NULL UNIQUE,
  display_name_encrypted TEXT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at             TIMESTAMPTZ,
  is_active              BOOLEAN     NOT NULL DEFAULT TRUE
);

-- Function to auto-update updated_at timestamp on any row modification
-- Defined here so subsequent migrations can reuse it for their own triggers
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger: automatically update updated_at before any UPDATE on users
CREATE TRIGGER users_set_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Comment documentation for encrypted columns
COMMENT ON TABLE users IS 'Core user accounts table. PII fields (email, display_name) are encrypted at rest using pgcrypto (pgp_sym_encrypt). email_hash stores a SHA-256 hex digest for constant-time equality lookups without decryption.';
COMMENT ON COLUMN users.email_encrypted IS 'pgp_sym_encrypt(email, app_secret_key) — application layer encrypts before INSERT/UPDATE';
COMMENT ON COLUMN users.email_hash IS 'encode(digest(lower(trim(email)), ''sha256''), ''hex'') — for unique lookups without decryption';
COMMENT ON COLUMN users.display_name_encrypted IS 'pgp_sym_encrypt(display_name, app_secret_key) — nullable, encrypted display name';
COMMENT ON COLUMN users.deleted_at IS 'Soft-delete timestamp. NULL means the record is active.';