-- Migration: 20240101000000_create_employee_baselines.sql
-- Purpose: Create the employee_baselines table for storing per-employee
--          behavioral baseline feature vectors and human-readable summaries,
--          along with indexes optimized for user_id, org_id, and current
--          baseline lookups.

BEGIN;

CREATE TABLE IF NOT EXISTS employee_baselines (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  org_id           UUID        NOT NULL,
  computed_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  period_start     TIMESTAMPTZ NOT NULL,
  period_end       TIMESTAMPTZ NOT NULL,
  activity_days    INTEGER     NOT NULL,
  feature_vector   JSONB       NOT NULL,
  summary          JSONB       NOT NULL,
  is_current       BOOLEAN     NOT NULL DEFAULT true,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for lookups by user (e.g. fetching all baselines for a user)
CREATE INDEX IF NOT EXISTS idx_employee_baselines_user_id
  ON employee_baselines(user_id);

-- Index for org-scoped queries (e.g. listing all baselines within an org)
CREATE INDEX IF NOT EXISTS idx_employee_baselines_org_id
  ON employee_baselines(org_id);

-- Partial index for fast "get current baseline for user" queries.
-- Only indexes rows where is_current = true, keeping the index small
-- as older baselines are marked is_current = false over time.
CREATE INDEX IF NOT EXISTS idx_employee_baselines_current
  ON employee_baselines(user_id, is_current)
  WHERE is_current = true;

-- Additional composite index to support org-wide current-baseline scans
-- (e.g. finding all users in an org whose current baseline is stale).
CREATE INDEX IF NOT EXISTS idx_employee_baselines_org_current
  ON employee_baselines(org_id, computed_at)
  WHERE is_current = true;

COMMIT;