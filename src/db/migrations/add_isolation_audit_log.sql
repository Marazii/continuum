-- Migration: Add isolation_audit_log table
-- Purpose: Track persona lifecycle events and context switch events for security auditing
-- Created: persona management service implementation

BEGIN;

-- Create enum type for audit event types
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'persona_audit_event_type') THEN
    CREATE TYPE persona_audit_event_type AS ENUM (
      'PERSONA_CREATED',
      'PERSONA_UPDATED',
      'PERSONA_DELETED',
      'PERSONA_SWITCHED',
      'ISOLATION_CHECK'
    );
  END IF;
END
$$;

-- Create the isolation_audit_log table
CREATE TABLE IF NOT EXISTS isolation_audit_log (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type     persona_audit_event_type NOT NULL,
  user_id        UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  persona_id     UUID        NOT NULL,
  metadata       JSONB       DEFAULT '{}',
  timestamp      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index on user_id for fast per-user audit log queries
CREATE INDEX IF NOT EXISTS idx_isolation_audit_log_user_id
  ON isolation_audit_log (user_id);

-- Index on persona_id for fast per-persona audit log queries
CREATE INDEX IF NOT EXISTS idx_isolation_audit_log_persona_id
  ON isolation_audit_log (persona_id);

-- Composite index for filtering by user + event type (common query pattern)
CREATE INDEX IF NOT EXISTS idx_isolation_audit_log_user_event
  ON isolation_audit_log (user_id, event_type);

-- Index on timestamp for time-range queries and ordering
CREATE INDEX IF NOT EXISTS idx_isolation_audit_log_timestamp
  ON isolation_audit_log (timestamp DESC);

-- Index on event_type for filtering by event category
CREATE INDEX IF NOT EXISTS idx_isolation_audit_log_event_type
  ON isolation_audit_log (event_type);

-- Add columns to personas table if they don't exist yet
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'personas' AND column_name = 'encryption_key_id'
  ) THEN
    ALTER TABLE personas ADD COLUMN encryption_key_id TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'personas' AND column_name = 'encryption_key_enc'
  ) THEN
    ALTER TABLE personas ADD COLUMN encryption_key_enc TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'personas' AND column_name = 'metadata'
  ) THEN
    ALTER TABLE personas ADD COLUMN metadata JSONB DEFAULT '{}';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'personas' AND column_name = 'is_deleted'
  ) THEN
    ALTER TABLE personas ADD COLUMN is_deleted BOOLEAN NOT NULL DEFAULT false;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'personas' AND column_name = 'deleted_at'
  ) THEN
    ALTER TABLE personas ADD COLUMN deleted_at TIMESTAMPTZ;
  END IF;
END
$$;

-- Index on personas.user_id + is_deleted for soft-delete aware queries
CREATE INDEX IF NOT EXISTS idx_personas_user_id_not_deleted
  ON personas (user_id, is_deleted)
  WHERE is_deleted = false;

-- Index on personas.is_active + user_id for active persona lookups
CREATE INDEX IF NOT EXISTS idx_personas_user_id_is_active
  ON personas (user_id, is_active)
  WHERE is_active = true;

-- Add a comment describing the table purpose
COMMENT ON TABLE isolation_audit_log IS
  'Audit log for persona lifecycle events (create/update/delete) and session context switches. '
  'Ensures traceability of cross-persona isolation enforcement.';

COMMENT ON COLUMN isolation_audit_log.event_type IS
  'Type of persona event: PERSONA_CREATED, PERSONA_UPDATED, PERSONA_DELETED, PERSONA_SWITCHED, ISOLATION_CHECK';

COMMENT ON COLUMN isolation_audit_log.user_id IS
  'The user who triggered the event; references users(id)';

COMMENT ON COLUMN isolation_audit_log.persona_id IS
  'The persona affected by the event; not a FK to allow logging of deleted personas';

COMMENT ON COLUMN isolation_audit_log.metadata IS
  'Arbitrary JSON metadata for the event (e.g., previous persona id on switch, changed fields on update)';

COMMENT ON COLUMN isolation_audit_log.timestamp IS
  'When the event occurred (application-supplied, may differ from created_at on replay)';

COMMENT ON COLUMN isolation_audit_log.created_at IS
  'When the audit row was inserted into the database';

COMMIT;