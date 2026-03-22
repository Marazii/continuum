import { Knex } from 'knex';

// ─── Row types (snake_case matching DB columns) ───────────────────────────────

interface RefreshTokenRow {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: Date;
  revoked: boolean;
  created_at: Date;
}

interface EmailVerificationTokenRow {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: Date;
  used: boolean;
  created_at: Date;
}

interface PasswordResetTokenRow {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: Date;
  used: boolean;
  created_at: Date;
}

interface OAuthAccountRow {
  id: string;
  user_id: string;
  provider: string;
  provider_user_id: string;
  access_token_encrypted: string | null;
  refresh_token_encrypted: string | null;
  created_at: Date;
}

// ─── Public model types (camelCase) ──────────────────────────────────────────

export interface RefreshToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revoked: boolean;
  createdAt: Date;
}

export interface EmailVerificationToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  used: boolean;
  createdAt: Date;
}

export interface PasswordResetToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  used: boolean;
  createdAt: Date;
}

export interface OAuthAccount {
  id: string;
  userId: string;
  provider: string;
  providerUserId: string;
  accessTokenEncrypted: string | null;
  refreshTokenEncrypted: string | null;
  createdAt: Date;
}

// ─── Mappers ─────────────────────────────────────────────────────────────────

function mapRefreshToken(row: RefreshTokenRow): RefreshToken {
  return {
    id: row.id,
    userId: row.user_id,
    tokenHash: row.token_hash,
    expiresAt: row.expires_at,
    revoked: row.revoked,
    createdAt: row.created_at,
  };
}

function mapEmailVerificationToken(row: EmailVerificationTokenRow): EmailVerificationToken {
  return {
    id: row.id,
    userId: row.user_id,
    tokenHash: row.token_hash,
    expiresAt: row.expires_at,
    used: row.used,
    createdAt: row.created_at,
  };
}

function mapPasswordResetToken(row: PasswordResetTokenRow): PasswordResetToken {
  return {
    id: row.id,
    userId: row.user_id,
    tokenHash: row.token_hash,
    expiresAt: row.expires_at,
    used: row.used,
    createdAt: row.created_at,
  };
}

function mapOAuthAccount(row: OAuthAccountRow): OAuthAccount {
  return {
    id: row.id,
    userId: row.user_id,
    provider: row.provider,
    providerUserId: row.provider_user_id,
    accessTokenEncrypted: row.access_token_encrypted,
    refreshTokenEncrypted: row.refresh_token_encrypted,
    createdAt: row.created_at,
  };
}

// ─── TokenModel ──────────────────────────────────────────────────────────────

export class TokenModel {
  constructor(private db: Knex) {}

  // ── refresh_tokens ──────────────────────────────────────────────────────────

