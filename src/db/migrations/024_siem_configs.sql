-- Migration 024: SIEM configuration and event queue tables
-- Creates siem_configs and siem_event_queue tables with appropriate indexes

CREATE TABLE siem_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  provider VARCHAR(32) NOT NULL CHECK (provider IN ('splunk', 'sentinel')),
  enabled BOOLEAN NOT NULL DEFAULT true,
  display_name VARCHAR(255) NOT NULL,
  -- encrypted JSON blob of provider-specific credentials
  credentials_enc TEXT NOT NULL,
  -- JSON: configurable event type mapping
  event_mapping JSONB NOT NULL DEFAULT '{}',
  -- JSON: provider-specific endpoint config (non-secret)
  endpoint_config JSONB NOT NULL DEFAULT '{}',
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_siem_configs_org_id ON siem_configs(org_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_siem_configs_provider ON siem_configs(provider) WHERE deleted_at IS NULL;

CREATE TABLE siem_event_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  siem_config_id UUID NOT NULL REFERENCES siem_configs(id) ON DELETE CASCADE,
  event_type VARCHAR(64) NOT NULL,
  payload JSONB NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sending','sent','failed','dead')),
  attempts INT NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at TIMESTAMPTZ,
  next_retry_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_siem_queue_pending ON siem_event_queue(next_retry_at) WHERE status IN ('pending','sending');
CREATE INDEX idx_siem_queue_config ON siem_event_queue(siem_config_id, status);