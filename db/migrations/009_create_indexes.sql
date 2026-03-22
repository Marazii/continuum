-- Migration 009: Create all performance and lookup indexes
-- Covers: users, lmef_profiles, profile_versions, personas, connected_models, audit_log, migration_history

-- ============================================================
-- USERS
-- ============================================================

-- Fast lookup by email_hash (used for login / dedup checks)
CREATE INDEX IF NOT EXISTS idx_users_email_hash
  ON users (email_hash);

-- Filter active, non-deleted users
CREATE INDEX IF NOT EXISTS idx_users_is_active_deleted_at
  ON users (is_active, deleted_at)
  WHERE deleted_at IS NULL;

-- Soft-delete queries
CREATE INDEX IF NOT EXISTS idx_users_deleted_at
  ON users (deleted_at)
  WHERE deleted_at IS NOT NULL;

-- Created-at range queries / pagination
CREATE INDEX IF NOT EXISTS idx_users_created_at
  ON users (created_at DESC);

-- ============================================================
-- LMEF_PROFILES
-- ============================================================

-- All profiles belonging to a user
CREATE INDEX IF NOT EXISTS idx_lmef_profiles_user_id
  ON lmef_profiles (user_id);

-- Active (non-deleted) profiles per user
CREATE INDEX IF NOT EXISTS idx_lmef_profiles_user_id_active
  ON lmef_profiles (user_id, deleted_at)
  WHERE deleted_at IS NULL;

-- Lookup by privacy level (e.g. fetch all PUBLIC profiles)
CREATE INDEX IF NOT EXISTS idx_lmef_profiles_privacy_level
  ON lmef_profiles (privacy_level)
  WHERE deleted_at IS NULL;

-- Schema version — useful for migrations / compatibility checks
CREATE INDEX IF NOT EXISTS idx_lmef_profiles_schema_version
  ON lmef_profiles (schema_version);

-- Soft-delete queries
CREATE INDEX IF NOT EXISTS idx_lmef_profiles_deleted_at
  ON lmef_profiles (deleted_at)
  WHERE deleted_at IS NOT NULL;

-- Created-at range queries / pagination
CREATE INDEX IF NOT EXISTS idx_lmef_profiles_created_at
  ON lmef_profiles (created_at DESC);

-- ============================================================
-- PROFILE_VERSIONS
-- ============================================================

-- All versions for a given profile (most common query pattern)
CREATE INDEX IF NOT EXISTS idx_profile_versions_profile_id
  ON profile_versions (profile_id);

-- Latest version lookup: profile + version_number descending
CREATE INDEX IF NOT EXISTS idx_profile_versions_profile_id_version_number
  ON profile_versions (profile_id, version_number DESC);

-- Audit: who created versions
CREATE INDEX IF NOT EXISTS idx_profile_versions_created_by
  ON profile_versions (created_by);

-- Time-range queries on version history
CREATE INDEX IF NOT EXISTS idx_profile_versions_created_at
  ON profile_versions (created_at DESC);

-- Checksum lookup (integrity verification)
CREATE INDEX IF NOT EXISTS idx_profile_versions_checksum
  ON profile_versions (checksum);

-- JSONB GIN indexes for querying inside dimension blobs
CREATE INDEX IF NOT EXISTS idx_profile_versions_factual_profile_gin
  ON profile_versions USING GIN (factual_profile jsonb_path_ops);

CREATE INDEX IF NOT EXISTS idx_profile_versions_reasoning_style_gin
  ON profile_versions USING GIN (reasoning_style jsonb_path_ops);

CREATE INDEX IF NOT EXISTS idx_profile_versions_communication_profile_gin
  ON profile_versions USING GIN (communication_profile jsonb_path_ops);

CREATE INDEX IF NOT EXISTS idx_profile_versions_knowledge_graph_gin
  ON profile_versions USING GIN (knowledge_graph jsonb_path_ops);

CREATE INDEX IF NOT EXISTS idx_profile_versions_privacy_metadata_gin
  ON profile_versions USING GIN (privacy_metadata jsonb_path_ops);

-- ============================================================
-- PERSONAS
-- ============================================================

-- All personas for a user
CREATE INDEX IF NOT EXISTS idx_personas_user_id
  ON personas (user_id);