  /**
   * Persist a new refresh token.
   * Caller should pass the hashed token (raw token is never stored).
   */
  async createRefreshToken(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<RefreshToken> {
    const rows = await this.db<RefreshTokenRow>('refresh_tokens')
      .insert({
        user_id: input.userId,
        token_hash: input.tokenHash,
        expires_at: input.expiresAt,
        revoked: false,
      })
      .returning('*');

    if (!rows || rows.length === 0) {
      throw new Error('Failed to create refresh token');
    }

    return mapRefreshToken(rows[0]);
  }

  /**
   * Look up a refresh token by its SHA-256 hash.
   * Returns null if not found.
   */
  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshToken | null> {
    const row = await this.db<RefreshTokenRow>('refresh_tokens')
      .where({ token_hash: tokenHash })
      .first();

    return row ? mapRefreshToken(row) : null;
  }

  /**
   * Find all active (non-revoked, non-expired) refresh tokens for a user.
   */
  async findActiveRefreshTokensByUserId(userId: string): Promise<RefreshToken[]> {
    const rows = await this.db<RefreshTokenRow>('refresh_tokens')
      .where({ user_id: userId, revoked: false })
      .where('expires_at', '>', this.db.fn.now())
      .orderBy('created_at', 'desc');

    return rows.map(mapRefreshToken);
  }

  /**
   * Mark a specific refresh token as revoked by its hash.
   */
  async revokeRefreshToken(tokenHash: string): Promise<void> {
    await this.db<RefreshTokenRow>('refresh_tokens')
      .where({ token_hash: tokenHash })
      .update({ revoked: true });
  }

  /**
   * Revoke all refresh tokens belonging to a user (e.g. on password change or logout-all).
   */
  async revokeAllRefreshTokensForUser(userId: string): Promise<void> {
    await this.db<RefreshTokenRow>('refresh_tokens')
      .where({ user_id: userId })
      .update({ revoked: true });
  }

  /**
   * Hard-delete expired or revoked refresh tokens for a user.
   * Useful for periodic cleanup.
   */
  async deleteExpiredRefreshTokens(userId?: string): Promise<number> {
    const query = this.db<RefreshTokenRow>('refresh_tokens').where((builder) => {
      builder.where('expires_at', '<', this.db.fn.now()).orWhere({ revoked: true });
    });

    if (userId) {
      query.andWhere({ user_id: userId });
    }

    return query.delete();
  }

  // ── email_verification_tokens ───────────────────────────────────────────────

  /**
   * Persist a new email verification token.
   */
  async createEmailVerificationToken(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<EmailVerificationToken> {
    const rows = await this.db<EmailVerificationTokenRow>('email_verification_tokens')
      .insert({
        user_id: input.userId,
        token_hash: input.tokenHash,
        expires_at: input.expiresAt,
        used: false,
      })
      .returning('*');

    if (!rows || rows.length === 0) {
      throw new Error('Failed to create email verification token');
    }

    return mapEmailVerificationToken(rows[0]);
  }

  /**
   * Look up an email verification token by its hash.
   */
  async findEmailVerificationTokenByHash(
    tokenHash: string
  ): Promise<EmailVerificationToken | null> {
    const row = await this.db<EmailVerificationTokenRow>('email_verification_tokens')
      .where({ token_hash: tokenHash })
      .first();

    return row ? mapEmailVerificationToken(row) : null;
  }

  /**
   * Find the most recent unused, non-expired email verification token for a user.
   */
  async findLatestEmailVerificationTokenByUserId(
    userId: string
  ): Promise<EmailVerificationToken | null> {
    const row = await this.db<EmailVerificationTokenRow>('email_verification_tokens')
      .where({ user_id: userId, used: false })
      .where('expires_at', '>', this.db.fn.now())
      .orderBy('created_at', 'desc')
      .first();

    return row ? mapEmailVerificationToken(row) : null;
  }

  /**
   * Mark an email verification token as used by its hash.
   */
  async markEmailVerificationTokenUsed(tokenHash: string): Promise<void> {
    await this.db<EmailVerificationTokenRow>('email_verification_tokens')
      .where({ token_hash: tokenHash })
      .update({ used: true });
  }

  /**
   * Invalidate all unused email verification tokens for a user
   * (e.g. when issuing a fresh one).
   */
  async invalidateEmailVerificationTokensForUser(userId: string): Promise<void> {
    await this.db<EmailVerificationTokenRow>('email_verification_tokens')
      .where({ user_id: userId, used: false })
      .update({ used: true });
  }

  /**
   * Delete expired email verification tokens, optionally scoped to a user.
   */
  async deleteExpiredEmailVerificationTokens(userId?: string): Promise<number> {
    const query = this.db<EmailVerificationTokenRow>('email_verification_tokens').where(
      'expires_at',
      '<',
      this.db.fn.now()
    );

    if (userId) {
      query.andWhere({ user_id: userId });
    }

    return query.delete();
  }

  // ── password_reset_tokens ───────────────────────────────────────────────────

  /**
   * Persist a new password reset token.
   */
  async createPasswordResetToken(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<PasswordResetToken> {
    const rows = await this.db<PasswordResetTokenRow>('password_reset_tokens')
      .insert({
        user_id: input.userId,
        token_hash: input.tokenHash,
        expires_at: input.expiresAt,
        used: false,
      })
      .returning('*');

    if (!rows || rows.length === 0) {
      throw new Error('Failed to create password reset token');
    }

    return mapPasswordResetToken(rows[0]);
  }

  /**
   * Look up a password reset token by its hash.
   */
  async findPasswordResetTokenByHash(tokenHash: string): Promise<PasswordResetToken | null> {
    const row = await this.db<PasswordResetTokenRow>('password_reset_tokens')
      .where({ token_hash: tokenHash })
      .first();

    return row ? mapPasswordResetToken(row) : null;
  }

  /**
   * Find the most recent unused, non-expired password reset token for a user.
   */
  async findLatestPasswordResetTokenByUserId(
    userId: string
  ): Promise<PasswordResetToken | null> {
    const row = await this.db<PasswordResetTokenRow>('password_reset_tokens')
      .where({ user_id: userId, used: false })
      .where('expires_at', '>', this.db.fn.now())
      .orderBy('created_at', 'desc')
      .first();

    return row ? mapPasswordResetToken(row) : null;
  }

  /**
   * Mark a password reset token as used by its hash.
   */
  async markPasswordResetTokenUsed(tokenHash: string): Promise<void> {
    await this.db<PasswordResetTokenRow>('password_reset_tokens')
      .where({ token_hash: tokenHash })
      .update({ used: true });
  }

  /**
   * Invalidate all unused password reset tokens for a user
   * (e.g. when issuing a fresh reset request).
   */
  async invalidatePasswordResetTokensForUser(userId: string): Promise<void> {
    await this.db<PasswordResetTokenRow>('password_reset_tokens')
      .where({ user_id: userId, used: false })
      .update({ used: true });
  }

  /**
   * Delete expired password reset tokens, optionally scoped to a user.
   */
  async deleteExpiredPasswordResetTokens(userId?: string): Promise<number> {
    const query = this.db<PasswordResetTokenRow>('password_reset_tokens').where(
      'expires_at',
      '<',
      this.db.fn.now()
    );

    if (userId) {
      query.andWhere({ user_id: userId });
    }

    return query.delete();
  }

  // ── oauth_accounts ──────────────────────────────────────────────────────────

  /**
   * Create a new OAuth account linkage.
   */
  async createOAuthAccount(input: {
    userId: string;
    provider: string;
    providerUserId: string;
    accessTokenEncrypted?: string | null;
    refreshTokenEncrypted?: string | null;
  }): Promise<OAuthAccount> {
    const rows = await this.db<OAuthAccountRow>('oauth_accounts')
      .insert({
        user_id: input.userId,
        provider: input.provider,
        provider_user_id: input.providerUserId,
        access_token_encrypted: input.accessTokenEncrypted ?? null,
        refresh_token_encrypted: input.refreshTokenEncrypted ?? null,
      })
      .returning('*');

    if (!rows || rows.length === 0) {
      throw new Error('Failed to create OAuth account');
    }

    return mapOAuthAccount(rows[0]);
  }

  /**
   * Find an OAuth account by provider + provider-scoped user id.
   */
  async findOAuthAccount(
    provider: string,
    providerUserId: string
  ): Promise<OAuthAccount | null> {
    const row = await this.db<OAuthAccountRow>('oauth_accounts')
      .where({ provider, provider_user_id: providerUserId })
      .first();

    return row ? mapOAuthAccount(row) : null;
  }

  /**
   * Find all OAuth accounts linked to an internal user.
   */
  async findOAuthAccountsByUserId(userId: string): Promise<OAuthAccount[]> {
    const rows = await this.db<OAuthAccountRow>('oauth_accounts').where({
      user_id: userId,
    });

    return rows.map(mapOAuthAccount);
  }

  /**
   * Find a specific OAuth account for a user + provider combination.
   */
  async findOAuthAccountByUserAndProvider(
    userId: string,
    provider: string
  ): Promise<OAuthAccount | null> {
    const row = await this.db<OAuthAccountRow>('oauth_accounts')
      .where({ user_id: userId, provider })
      .first();

    return row ? mapOAuthAccount(row) : null;
  }

  /**
   * Update the encrypted tokens stored for an OAuth account (e.g. after token refresh).
   */
  async updateOAuthTokens(
    provider: string,
    providerUserId: string,
    tokens: {
      accessTokenEncrypted?: string | null;
      refreshTokenEncrypted?: string | null;
    }
  ): Promise<void> {
    const update: Partial<OAuthAccountRow> = {};

    if (tokens.accessTokenEncrypted !== undefined) {
      update.access_token_encrypted = tokens.accessTokenEncrypted;
    }
    if (tokens.refreshTokenEncrypted !== undefined) {
      update.refresh_token_encrypted = tokens.refreshTokenEncrypted;
    }

    if (Object.keys(update).length === 0) {
      return;
    }

    await this.db<OAuthAccountRow>('oauth_accounts')
      .where({ provider, provider_user_id: providerUserId })
      .update(update);
  }

  /**
   * Unlink an OAuth account from a user.
   */
  async deleteOAuthAccount(userId: string, provider: string): Promise<void> {
    await this.db<OAuthAccountRow>('oauth_accounts')
      .where({ user_id: userId, provider })
      .delete();
  }

  /**
   * Upsert an OAuth account — insert if it does not exist, update tokens if it does.
   * Uses Knex's onConflict support (PostgreSQL specific).
   */
  async upsertOAuthAccount(input: {
    userId: string;
    provider: string;
    providerUserId: string;
    accessTokenEncrypted?: string | null;
    refreshTokenEncrypted?: string | null;
  }): Promise<OAuthAccount> {
    const rows = await this.db<OAuthAccountRow>('oauth_accounts')
      .insert({
        user_id: input.userId,
        provider: input.provider,
        provider_user_id: input.providerUserId,
        access_token_encrypted: input.accessTokenEncrypted ?? null,
        refresh_token_encrypted: input.refreshTokenEncrypted ?? null,
      })
      .onConflict(['provider', 'provider_user_id'])
      .merge({
        access_token_encrypted: input.accessTokenEncrypted ?? null,
        refresh_token_encrypted: input.refreshTokenEncrypted ?? null,
      })
      .returning('*');

    if (!rows || rows.length === 0) {
      throw new Error('Failed to upsert OAuth account');
    }

    return mapOAuthAccount(rows[0]);
  }

  // ── Bulk cleanup ────────────────────────────────────────────────────────────

  /**
   * Convenience method: purge all expired / consumed tokens across all three
   * token tables.  Intended to be called from a scheduled job.
   *
   * Returns counts of deleted rows per table.
   */
  async purgeExpiredTokens(): Promise<{
    refreshTokensDeleted: number;
    emailVerificationTokensDeleted: number;
    passwordResetTokensDeleted: number;
  }> {
    const [refreshTokensDeleted, emailVerificationTokensDeleted, passwordResetTokensDeleted] =
      await Promise.all([
        this.deleteExpiredRefreshTokens(),
        this.deleteExpiredEmailVerificationTokens(),
        this.deleteExpiredPasswordResetTokens(),
      ]);

    return {
      refreshTokensDeleted,
      emailVerificationTokensDeleted,
      passwordResetTokensDeleted,
    };
  }
}