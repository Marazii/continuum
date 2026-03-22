import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import jwt from 'jsonwebtoken';
import { pool } from '../../../src/db';
import { JWTPayload, RefreshToken, AuthTokenPair } from '../models/User';

export class AuthError extends Error {
  constructor(
    message: string,
    public code: string,
    public statusCode: number = 401
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

function parseExpiry(expiry: string): number {
  const match = expiry.match(/^(\d+)([smhd])$/);
  if (!match) throw new Error(`Invalid expiry format: ${expiry}`);
  const value = parseInt(match[1], 10);
  const unit = match[2];
  switch (unit) {
    case 's': return value;
    case 'm': return value * 60;
    case 'h': return value * 3600;
    case 'd': return value * 86400;
    default: throw new Error(`Unknown expiry unit: ${unit}`);
  }
}

export class TokenService {
  private static getJwtSecret(): string {
    const secret = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('JWT_ACCESS_SECRET or JWT_SECRET environment variable is not set');
    }
    return secret;
  }

  private static getAccessExpiry(): string {
    return process.env.JWT_ACCESS_EXPIRY || '15m';
  }

  private static getRefreshExpiry(): string {
    return process.env.REFRESH_TOKEN_EXPIRY || '7d';
  }

  /**
   * Signs a JWT access token using JWT_SECRET env var.
   * Expiry controlled by JWT_ACCESS_EXPIRY env var (default '15m').
   */
  static signAccessToken(
    payload: Omit<JWTPayload, 'iat' | 'exp' | 'jti'>
  ): string {
    const secret = TokenService.getJwtSecret();
    const expiry = TokenService.getAccessExpiry();
    const jti = uuidv4();

    const tokenPayload = {
      sub: payload.sub,
      email: payload.email,
      tier: payload.tier,
      jti,
    };

    return jwt.sign(tokenPayload, secret, {
      expiresIn: expiry,
      issuer: 'continuum-auth',
      audience: 'continuum-api',
    });
  }

  /**
   * Verifies and decodes a JWT access token.
   * Throws AuthError on invalid or expired token.
   */
  static verifyAccessToken(token: string): JWTPayload {
    const secret = TokenService.getJwtSecret();

    try {
      const decoded = jwt.verify(token, secret, {
        algorithms: ['HS256'],
      }) as jwt.JwtPayload;

      if (
        !decoded.sub ||
        !decoded.email ||
        !decoded.tier
      ) {
        throw new AuthError('Invalid token payload', 'INVALID_TOKEN', 401);
      }

      return {
        sub: decoded.sub as string,
        email: decoded.email as string,
        tier: decoded.tier as string,
        iat: decoded.iat ?? 0,
        exp: decoded.exp ?? 0,
        jti: (decoded.jti as string) ?? '',
      };
    } catch (err) {
      if (err instanceof AuthError) throw err;

      if (err instanceof jwt.TokenExpiredError) {
        throw new AuthError('Access token has expired', 'TOKEN_EXPIRED', 401);
      }

      if (err instanceof jwt.JsonWebTokenError) {
        throw new AuthError('Invalid access token', 'INVALID_TOKEN', 401);
      }

      throw new AuthError('Token verification failed', 'TOKEN_VERIFICATION_FAILED', 401);
    }
  }

  /**
   * Generates a cryptographically secure random opaque token.
   * Returns 32 bytes as a 64-character hex string.
   */
  static generateOpaqueToken(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * SHA-256 hashes a token for secure DB storage.
   */
  static hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  /**
   * Creates and stores a refresh token in the database.
   * Returns the raw (unhashed) token to be sent to the client.
   * Expiry controlled by REFRESH_TOKEN_EXPIRY env var (default '7d').
   */
  static async createRefreshToken(
    userId: string,
    meta: { userAgent?: string; ipAddress?: string } = {}
  ): Promise<string> {
    const rawToken = TokenService.generateOpaqueToken();
    const tokenHash = TokenService.hashToken(rawToken);
    const expiryStr = TokenService.getRefreshExpiry();
    const expirySeconds = parseExpiry(expiryStr);
    const expiresAt = new Date(Date.now() + expirySeconds * 1000);

    const query = `
      INSERT INTO refresh_tokens (
        id,
        user_id,
        token_hash,
        expires_at,
        user_agent,
        ip_address,
        created_at
      ) VALUES (
        gen_random_uuid(),
        $1,
        $2,
        $3,
        $4,
        $5,
        NOW()
      )
    `;

    await pool.query(query, [
      userId,
      tokenHash,
      expiresAt.toISOString(),
      meta.userAgent || null,
      meta.ipAddress || null,
    ]);

    return rawToken;
  }

  /**
   * Validates a raw refresh token against the database.
   * Throws AuthError if token is not found, expired, or revoked.
   */
  static async validateRefreshToken(rawToken: string): Promise<RefreshToken> {
    const tokenHash = TokenService.hashToken(rawToken);

    const query = `
      SELECT
        id,
        user_id,
        token_hash,
        expires_at,
        created_at,
        revoked_at,
        user_agent,
        ip_address
      FROM refresh_tokens
      WHERE token_hash = $1
    `;

    const result = await pool.query(query, [tokenHash]);

    if (result.rows.length === 0) {
      throw new AuthError('Refresh token not found', 'INVALID_REFRESH_TOKEN', 401);
    }

    const row = result.rows[0];

    if (row.revoked_at !== null) {
      throw new AuthError('Refresh token has been revoked', 'REFRESH_TOKEN_REVOKED', 401);
    }

    const expiresAt = new Date(row.expires_at);
    if (expiresAt < new Date()) {
      throw new AuthError('Refresh token has expired', 'REFRESH_TOKEN_EXPIRED', 401);
    }

    return {
      id: row.id,
      user_id: row.user_id,
      token_hash: row.token_hash,
      expires_at: new Date(row.expires_at),
      created_at: new Date(row.created_at),
      revoked_at: row.revoked_at ? new Date(row.revoked_at) : null,
      user_agent: row.user_agent,
      ip_address: row.ip_address,
    };
  }

  /**
   * Marks a specific refresh token as revoked by its raw value.
   */
  static async revokeRefreshToken(rawToken: string): Promise<void> {
    const tokenHash = TokenService.hashToken(rawToken);

    const query = `
      UPDATE refresh_tokens
      SET revoked_at = NOW()
      WHERE token_hash = $1
        AND revoked_at IS NULL
    `;

    await pool.query(query, [tokenHash]);
  }

  /**
   * Revokes all active refresh tokens for a given user.
   * Used for "logout all sessions" functionality.
   */
  static async revokeAllUserTokens(userId: string): Promise<void> {
    const query = `
      UPDATE refresh_tokens
      SET revoked_at = NOW()
      WHERE user_id = $1
        AND revoked_at IS NULL
    `;

    await pool.query(query, [userId]);
  }

  /**
   * Generates a complete auth token pair (access + refresh).
   * Convenience method combining signAccessToken and createRefreshToken.
   */
  static async generateTokenPair(
    userId: string,
    email: string,
    tier: string,
    meta: { userAgent?: string; ipAddress?: string } = {}
  ): Promise<AuthTokenPair> {
    const accessToken = TokenService.signAccessToken({
      sub: userId,
      email,
      tier,
    });

    const refreshToken = await TokenService.createRefreshToken(userId, meta);

    const expirySeconds = parseExpiry(TokenService.getAccessExpiry());

    return {
      accessToken,
      refreshToken,
      expiresIn: expirySeconds,
    };
  }

  /**
   * Rotates a refresh token: revokes the old one and issues a new one.
   * Returns the new token pair.
   */
  static async rotateRefreshToken(
    rawOldToken: string,
    email: string,
    tier: string,
    meta: { userAgent?: string; ipAddress?: string } = {}
  ): Promise<AuthTokenPair> {
    const existingToken = await TokenService.validateRefreshToken(rawOldToken);

    await TokenService.revokeRefreshToken(rawOldToken);

    return TokenService.generateTokenPair(existingToken.user_id, email, tier, meta);
  }

  /**
   * Cleans up expired refresh tokens from the database.
   * Can be run as a scheduled job.
   */
  static async cleanupExpiredTokens(): Promise<number> {
    const query = `
      DELETE FROM refresh_tokens
      WHERE expires_at < NOW()
         OR revoked_at < NOW() - INTERVAL '30 days'
      RETURNING id
    `;

    const result = await pool.query(query);
    return result.rowCount ?? 0;
  }
}