import crypto from 'crypto';
import { pool } from '../../../db';
import { User, SafeUser } from '../models/User';
import { AuthError, AuthErrorCode } from '../errors/AuthError';

export class UserService {
  /**
   * Finds a user by email address.
   * Returns null if not found.
   */
  static async findByEmail(email: string): Promise<User | null> {
    const result = await pool.query<User>(
      `SELECT
        id, email, password_hash, oauth_provider, oauth_provider_id,
        email_verified, tier, display_name, avatar_url,
        last_login_at, created_at, updated_at
       FROM users
       WHERE email = $1
       LIMIT 1`,
      [email.toLowerCase().trim()]
    );
    return result.rows[0] ?? null;
  }

  /**
   * Finds a user by their UUID.
   * Returns null if not found.
   */
  static async findById(id: string): Promise<User | null> {
    const result = await pool.query<User>(
      `SELECT
        id, email, password_hash, oauth_provider, oauth_provider_id,
        email_verified, tier, display_name, avatar_url,
        last_login_at, created_at, updated_at
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [id]
    );
    return result.rows[0] ?? null;
  }

  /**
   * Creates a new user record.
   * Throws AuthError with code EMAIL_EXISTS if the email is already taken.
   */
  static async createUser(data: {
    email: string;
    password_hash?: string;
    oauth_provider?: string;
    oauth_provider_id?: string;
    display_name?: string;
    avatar_url?: string;
  }): Promise<User> {
    const {
      email,
      password_hash = null,
      oauth_provider = null,
      oauth_provider_id = null,
      display_name = null,
      avatar_url = null,
    } = data;

    // Check for existing user
    const existing = await UserService.findByEmail(email);
    if (existing) {
      throw new AuthError('Email already in use', AuthErrorCode.EMAIL_EXISTS, 409);
    }

    try {
      const result = await pool.query<User>(
        `INSERT INTO users (
          email, password_hash, oauth_provider, oauth_provider_id,
          display_name, avatar_url, email_verified, tier,
          created_at, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, FALSE, 'free', NOW(), NOW())
        RETURNING
          id, email, password_hash, oauth_provider, oauth_provider_id,
          email_verified, tier, display_name, avatar_url,
          last_login_at, created_at, updated_at`,
        [
          email.toLowerCase().trim(),
          password_hash,
          oauth_provider,
          oauth_provider_id,
          display_name,
          avatar_url,
        ]
      );

      return result.rows[0];
    } catch (err: any) {
      // PostgreSQL unique violation
      if (err.code === '23505' && err.constraint?.includes('email')) {
        throw new AuthError('Email already in use', AuthErrorCode.EMAIL_EXISTS, 409);
      }
      throw err;
    }
  }

  /**
   * Updates specified fields on a user record.
   * Returns the updated user.
   */
  static async updateUser(
    id: string,
    data: Partial<
      Pick<
        User,
        | 'email_verified'
        | 'password_hash'
        | 'last_login_at'
        | 'display_name'
        | 'avatar_url'
      >
    >
  ): Promise<User> {
    const fields: string[] = [];
    const values: unknown[] = [];
    let paramIndex = 1;

    if (data.email_verified !== undefined) {
      fields.push(`email_verified = $${paramIndex++}`);
      values.push(data.email_verified);
    }
    if (data.password_hash !== undefined) {
      fields.push(`password_hash = $${paramIndex++}`);
      values.push(data.password_hash);
    }
    if (data.last_login_at !== undefined) {
      fields.push(`last_login_at = $${paramIndex++}`);
      values.push(data.last_login_at);
    }
    if (data.display_name !== undefined) {
      fields.push(`display_name = $${paramIndex++}`);
      values.push(data.display_name);
    }
    if (data.avatar_url !== undefined) {
      fields.push(`avatar_url = $${paramIndex++}`);
      values.push(data.avatar_url);
    }

    if (fields.length === 0) {
      const user = await UserService.findById(id);
      if (!user) {
        throw new AuthError('User not found', AuthErrorCode.USER_NOT_FOUND, 404);
      }
      return user;
    }

    // Always update `updated_at`
    fields.push(`updated_at = NOW()`);
    values.push(id);

    const result = await pool.query<User>(
      `UPDATE users
       SET ${fields.join(', ')}
       WHERE id = $${paramIndex}
       RETURNING
         id, email, password_hash, oauth_provider, oauth_provider_id,
         email_verified, tier, display_name, avatar_url,
         last_login_at, created_at, updated_at`,
      values
    );

    if (result.rows.length === 0) {
      throw new AuthError('User not found', AuthErrorCode.USER_NOT_FOUND, 404);
    }

    return result.rows[0];
  }

  /**
   * Strips sensitive fields from a User object, returning a SafeUser.
   */
  static toSafeUser(user: User): SafeUser {
    const { password_hash, oauth_provider_id, ...safeUser } = user;
    return safeUser;
  }

  /**
   * Creates an email verification token for the given user.
   * Invalidates any existing unused tokens for this user.
   * Returns the raw (unhashed) token to be included in the verification email.
   */
  static async createEmailVerificationToken(userId: string): Promise<string> {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    // Invalidate prior unused tokens for this user
    await pool.query(
      `DELETE FROM email_verifications
       WHERE user_id = $1 AND used_at IS NULL`,
      [userId]
    );

    await pool.query(
      `INSERT INTO email_verifications (user_id, token_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [userId, tokenHash, expiresAt]
    );

    return rawToken;
  }

  /**
   * Validates an email verification token.
   * On success, marks the token as used and the user as email_verified.
   * Throws AuthError on invalid, expired, or already-used tokens.
   */
  static async verifyEmailToken(rawToken: string): Promise<User> {
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    const result = await pool.query<{
      id: string;
      user_id: string;
      expires_at: Date;
      used_at: Date | null;
    }>(
      `SELECT id, user_id, expires_at, used_at
       FROM email_verifications
       WHERE token_hash = $1
       LIMIT 1`,
      [tokenHash]
    );

    if (result.rows.length === 0) {
      throw new AuthError(
        'Invalid email verification token',
        AuthErrorCode.INVALID_TOKEN,
        400
      );
    }

    const record = result.rows[0];

    if (record.used_at !== null) {
      throw new AuthError(
        'Email verification token has already been used',
        AuthErrorCode.TOKEN_ALREADY_USED,
        400
      );
    }

    if (new Date() > new Date(record.expires_at)) {
      throw new AuthError(
        'Email verification token has expired',
        AuthErrorCode.TOKEN_EXPIRED,
        400
      );
    }

    // Mark token as used
    await pool.query(
      `UPDATE email_verifications SET used_at = NOW() WHERE id = $1`,
      [record.id]
    );

    // Mark user as verified
    const updatedUser = await UserService.updateUser(record.user_id, {
      email_verified: true,
    });

    return updatedUser;
  }

  /**
   * Creates a password reset token for the user identified by email.
   * Silently returns null if no user is found (to avoid user enumeration).
   * Invalidates prior unused password reset tokens for this user.
   * Returns the raw token to be included in the reset email.
   */
  static async createPasswordResetToken(email: string): Promise<string | null> {
    const user = await UserService.findByEmail(email);
    if (!user) {
      return null;
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    // Invalidate prior unused tokens for this user
    await pool.query(
      `DELETE FROM password_resets
       WHERE user_id = $1 AND used_at IS NULL`,
      [user.id]
    );

    await pool.query(
      `INSERT INTO password_resets (user_id, token_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [user.id, tokenHash, expiresAt]
    );

    return rawToken;
  }

  /**
   * Validates a password reset token.
   * On success, marks the token as used and updates the user's password_hash.
   * Throws AuthError on invalid, expired, or already-used tokens.
   */
  static async resetPasswordWithToken(
    rawToken: string,
    newPasswordHash: string
  ): Promise<User> {
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    const result = await pool.query<{
      id: string;
      user_id: string;
      expires_at: Date;
      used_at: Date | null;
    }>(
      `SELECT id, user_id, expires_at, used_at
       FROM password_resets
       WHERE token_hash = $1
       LIMIT 1`,
      [tokenHash]
    );

    if (result.rows.length === 0) {
      throw new AuthError(
        'Invalid password reset token',
        AuthErrorCode.INVALID_TOKEN,
        400
      );
    }

    const record = result.rows[0];

    if (record.used_at !== null) {
      throw new AuthError(
        'Password reset token has already been used',
        AuthErrorCode.TOKEN_ALREADY_USED,
        400
      );
    }

    if (new Date() > new Date(record.expires_at)) {
      throw new AuthError(
        'Password reset token has expired',
        AuthErrorCode.TOKEN_EXPIRED,
        400
      );
    }

    // Mark token as used
    await pool.query(
      `UPDATE password_resets SET used_at = NOW() WHERE id = $1`,
      [record.id]
    );

    // Update the user's password hash
    const updatedUser = await UserService.updateUser(record.user_id, {
      password_hash: newPasswordHash,
    });

    return updatedUser;
  }

  /**
   * Finds a user by OAuth provider and provider-specific ID.
   * Returns null if not found.
   */
  static async findByOAuthProvider(
    provider: string,
    providerId: string
  ): Promise<User | null> {
    const result = await pool.query<User>(
      `SELECT
        id, email, password_hash, oauth_provider, oauth_provider_id,
        email_verified, tier, display_name, avatar_url,
        last_login_at, created_at, updated_at
       FROM users
       WHERE oauth_provider = $1 AND oauth_provider_id = $2
       LIMIT 1`,
      [provider, providerId]
    );
    return result.rows[0] ?? null;
  }

  /**
   * Records the current timestamp as the user's last login time.
   */
  static async recordLogin(userId: string): Promise<void> {
    await UserService.updateUser(userId, { last_login_at: new Date() });
  }
}