CREATE TABLE restore_log (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id      UUID NOT NULL REFERENCES users(id),
  employee_id   UUID NOT NULL REFERENCES users(id),
  snapshot_id   UUID NOT NULL,
  pre_restore_version_id UUID REFERENCES profile_versions(id),
  propagation_results JSONB NOT NULL DEFAULT '[]',
  status        TEXT NOT NULL CHECK (status IN ('success','partial','failed')),
  error_message TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_restore_log_employee_id ON restore_log(employee_id);
CREATE INDEX idx_restore_log_admin_id    ON restore_log(admin_id);
CREATE INDEX idx_restore_log_snapshot_id ON restore_log(snapshot_id);