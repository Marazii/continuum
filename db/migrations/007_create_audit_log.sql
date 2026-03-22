-- Migration 007: Create audit_log table
-- Purpose: Records all significant system events and user actions with
--          encrypted payload and IP address columns for PII protection.

CREATE TABLE audit_log (
  id                       UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id                  UUID          REFERENCES users(id) ON DELETE SET NULL,
  action                   VARCHAR(128)  NOT NULL,
  entity_type              VARCHAR(64)   NOT NULL,
  entity_id                UUID          NOT NULL,
  payload_encrypted        TEXT,         -- pgcrypto encrypted JSON diff/payload
  ip_address_encrypted     TEXT,         -- pgcrypto encrypted IPv4/IPv6 address
  user_agent_hash          VARCHAR(64),  -- SHA-256 hash of user-agent string
  created_at               TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- audit_log is append-only; no updated_at trigger needed

-- Index for efficient lookup of all audit entries for a specific user
CREATE INDEX idx_audit_log_user_id
  ON audit_log (user_id)
  WHERE user_id IS NOT NULL;

-- Index for efficient lookup of all audit entries for a specific entity
CREATE INDEX idx_audit_log_entity
  ON audit_log (entity_type, entity_id);

-- Index for time-based queries and log rotation / archiving
CREATE INDEX idx_audit_log_created_at
  ON audit_log (created_at DESC);

-- Index for action-based filtering (e.g. "show all PROFILE_VERSION_CREATED events")
CREATE INDEX idx_audit_log_action
  ON audit_log (action);

-- Composite index for common access pattern: user + time range
CREATE INDEX idx_audit_log_user_created_at
  ON audit_log (user_id, created_at DESC)
  WHERE user_id IS NOT NULL;