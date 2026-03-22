-- Migration: 023_anomaly_alerts.sql
-- Creates alert_rules and anomaly_alerts tables with indexes
-- Note: alert_rules must be created before anomaly_alerts due to FK reference

CREATE TABLE alert_rules (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id              UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name                VARCHAR(255) NOT NULL,
  description         TEXT,
  anomaly_threshold   NUMERIC(5,4) NOT NULL DEFAULT 0.7000,
  confidence_minimum  NUMERIC(5,4) NOT NULL DEFAULT 0.5000,
  event_types         TEXT[] NOT NULL DEFAULT ARRAY['migration.completed','relay.session.created'],
  escalation_rules    JSONB NOT NULL DEFAULT '{}',
  enabled             BOOLEAN NOT NULL DEFAULT TRUE,
  created_by          UUID NOT NULL REFERENCES users(id),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE anomaly_alerts (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id               UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  employee_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rule_id              UUID REFERENCES alert_rules(id) ON DELETE SET NULL,
  event_type           VARCHAR(64) NOT NULL,
  event_payload        JSONB NOT NULL DEFAULT '{}',
  anomaly_score        NUMERIC(5,4) NOT NULL,
  confidence_score     NUMERIC(5,4) NOT NULL,
  deviation_description TEXT NOT NULL,
  dimension_scores     JSONB NOT NULL DEFAULT '{}',
  dominant_dimension   VARCHAR(128),
  status               VARCHAR(32) NOT NULL DEFAULT 'open',
  acknowledged_by      UUID REFERENCES users(id),
  acknowledged_at      TIMESTAMPTZ,
  escalated            BOOLEAN NOT NULL DEFAULT FALSE,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_anomaly_alerts_org_id ON anomaly_alerts(org_id);
CREATE INDEX idx_anomaly_alerts_employee_id ON anomaly_alerts(employee_id);
CREATE INDEX idx_anomaly_alerts_status ON anomaly_alerts(status);
CREATE INDEX idx_anomaly_alerts_created_at ON anomaly_alerts(created_at DESC);
CREATE INDEX idx_alert_rules_org_id ON alert_rules(org_id);