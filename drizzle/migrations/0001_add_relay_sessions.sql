-- Migration: Add relay_sessions table
-- Created for BridgeAI Live Context Relay Service
-- Manual fallback migration (drizzle-kit commands unavailable in this environment)

CREATE TABLE IF NOT EXISTS "relay_sessions" (
  "id"               uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id"          uuid NOT NULL REFERENCES users(id),
  "persona_id"       uuid REFERENCES personas(id),
  "source_model"     varchar(64) NOT NULL,
  "target_model"     varchar(64) NOT NULL,
  "status"           varchar(32) NOT NULL,
  "snapshot_hash"    varchar(64),
  "context_snapshot" jsonb,
  "error_message"    text,
  "started_at"       timestamp NOT NULL DEFAULT now(),
  "completed_at"     timestamp,
  "duration_ms"      integer
);

ALTER TABLE "relay_sessions"
  ADD CONSTRAINT "relay_sessions_user_id_users_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION
    NOT VALID;

ALTER TABLE "relay_sessions"
  VALIDATE CONSTRAINT "relay_sessions_user_id_users_id_fk";

ALTER TABLE "relay_sessions"
  ADD CONSTRAINT "relay_sessions_persona_id_personas_id_fk"
    FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE NO ACTION ON UPDATE NO ACTION
    NOT VALID;

ALTER TABLE "relay_sessions"
  VALIDATE CONSTRAINT "relay_sessions_persona_id_personas_id_fk";