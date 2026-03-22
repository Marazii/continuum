-- Migration: 003_create_lmef_profiles.sql
-- Purpose: Create the lmef_profiles table with privacy_level enum and
--          a partial unique index to enforce one primary profile per user.

CREATE TYPE privacy_level AS ENUM ('PRIVATE', 'SHARED', 'PUBLIC');

CREATE TABLE lmef_profiles (
  id             UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id        UUID          NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  schema_version VARCHAR(16)   NOT NULL DEFAULT '1.0',
  profile_name   VARCHAR(128)  NOT NULL,
  is_primary     BOOLEAN       NOT NULL DEFAULT FALSE,
  privacy_level  privacy_level NOT NULL DEFAULT 'PRIVATE',
  created_at     TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  deleted_at     TIMESTAMPTZ
);

-- Enforce that each user can have at most one active primary profile.
-- The partial index only applies to rows where is_primary = TRUE and
-- deleted_at IS NULL, so soft-deleted primaries do not block new ones.
CREATE UNIQUE INDEX uq_lmef_profiles_primary_per_user
  ON lmef_profiles (user_id)
  WHERE is_primary = TRUE AND deleted_at IS NULL;

-- Reuse the set_updated_at() function created in 002_create_users.sql
CREATE TRIGGER lmef_profiles_set_updated_at
  BEFORE UPDATE ON lmef_profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();