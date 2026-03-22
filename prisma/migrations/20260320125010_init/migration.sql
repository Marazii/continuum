-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lmef_profiles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "factual_profile" JSONB NOT NULL DEFAULT '{}',
    "reasoning_style" JSONB NOT NULL DEFAULT '{}',
    "communication_profile" JSONB NOT NULL DEFAULT '{}',
    "knowledge_graph" JSONB NOT NULL DEFAULT '{}',
    "emotional_fingerprint" JSONB NOT NULL DEFAULT '{}',
    "privacy_metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "lmef_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "personas" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "lmef_profile_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "encryption_key_id" TEXT,
    "encryption_key_enc" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "personas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "isolation_audit_logs" (
    "id" UUID NOT NULL,
    "event_type" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "persona_id" UUID NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "timestamp" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "isolation_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "lmef_profiles_user_id_idx" ON "lmef_profiles"("user_id");

-- CreateIndex
CREATE INDEX "personas_user_id_idx" ON "personas"("user_id");

-- CreateIndex
CREATE INDEX "personas_user_id_is_active_idx" ON "personas"("user_id", "is_active");

-- CreateIndex
CREATE INDEX "personas_user_id_is_deleted_idx" ON "personas"("user_id", "is_deleted");

-- CreateIndex
CREATE INDEX "isolation_audit_logs_user_id_idx" ON "isolation_audit_logs"("user_id");

-- CreateIndex
CREATE INDEX "isolation_audit_logs_persona_id_idx" ON "isolation_audit_logs"("persona_id");

-- CreateIndex
CREATE INDEX "isolation_audit_logs_user_id_timestamp_idx" ON "isolation_audit_logs"("user_id", "timestamp");

-- AddForeignKey
ALTER TABLE "lmef_profiles" ADD CONSTRAINT "lmef_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "personas" ADD CONSTRAINT "personas_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "personas" ADD CONSTRAINT "personas_lmef_profile_id_fkey" FOREIGN KEY ("lmef_profile_id") REFERENCES "lmef_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "isolation_audit_logs" ADD CONSTRAINT "isolation_audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "isolation_audit_logs" ADD CONSTRAINT "isolation_audit_logs_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
