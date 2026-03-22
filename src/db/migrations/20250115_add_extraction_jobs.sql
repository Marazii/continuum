-- Migration: 20250115_add_extraction_jobs.sql
-- Creates the extraction_jobs table with all required columns and indexes

BEGIN;

CREATE TABLE IF NOT EXISTS extraction_jobs (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  upload_id     UUID NOT NULL DEFAULT gen_random_uuid(),
  state         TEXT NOT NULL DEFAULT 'waiting'
                  CHECK (state IN ('waiting', 'active', 'completed', 'failed', 'delayed')),
  progress      INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  profile_id    UUID REFERENCES lmef_profiles(id),
  file_path     TEXT NOT NULL,
  error_message TEXT,
  tokens_used   INTEGER,
  duration_ms   INTEGER,
  bull_job_id   TEXT,
  requested_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_extraction_jobs_user_id
  ON extraction_jobs(user_id);

CREATE INDEX IF NOT EXISTS idx_extraction_jobs_state
  ON extraction_jobs(state);

CREATE INDEX IF NOT EXISTS idx_extraction_jobs_bull_job_id
  ON extraction_jobs(bull_job_id)
  WHERE bull_job_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_extraction_jobs_profile_id
  ON extraction_jobs(profile_id)
  WHERE profile_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_extraction_jobs_user_state
  ON extraction_jobs(user_id, state);

CREATE INDEX IF NOT EXISTS idx_extraction_jobs_created_at
  ON extraction_jobs(created_at DESC);

-- Trigger to automatically update updated_at on row modification
CREATE OR REPLACE FUNCTION update_extraction_jobs_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_extraction_jobs_updated_at
  BEFORE UPDATE ON extraction_jobs
  FOR EACH ROW
  EXECUTE FUNCTION update_extraction_jobs_updated_at();

COMMIT;