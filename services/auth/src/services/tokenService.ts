import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { Knex } from 'knex';
import { config } from '../config';
import { JWTPayload, TokenPair } from '../types/auth';
import { generateSecureToken, hashToken } from '../utils/hash';

export class TokenService {
  constructor(private db: Knex) {}

  /**
   * Signs a JWT access token with the given payload.
   */
  signAccessToken(payload: Omit<JWTPayload, 'iat' | 'exp'>): string {
    return jwt.sign(payload, config.jwt.accessSecret, {
      expiresIn: config.jwt.accessExpiresIn,
      algorithm: 'HS256',
    } as jwt.SignOptions);
  }

  /**
   * Signs a JWT refresh token (opaque reference; actual data stored in DB).
   * The refresh token itself is a secure random token — not a JWT.
   * Returns the raw token (to send to client) and its hash (to store in DB).
   */
  generateRefreshToken(): { raw: string; hashed: string } {
    const raw = generateSecureToken();
    const hashed = hashToken(raw);
    return { raw, hashed };
  }

  /**
   * Verifies an access token and returns the decoded payload.
   * Throws if invalid or expired.
   */
  verifyAccessToken(token: string): JWTPayload {
    try {
      const decoded = jwt.verify(token, config.jwt.accessSecret, {
        algorithms: ['HS256'],
      }) as JWTPayload;
      return decoded;
    } catch (err) {
      if (err instanceof jwt.TokenExpiredError) {
        throw new TokenExpiredError('Access token has expired');
      }
      if (err instanceof jwt.JsonWebTokenError) {
        throw new InvalidTokenError('Invalid access token');
      }
      throw err;
    }
  }

  /**
   * Verifies a refresh token by looking it up in the DB (hash comparison).
   * Returns the stored refresh token record if valid.
   */
  async verifyRefreshToken(rawToken: string): Promise<RefreshTokenRecord> {
    const hashed = hashToken(rawToken);

    const record = await this.db('refresh_tokens')
      .where({ token_hash: hashed })
      .first();

    if (!record) {
      throw new InvalidTokenError('Refresh token not found');
    }

    if (record.revoked) {
      // Possible token reuse — revoke all tokens for this user (rotation attack detection)
      await this.revokeAllUserRefreshTokens(record.user_id);
      throw new InvalidTokenError('Refresh token has been revoked');
    }

    if (new Date(record.expires_at) < new Date()) {
      throw new TokenExpiredError('Refresh token has expired');
    }

    return {
      id: record.id,
      userId: record.user_id,
      tokenHash: record.token_hash,
      expiresAt: new Date(record.expires_at),
      revoked: record.revoked,
      createdAt: new Date(record.created_at),
    };
  }

  /**
   * Stores a hashed refresh token in the database.
   */
  async storeRefreshToken(
    userId: string,
    hashedToken: string,
    expiresAt: Date
  ): Promise<void> {
    await this.db('refresh_tokens').insert({
      user_id: userId,
      token_hash: hashedToken,
      expires_at: expiresAt,
      revoked: false,
    });
  }

  /**
   * Generates a new access + refresh token pair for a user.
   * Stores the new refresh token and optionally revokes the old one (rotation).
   */
  async generateTokenPair(
    userId: string,
    email: string,
    tier: string,
    oldRefreshTokenHash?: string
  ): Promise<TokenPair> {
    // Sign new access token
    const accessToken = this.signAccessToken({ sub: userId, email, tier });

    // Generate new refresh token
    const { raw: refreshTokenRaw, hashed: refreshTokenHashed } =
      this.generateRefreshToken();

    // Calculate expiry
    const refreshExpiresAt = this.calculateRefreshExpiry();

    // If rotating, revoke old token first
    if (oldRefreshTokenHash) {
      await this.revokeRefreshTokenByHash(oldRefreshTokenHash);
    }

    // Store new refresh token
    await this.storeRefreshToken(userId, refreshTokenHashed, refreshExpiresAt);

    // Calculate access token expiry in seconds
    const expiresIn = this.parseExpiresInSeconds(config.jwt.accessExpiresIn);

    return {
      accessToken,
      refreshToken: refreshTokenRaw,
      expiresIn,
    };
  }

  /**
   * Rotates a refresh token: verifies old token, revokes it, issues a new pair.
   */
  async rotateRefreshToken(
    rawRefreshToken: string,
    email: string,
    tier: string
  ): Promise<TokenPair> {
    // Verify existing token (also detects reuse attacks)
    const record = await this.verifyRefreshToken(rawRefreshToken);

    // Generate new pair with rotation
    return this.generateTokenPair(
      record.userId,
      email,
      tier,
      record.tokenHash
    );
  }

