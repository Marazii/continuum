-- Migration: 20240801000001_create_backup_schedules.sql
-- Creates backup_schedules and lmef_backup_snapshots tables with indexes

BEGIN;

CREATE TABLE IF NOT EXISTS backup_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES users(id),
  cron_expression VARCHAR(100) NOT NULL,
  retention_days INTEGER NOT NULL DEFAULT 30,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_run_at TIMESTAMPTZ,
  next_run_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_backup_schedules_org_id
  ON backup_schedules(org_id);

CREATE INDEX IF NOT EXISTS idx_backup_schedules_next_run
  ON backup_schedules(next_run_at)
  WHERE is_active = TRUE;

CREATE TABLE IF NOT EXISTS lmef_backup_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_id UUID NOT NULL REFERENCES backup_schedules(id) ON DELETE CASCADE,
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  employee_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES lmef_profiles(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  snapshot_data JSONB NOT NULL,
  snapshot_hash VARCHAR(64) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lmef_backup_snapshots_org
  ON lmef_backup_snapshots(org_id);

CREATE INDEX IF NOT EXISTS idx_lmef_backup_snapshots_employee
  ON lmef_backup_snapshots(employee_user_id);

CREATE INDEX IF NOT EXISTS idx_lmef_backup_snapshots_schedule
  ON lmef_backup_snapshots(schedule_id);

CREATE INDEX IF NOT EXISTS idx_lmef_backup_snapshots_expires
  ON lmef_backup_snapshots(expires_at);

COMMIT;