-- Migration: 008_create_migration_history.sql
-- Purpose: Create the migration_history table for tracking applied migrations

CREATE TABLE IF NOT EXISTS migration_history (
  id              SERIAL        PRIMARY KEY,
  migration_name  VARCHAR(256)  NOT NULL UNIQUE,
  applied_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  checksum        VARCHAR(64)   NOT NULL,
  execution_ms    INTEGER       NOT NULL
);

-- Index for fast lookup by migration name
CREATE INDEX IF NOT EXISTS idx_migration_history_migration_name
  ON migration_history (migration_name);

-- Index for ordering by application time
CREATE INDEX IF NOT EXISTS idx_migration_history_applied_at
  ON migration_history (applied_at DESC);

-- Record this migration itself
INSERT INTO migration_history (migration_name, checksum, execution_ms)
VALUES (
  '008_create_migration_history.sql',
  encode(digest('008_create_migration_history', 'sha256'), 'hex'),
  0
)
ON CONFLICT (migration_name) DO NOTHING;