-- All personas linked to a specific LMEF profile
CREATE INDEX IF NOT EXISTS idx_personas_profile_id
  ON personas (profile_id);

-- Composite: user + profile (frequent join pattern)
CREATE INDEX IF NOT EXISTS idx_personas_user_id_profile_id
  ON personas (user_id, profile_id);

-- Active personas per user
CREATE INDEX IF NOT EXISTS idx_personas_user_id_active
  ON personas (user_id, is_active)
  WHERE is_active = TRUE AND deleted_at IS NULL;

-- Context tag array lookups using GIN
CREATE INDEX IF NOT EXISTS idx_personas_context_tags_gin
  ON personas USING GIN (context_tags);

-- Soft-delete queries
CREATE INDEX IF NOT EXISTS idx_personas_deleted_at
  ON personas (deleted_at)
  WHERE deleted_at IS NOT NULL;

-- Created-at range queries / pagination
CREATE INDEX IF NOT EXISTS idx_personas_created_at
  ON personas (created_at DESC);

-- ============================================================
-- CONNECTED_MODELS
-- ============================================================

-- All connected models for a persona
CREATE INDEX IF NOT EXISTS idx_connected_models_persona_id
  ON connected_models (persona_id);

-- Lookup by provider (e.g. all "openai" connections)
CREATE INDEX IF NOT EXISTS idx_connected_models_provider
  ON connected_models (provider);

-- Composite: persona + provider (unique model per provider per persona)
CREATE INDEX IF NOT EXISTS idx_connected_models_persona_id_provider
  ON connected_models (persona_id, provider)
  WHERE deleted_at IS NULL;

-- Sync-enabled models that need syncing
CREATE INDEX IF NOT EXISTS idx_connected_models_sync_enabled
  ON connected_models (sync_enabled, last_synced_at)
  WHERE sync_enabled = TRUE AND deleted_at IS NULL;

-- Last synced time for sync scheduler queries
CREATE INDEX IF NOT EXISTS idx_connected_models_last_synced_at
  ON connected_models (last_synced_at ASC NULLS FIRST)
  WHERE sync_enabled = TRUE AND deleted_at IS NULL;

-- Soft-delete queries
CREATE INDEX IF NOT EXISTS idx_connected_models_deleted_at
  ON connected_models (deleted_at)
  WHERE deleted_at IS NOT NULL;

-- Created-at range queries / pagination
CREATE INDEX IF NOT EXISTS idx_connected_models_created_at
  ON connected_models (created_at DESC);

-- ============================================================
-- AUDIT_LOG
-- ============================================================

-- All audit entries for a user
CREATE INDEX IF NOT EXISTS idx_audit_log_user_id
  ON audit_log (user_id);

-- Lookup by action type (e.g. "PROFILE_VERSION_CREATED")
CREATE INDEX IF NOT EXISTS idx_audit_log_action
  ON audit_log (action);

-- Lookup by entity type + entity id (reconstruct history of any entity)
CREATE INDEX IF NOT EXISTS idx_audit_log_entity_type_entity_id
  ON audit_log (entity_type, entity_id);

-- Entity id alone (cross-type entity lookups)
CREATE INDEX IF NOT EXISTS idx_audit_log_entity_id
  ON audit_log (entity_id);

-- Time-based audit queries (most audit reads are recent-first)
CREATE INDEX IF NOT EXISTS idx_audit_log_created_at
  ON audit_log (created_at DESC);

-- Composite: user + action + time (user activity feed)
CREATE INDEX IF NOT EXISTS idx_audit_log_user_id_action_created_at
  ON audit_log (user_id, action, created_at DESC)
  WHERE user_id IS NOT NULL;

-- User_agent_hash for security / device fingerprinting lookups
CREATE INDEX IF NOT EXISTS idx_audit_log_user_agent_hash
  ON audit_log (user_agent_hash)
  WHERE user_agent_hash IS NOT NULL;

-- ============================================================
-- MIGRATION_HISTORY
-- ============================================================

-- Lookup by migration name (already unique, but explicit index for speed)
CREATE INDEX IF NOT EXISTS idx_migration_history_migration_name
  ON migration_history (migration_name);

-- Applied-at ordering (list migrations in order)
CREATE INDEX IF NOT EXISTS idx_migration_history_applied_at
  ON migration_history (applied_at DESC);