  /**
   * Revokes a specific refresh token by its hash.
   */
  async revokeRefreshTokenByHash(tokenHash: string): Promise<void> {
    await this.db('refresh_tokens')
      .where({ token_hash: tokenHash })
      .update({ revoked: true });
  }

  /**
   * Revokes a specific refresh token by the raw (unhashed) token.
   */
  async revokeRefreshToken(rawToken: string): Promise<void> {
    const hashed = hashToken(rawToken);
    await this.revokeRefreshTokenByHash(hashed);
  }

  /**
   * Revokes all refresh tokens for a given user.
   * Used on logout-all, password change, or token reuse detection.
   */
  async revokeAllUserRefreshTokens(userId: string): Promise<void> {
    await this.db('refresh_tokens')
      .where({ user_id: userId })
      .update({ revoked: true });
  }

  /**
   * Revokes a single refresh token for a user (logout from current session).
   */
  async revokeUserRefreshToken(
    userId: string,
    rawToken: string
  ): Promise<void> {
    const hashed = hashToken(rawToken);
    await this.db('refresh_tokens')
      .where({ user_id: userId, token_hash: hashed })
      .update({ revoked: true });
  }

  /**
   * Cleans up expired refresh tokens from the database.
   * Should be called periodically.
   */
  async purgeExpiredRefreshTokens(): Promise<number> {
    const deleted = await this.db('refresh_tokens')
      .where('expires_at', '<', new Date())
      .delete();
    return deleted;
  }

  /**
   * Returns all active (non-revoked, non-expired) refresh tokens for a user.
   */
  async getActiveRefreshTokens(userId: string): Promise<RefreshTokenRecord[]> {
    const records = await this.db('refresh_tokens')
      .where({ user_id: userId, revoked: false })
      .where('expires_at', '>', new Date())
      .orderBy('created_at', 'desc');

    return records.map((r: any) => ({
      id: r.id,
      userId: r.user_id,
      tokenHash: r.token_hash,
      expiresAt: new Date(r.expires_at),
      revoked: r.revoked,
      createdAt: new Date(r.created_at),
    }));
  }

  /**
   * Checks whether a given raw refresh token is valid (exists, not revoked, not expired).
   */
  async isRefreshTokenValid(rawToken: string): Promise<boolean> {
    try {
      await this.verifyRefreshToken(rawToken);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Decodes a JWT access token without verifying the signature.
   * Useful for extracting claims from an expired token for logging purposes.
   */
  decodeAccessToken(token: string): JWTPayload | null {
    try {
      const decoded = jwt.decode(token);
      if (!decoded || typeof decoded !== 'object') return null;
      return decoded as JWTPayload;
    } catch {
      return null;
    }
  }

  /**
   * Extracts the Bearer token from an Authorization header value.
   */
  extractBearerToken(authorizationHeader: string): string | null {
    if (!authorizationHeader) return null;
    const parts = authorizationHeader.split(' ');
    if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') return null;
    return parts[1] || null;
  }

  // ─── Private helpers ────────────────────────────────────────────────────────

  private calculateRefreshExpiry(): Date {
    const expiresIn = config.jwt.refreshExpiresIn; // e.g. '30d'
    const seconds = this.parseExpiresInSeconds(expiresIn);
    return new Date(Date.now() + seconds * 1000);
  }

  /**
   * Parses a JWT-style duration string (e.g. '15m', '7d', '1h') into seconds.
   */
  private parseExpiresInSeconds(expiresIn: string): number {
    const match = expiresIn.match(/^(\d+)(s|m|h|d)$/);
    if (!match) {
      // Try parsing as plain number (seconds)
      const num = parseInt(expiresIn, 10);
      if (!isNaN(num)) return num;
      throw new Error(`Invalid expiresIn format: ${expiresIn}`);
    }

    const value = parseInt(match[1], 10);
    const unit = match[2];

    switch (unit) {
      case 's':
        return value;
      case 'm':
        return value * 60;
      case 'h':
        return value * 60 * 60;
      case 'd':
        return value * 24 * 60 * 60;
      default:
        throw new Error(`Unknown time unit: ${unit}`);
    }
  }
}

// ─── Domain error types ────────────────────────────────────────────────────────

export class TokenExpiredError extends Error {
  constructor(message = 'Token has expired') {
    super(message);
    this.name = 'TokenExpiredError';
  }
}

export class InvalidTokenError extends Error {
  constructor(message = 'Invalid token') {
    super(message);
    this.name = 'InvalidTokenError';
  }
}

// ─── Record types ─────────────────────────────────────────────────────────────

export interface RefreshTokenRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revoked: boolean;
  createdAt: Date;
}