import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Add columns to users table if they don't exist
  // We use raw SQL with IF NOT EXISTS to be idempotent
  await knex.raw(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;
  `);

  await knex.raw(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
  `);

  await knex.raw(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS oauth_provider VARCHAR(50);
  `);

  await knex.raw(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS oauth_provider_id VARCHAR(255);
  `);

  await knex.raw(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS tier VARCHAR(20) NOT NULL DEFAULT 'free';
  `);

  await knex.raw(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS display_name VARCHAR(255);
  `);

  await knex.raw(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
  `);

  await knex.raw(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
  `);

  // Create refresh_tokens table
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      revoked_at TIMESTAMPTZ,
      user_agent TEXT,
      ip_address INET
    );
  `);

  await knex.raw(`
    CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens(user_id);
  `);

  await knex.raw(`
    CREATE INDEX IF NOT EXISTS idx_refresh_tokens_token_hash ON refresh_tokens(token_hash);
  `);

  // Create email_verifications table
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS email_verifications (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TIMESTAMPTZ NOT NULL,
      used_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await knex.raw(`
    CREATE INDEX IF NOT EXISTS idx_email_verifications_user_id ON email_verifications(user_id);
  `);

  await knex.raw(`
    CREATE INDEX IF NOT EXISTS idx_email_verifications_token_hash ON email_verifications(token_hash);
  `);

  // Create password_resets table
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS password_resets (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TIMESTAMPTZ NOT NULL,
      used_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await knex.raw(`
    CREATE INDEX IF NOT EXISTS idx_password_resets_user_id ON password_resets(user_id);
  `);

  await knex.raw(`
    CREATE INDEX IF NOT EXISTS idx_password_resets_token_hash ON password_resets(token_hash);
  `);
}

export async function down(knex: Knex): Promise<void> {
  // Drop indexes first
  await knex.raw(`DROP INDEX IF EXISTS idx_password_resets_token_hash;`);
  await knex.raw(`DROP INDEX IF EXISTS idx_password_resets_user_id;`);
  await knex.raw(`DROP INDEX IF EXISTS idx_email_verifications_token_hash;`);
  await knex.raw(`DROP INDEX IF EXISTS idx_email_verifications_user_id;`);
  await knex.raw(`DROP INDEX IF EXISTS idx_refresh_tokens_token_hash;`);
  await knex.raw(`DROP INDEX IF EXISTS idx_refresh_tokens_user_id;`);

  // Drop tables
  await knex.raw(`DROP TABLE IF EXISTS password_resets;`);
  await knex.raw(`DROP TABLE IF EXISTS email_verifications;`);
  await knex.raw(`DROP TABLE IF EXISTS refresh_tokens;`);

  // Remove added columns from users table
  // Note: We use IF EXISTS to be safe
  await knex.raw(`ALTER TABLE users DROP COLUMN IF EXISTS last_login_at;`);
  await knex.raw(`ALTER TABLE users DROP COLUMN IF EXISTS avatar_url;`);
  await knex.raw(`ALTER TABLE users DROP COLUMN IF EXISTS display_name;`);
  await knex.raw(`ALTER TABLE users DROP COLUMN IF EXISTS tier;`);
  await knex.raw(`ALTER TABLE users DROP COLUMN IF EXISTS oauth_provider_id;`);
  await knex.raw(`ALTER TABLE users DROP COLUMN IF EXISTS oauth_provider;`);
  await knex.raw(`ALTER TABLE users DROP COLUMN IF EXISTS password_hash;`);
  await knex.raw(`ALTER TABLE users DROP COLUMN IF EXISTS email_verified;`);
}