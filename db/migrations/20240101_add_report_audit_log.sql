-- Migration: 20240101_add_report_audit_log.sql
-- Purpose: Create the report_audit_log table with org and user foreign keys and indexes
-- This table tracks every compliance report generation event for audit trail purposes

BEGIN;

-- Create the report_audit_log table
CREATE TABLE IF NOT EXISTS report_audit_log (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  generated_by  UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  report_id     UUID NOT NULL,
  period_from   TIMESTAMPTZ NOT NULL,
  period_to     TIMESTAMPTZ NOT NULL,
  format        VARCHAR(10) NOT NULL CHECK (format IN ('pdf', 'json', 'both')),
  record_count  INTEGER NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index on org_id for fast org-scoped lookups
CREATE INDEX IF NOT EXISTS idx_report_audit_log_org_id
  ON report_audit_log(org_id);

-- Index on created_at for time-range queries
CREATE INDEX IF NOT EXISTS idx_report_audit_log_created_at
  ON report_audit_log(created_at);

-- Index on generated_by for user-scoped lookups
CREATE INDEX IF NOT EXISTS idx_report_audit_log_generated_by
  ON report_audit_log(generated_by);

-- Index on report_id for direct report lookups
CREATE INDEX IF NOT EXISTS idx_report_audit_log_report_id
  ON report_audit_log(report_id);

-- Composite index for org + time range queries (common access pattern)
CREATE INDEX IF NOT EXISTS idx_report_audit_log_org_created
  ON report_audit_log(org_id, created_at DESC);

-- Composite index for org + period queries
CREATE INDEX IF NOT EXISTS idx_report_audit_log_org_period
  ON report_audit_log(org_id, period_from, period_to);

-- Add table comment for documentation
COMMENT ON TABLE report_audit_log IS
  'Audit trail of compliance report generation events. Records each time a GDPR/CCPA compliance report is generated for an organization, including who generated it, the time period covered, and the output format.';

COMMENT ON COLUMN report_audit_log.id IS
  'Unique identifier for this audit log entry';

COMMENT ON COLUMN report_audit_log.org_id IS
  'Foreign key to organizations table — the org for which the report was generated';

COMMENT ON COLUMN report_audit_log.generated_by IS
  'Foreign key to users table — the admin user who triggered report generation';

COMMENT ON COLUMN report_audit_log.report_id IS
  'UUID of the generated compliance report (matches ComplianceReport.reportId in application layer)';

COMMENT ON COLUMN report_audit_log.period_from IS
  'Start of the reporting period (inclusive)';

COMMENT ON COLUMN report_audit_log.period_to IS
  'End of the reporting period (inclusive)';

COMMENT ON COLUMN report_audit_log.format IS
  'Output format of the generated report: pdf, json, or both';

COMMENT ON COLUMN report_audit_log.record_count IS
  'Number of data subject records included in the report';

COMMENT ON COLUMN report_audit_log.created_at IS
  'Timestamp when this audit log entry was created (i.e., when the report was generated)';

-- Record this migration in migration_history if the table exists
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'migration_history'
  ) THEN
    INSERT INTO migration_history (id, migration_name, applied_at)
    VALUES (
      gen_random_uuid(),
      '20240101_add_report_audit_log',
      NOW()
    )
    ON CONFLICT DO NOTHING;
  END IF;
END;
$$;

COMMIT;