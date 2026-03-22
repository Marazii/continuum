import crypto from 'crypto';
import jwt from 'jsonwebtoken';

// Mock the database module before imports
jest.mock('../../../src/db', () => ({
  query: jest.fn(),
}));

import { db } from '../../../src/db';
import { TokenService } from '../services/TokenService';
import { JWTPayload, RefreshToken } from '../models/User';

const mockDb = db as jest.Mocked<typeof db>;

// Helper to set env vars
const setEnv = (vars: Record<string, string>) => {
  Object.entries(vars).forEach(([k, v]) => {
    process.env[k] = v;
  });
};

const clearEnv = (...keys: string[]) => {
  keys.forEach((k) => delete process.env[k]);
};

describe('TokenService', () => {
  const JWT_SECRET = 'test-jwt-secret-that-is-long-enough-for-testing';

  beforeAll(() => {
    setEnv({
      JWT_SECRET,
      JWT_ACCESS_EXPIRY: '15m',
      REFRESH_TOKEN_EXPIRY: '7d',
    });
  });

  afterAll(() => {
    clearEnv('JWT_SECRET', 'JWT_ACCESS_EXPIRY', 'REFRESH_TOKEN_EXPIRY');
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ---------------------------------------------------------------------------
  // signAccessToken
  // ---------------------------------------------------------------------------
  describe('signAccessToken', () => {
    const basePayload = {
      sub: 'user-uuid-1234',
      email: 'test@example.com',
      tier: 'free',
    };

    it('returns a non-empty string', () => {
      const token = TokenService.signAccessToken(basePayload);
      expect(typeof token).toBe('string');
      expect(token.length).toBeGreaterThan(0);
    });

    it('produces a valid JWT with three dot-separated parts', () => {
      const token = TokenService.signAccessToken(basePayload);
      const parts = token.split('.');
      expect(parts).toHaveLength(3);
    });

    it('encodes the correct sub, email, and tier claims', () => {
      const token = TokenService.signAccessToken(basePayload);
      const decoded = jwt.decode(token) as JWTPayload;
      expect(decoded.sub).toBe(basePayload.sub);
      expect(decoded.email).toBe(basePayload.email);
      expect(decoded.tier).toBe(basePayload.tier);
    });

    it('includes iat, exp, and jti claims', () => {
      const token = TokenService.signAccessToken(basePayload);
      const decoded = jwt.decode(token) as JWTPayload;
      expect(decoded.iat).toBeDefined();
      expect(decoded.exp).toBeDefined();
      expect(decoded.jti).toBeDefined();
      expect(typeof decoded.jti).toBe('string');
      expect(decoded.jti.length).toBeGreaterThan(0);
    });

    it('jti is unique across multiple calls', () => {
      const t1 = TokenService.signAccessToken(basePayload);
      const t2 = TokenService.signAccessToken(basePayload);
      const d1 = jwt.decode(t1) as JWTPayload;
      const d2 = jwt.decode(t2) as JWTPayload;
      expect(d1.jti).not.toBe(d2.jti);
    });

    it('token expires roughly 15 minutes from now', () => {
      const before = Math.floor(Date.now() / 1000);
      const token = TokenService.signAccessToken(basePayload);
      const after = Math.floor(Date.now() / 1000);
      const decoded = jwt.decode(token) as JWTPayload;
      const expectedExp = before + 15 * 60;
      // Allow 2-second window
      expect(decoded.exp).toBeGreaterThanOrEqual(expectedExp - 2);
      expect(decoded.exp).toBeLessThanOrEqual(after + 15 * 60 + 2);
    });

    it('uses JWT_ACCESS_EXPIRY env var when set', () => {
      process.env.JWT_ACCESS_EXPIRY = '1h';
      const before = Math.floor(Date.now() / 1000);
      const token = TokenService.signAccessToken(basePayload);
      const decoded = jwt.decode(token) as JWTPayload;
      const expectedExp = before + 60 * 60;
      expect(decoded.exp).toBeGreaterThanOrEqual(expectedExp - 2);
      expect(decoded.exp).toBeLessThanOrEqual(expectedExp + 2);
      process.env.JWT_ACCESS_EXPIRY = '15m';
    });

    it('signs with the JWT_SECRET so verification succeeds', () => {
      const token = TokenService.signAccessToken(basePayload);
      expect(() => jwt.verify(token, JWT_SECRET)).not.toThrow();
    });

    it('fails verification with a different secret', () => {
      const token = TokenService.signAccessToken(basePayload);
      expect(() => jwt.verify(token, 'wrong-secret')).toThrow();
    });

    it('throws if JWT_SECRET is not set', () => {
      const original = process.env.JWT_SECRET;
      delete process.env.JWT_SECRET;
      expect(() => TokenService.signAccessToken(basePayload)).toThrow();
      process.env.JWT_SECRET = original;
    });
  });

  // ---------------------------------------------------------------------------
  // verifyAccessToken
  // ---------------------------------------------------------------------------
  describe('verifyAccessToken', () => {
    const basePayload = {
      sub: 'user-uuid-5678',
      email: 'verify@example.com',
      tier: 'pro',
    };

    it('returns a decoded JWTPayload for a valid token', () => {
      const token = TokenService.signAccessToken(basePayload);
      const decoded = TokenService.verifyAccessToken(token);
      expect(decoded.sub).toBe(basePayload.sub);
      expect(decoded.email).toBe(basePayload.email);
      expect(decoded.tier).toBe(basePayload.tier);
    });

    it('returned payload contains iat, exp, jti', () => {
      const token = TokenService.signAccessToken(basePayload);
      const decoded = TokenService.verifyAccessToken(token);
      expect(decoded.iat).toBeDefined();
      expect(decoded.exp).toBeDefined();
      expect(decoded.jti).toBeDefined();
    });

    it('throws an AuthError for an expired token', () => {
      // Sign a token with -1s expiry (already expired)
      const expiredToken = jwt.sign(
        { sub: basePayload.sub, email: basePayload.email, tier: basePayload.tier, jti: 'test-jti' },
        JWT_SECRET,
        { expiresIn: -1 }
      );
      expect(() => TokenService.verifyAccessToken(expiredToken)).toThrow();
    });

    it('throws an AuthError for a tampered token', () => {
      const token = TokenService.signAccessToken(basePayload);
      const parts = token.split('.');
      // Corrupt the signature
      parts[2] = parts[2].split('').reverse().join('');
      const tampered = parts.join('.');
      expect(() => TokenService.verifyAccessToken(tampered)).toThrow();
    });

    it('throws an AuthError for a completely invalid string', () => {
      expect(() => TokenService.verifyAccessToken('not.a.token')).toThrow();
    });

    it('throws an AuthError for an empty string', () => {
      expect(() => TokenService.verifyAccessToken('')).toThrow();
    });

    it('throws an AuthError for a token signed with wrong secret', () => {
      const wrongToken = jwt.sign(
        { sub: basePayload.sub, email: basePayload.email, tier: basePayload.tier, jti: 'x' },
        'wrong-secret',
        { expiresIn: '15m' }
      );
      expect(() => TokenService.verifyAccessToken(wrongToken)).toThrow();
    });

    it('error thrown has a recognizable code or message', () => {
      try {
        TokenService.verifyAccessToken('garbage.token.here');
        fail('Expected error was not thrown');
      } catch (err: any) {
        // Should be an AuthError or at least have a message
        expect(err).toBeDefined();
        expect(err.message || err.code).toBeTruthy();
      }
    });
  });

  // ---------------------------------------------------------------------------
  // generateOpaqueToken
  // ---------------------------------------------------------------------------
  describe('generateOpaqueToken', () => {
    it('returns a string', () => {
      const token = TokenService.generateOpaqueToken();
      expect(typeof token).toBe('string');
    });

    it('returns a 64-character hex string (32 bytes)', () => {
      const token = TokenService.generateOpaqueToken();
      expect(token).toMatch(/^[a-f0-9]{64}$/);
    });

    it('returns different values on successive calls', () => {
      const t1 = TokenService.generateOpaqueToken();
      const t2 = TokenService.generateOpaqueToken();
      const t3 = TokenService.generateOpaqueToken();
      expect(t1).not.toBe(t2);
      expect(t2).not.toBe(t3);
      expect(t1).not.toBe(t3);
    });

    it('generates 100 unique tokens without collision', () => {
      const tokens = new Set<string>();
      for (let i = 0; i < 100; i++) {
        tokens.add(TokenService.generateOpaqueToken());
      }
      expect(tokens.size).toBe(100);
    });
  });

  // ---------------------------------------------------------------------------
  // hashToken
  // ---------------------------------------------------------------------------
  describe('hashToken', () => {
    const sampleToken = 'a'.repeat(64);

    it('returns a string', () => {
      const hash = TokenService.hashToken(sampleToken);
      expect(typeof hash).toBe('string');
    });

    it('returns a 64-character hex SHA-256 hash', () => {
      const hash = TokenService.hashToken(sampleToken);
      expect(hash).toMatch(/^[a-f0-9]{64}$/);
    });

    it('is deterministic — same input produces same output', () => {
      const h1 = TokenService.hashToken(sampleToken);
      const h2 = TokenService.hashToken(sampleToken);
      expect(h1).toBe(h2);
    });

    it('produces the correct SHA-256 hash', () => {
      const input = 'hello-token-world';
      const expected = crypto.createHash('sha256').update(input).digest('hex');
      expect(TokenService.hashToken(input)).toBe(expected);
    });

    it('different inputs produce different hashes', () => {
      const h1 = TokenService.hashToken('token-one');
      const h2 = TokenService.hashToken('token-two');
      expect(h1).not.toBe(h2);
    });

    it('handles an empty string without throwing', () => {
      expect(() => TokenService.hashToken('')).not.toThrow();
      const emptyHash = TokenService.hashToken('');
      expect(emptyHash).toMatch(/^[a-f0-9]{64}$/);
    });

    it('handles unicode / special characters', () => {
      const unicodeToken = '🔑abc-xyz-!@#$%';
      expect(() => TokenService.hashToken(unicodeToken)).not.toThrow();
      const hash = TokenService.hashToken(unicodeToken);
      expect(hash).toMatch(/^[a-f0-9]{64}$/);
    });
  });

  // ---------------------------------------------------------------------------
  // createRefreshToken
  // ---------------------------------------------------------------------------
  describe('createRefreshToken', () => {
    const userId = 'user-uuid-refresh-1';
    const meta = { userAgent: 'Mozilla/5.0', ipAddress: '127.0.0.1' };

    beforeEach(() => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [], rowCount: 1 });
    });

    it('returns a 64-character hex string (raw token)', async () => {
      const token = await TokenService.createRefreshToken(userId, meta);
      expect(token).toMatch(/^[a-f0-9]{64}$/);
    });

    it('calls db.query to insert the token', async () => {
      await TokenService.createRefreshToken(userId, meta);
      expect(mockDb.query).toHaveBeenCalledTimes(1);
    });

    it('stores a hash (not the raw token) in the DB', async () => {
      const token = await TokenService.createRefreshToken(userId, meta);
      const callArgs = (mockDb.query as jest.Mock).mock.calls[0];
      const queryOrParams = callArgs[0];
      // The raw token must NOT appear in the DB query arguments
      const argsStr = JSON.stringify(callArgs);
      expect(argsStr).not.toContain(token);
      // But the hash of the token should appear
      const expectedHash = TokenService.hashToken(token);
      expect(argsStr).toContain(expectedHash);
    });

    it('inserts the correct user_id', async () => {
      await TokenService.createRefreshToken(userId, meta);
      const callArgs = (mockDb.query as jest.Mock).mock.calls[0];
      const argsStr = JSON.stringify(callArgs);
      expect(argsStr).toContain(userId);
    });

    it('inserts userAgent and ipAddress when provided', async () => {
      await TokenService.createRefreshToken(userId, meta);
      const callArgs = (mockDb.query as jest.Mock).mock.calls[0];
      const argsStr = JSON.stringify(callArgs);
      expect(argsStr).toContain(meta.userAgent);
      expect(argsStr).toContain(meta.ipAddress);
    });

    it('works when meta is empty', async () => {
      await expect(TokenService.createRefreshToken(userId, {})).resolves.toBeDefined();
      expect(mockDb.query).toHaveBeenCalledTimes(1);
    });

    it('returns different tokens on successive calls', async () => {
      const t1 = await TokenService.createRefreshToken(userId, meta);
      const t2 = await TokenService.createRefreshToken(userId, meta);
      expect(t1).not.toBe(t2);
    });

    it('propagates DB errors', async () => {
      const dbError = new Error('DB connection failed');
      (mockDb.query as jest.Mock).mockRejectedValue(dbError);
      await expect(TokenService.createRefreshToken(userId, meta)).rejects.toThrow('DB connection failed');
    });

    it('sets expiry in the future (REFRESH_TOKEN_EXPIRY = 7d)', async () => {
      const beforeCall = new Date();
      await TokenService.createRefreshToken(userId, meta);
      const callArgs = (mockDb.query as jest.Mock).mock.calls[0];
      // Find a Date or string that represents a future timestamp among the call args
      const params: any[] = callArgs[1] || [];
      const futureDate = params.find((p: any) => {
        if (p instanceof Date) return p > beforeCall;
        if (typeof p === 'string') {
          const d = new Date(p);
          return !isNaN(d.getTime()) && d > beforeCall;
        }
        return false;
      });
      expect(futureDate).toBeDefined();
    });
  });

  // ---------------------------------------------------------------------------
  // validateRefreshToken
  // ---------------------------------------------------------------------------
  describe('validateRefreshToken', () => {
    const rawToken = 'a'.repeat(64);
    const now = new Date();
    const future = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const validDbRow: RefreshToken = {
      id: 'rt-uuid-1',
      user_id: 'user-uuid-1',
      token_hash: TokenService.hashToken(rawToken),
      expires_at: future,
      created_at: now,
      revoked_at: null,
      user_agent: 'Mozilla/5.0',
      ip_address: '127.0.0.1',
    };

    it('returns the RefreshToken record for a valid token', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [validDbRow], rowCount: 1 });
      const result = await TokenService.validateRefreshToken(rawToken);
      expect(result).toMatchObject({
        id: validDbRow.id,
        user_id: validDbRow.user_id,
      });
    });

    it('queries the DB using the hash of the raw token', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [validDbRow], rowCount: 1 });
      await TokenService.validateRefreshToken(rawToken);
      const callArgs = (mockDb.query as jest.Mock).mock.calls[0];
      const argsStr = JSON.stringify(callArgs);
      const expectedHash = TokenService.hashToken(rawToken);
      expect(argsStr).toContain(expectedHash);
      // Raw token should not be in the query
      expect(argsStr).not.toContain(rawToken);
    });

    it('throws when token is not found in DB', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [], rowCount: 0 });
      await expect(TokenService.validateRefreshToken(rawToken)).rejects.toThrow();
    });

    it('throws when token has been revoked', async () => {
      const revokedRow = { ...validDbRow, revoked_at: new Date(now.getTime() - 1000) };
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [revokedRow], rowCount: 1 });
      await expect(TokenService.validateRefreshToken(rawToken)).rejects.toThrow();
    });

    it('throws when token has expired', async () => {
      const past = new Date(now.getTime() - 1000);
      const expiredRow = { ...validDbRow, expires_at: past };
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [expiredRow], rowCount: 1 });
      await expect(TokenService.validateRefreshToken(rawToken)).rejects.toThrow();
    });

    it('does not throw for a valid non-revoked non-expired token', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [validDbRow], rowCount: 1 });
      await expect(TokenService.validateRefreshToken(rawToken)).resolves.toBeDefined();
    });

    it('propagates DB errors', async () => {
      (mockDb.query as jest.Mock).mockRejectedValue(new Error('DB error'));
      await expect(TokenService.validateRefreshToken(rawToken)).rejects.toThrow('DB error');
    });

    it('error thrown for invalid token has a recognizable shape (AuthError or message)', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [], rowCount: 0 });
      try {
        await TokenService.validateRefreshToken(rawToken);
        fail('Expected error was not thrown');
      } catch (err: any) {
        expect(err).toBeDefined();
        expect(err.message || err.code).toBeTruthy();
      }
    });
  });

  // ---------------------------------------------------------------------------
  // revokeRefreshToken
  // ---------------------------------------------------------------------------
  describe('revokeRefreshToken', () => {
    const rawToken = 'b'.repeat(64);

    it('calls db.query once', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [], rowCount: 1 });
      await TokenService.revokeRefreshToken(rawToken);
      expect(mockDb.query).toHaveBeenCalledTimes(1);
    });

    it('uses the hash of the token in the query (not raw)', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [], rowCount: 1 });
      await TokenService.revokeRefreshToken(rawToken);
      const callArgs = (mockDb.query as jest.Mock).mock.calls[0];
      const argsStr = JSON.stringify(callArgs);
      const expectedHash = TokenService.hashToken(rawToken);
      expect(argsStr).toContain(expectedHash);
      expect(argsStr).not.toContain(rawToken);
    });

    it('resolves without error on success', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [], rowCount: 1 });
      await expect(TokenService.revokeRefreshToken(rawToken)).resolves.toBeUndefined();
    });

    it('propagates DB errors', async () => {
      (mockDb.query as jest.Mock).mockRejectedValue(new Error('revoke DB error'));
      await expect(TokenService.revokeRefreshToken(rawToken)).rejects.toThrow('revoke DB error');
    });

    it('includes a revoked_at timestamp in the update', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [], rowCount: 1 });
      await TokenService.revokeRefreshToken(rawToken);
      const callArgs = (mockDb.query as jest.Mock).mock.calls[0];
      const argsStr = JSON.stringify(callArgs);
      // The query should set revoked_at — check that at least one param is a recent date
      const params: any[] = callArgs[1] || [];
      const now = Date.now();
      const hasRecentDate = params.some((p: any) => {
        if (p instanceof Date) return Math.abs(p.getTime() - now) < 5000;
        if (typeof p === 'string') {
          const d = new Date(p);
          return !isNaN(d.getTime()) && Math.abs(d.getTime() - now) < 5000;
        }
        return false;
      });
      // Check either via params or via SQL literal NOW()
      const sqlStr = callArgs[0] || '';
      const hasNowSql = typeof sqlStr === 'string' && sqlStr.toLowerCase().includes('now');
      expect(hasRecentDate || hasNowSql).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // revokeAllUserTokens
  // ---------------------------------------------------------------------------
  describe('revokeAllUserTokens', () => {
    const userId = 'user-uuid-revoke-all';

    it('calls db.query at least once', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [], rowCount: 5 });
      await TokenService.revokeAllUserTokens(userId);
      expect(mockDb.query).toHaveBeenCalled();
    });

    it('passes the userId to the query', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [], rowCount: 5 });
      await TokenService.revokeAllUserTokens(userId);
      const callArgs = (mockDb.query as jest.Mock).mock.calls[0];
      const argsStr = JSON.stringify(callArgs);
      expect(argsStr).toContain(userId);
    });

    it('resolves without error on success', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [], rowCount: 5 });
      await expect(TokenService.revokeAllUserTokens(userId)).resolves.toBeUndefined();
    });

    it('propagates DB errors', async () => {
      (mockDb.query as jest.Mock).mockRejectedValue(new Error('bulk revoke error'));
      await expect(TokenService.revokeAllUserTokens(userId)).rejects.toThrow('bulk revoke error');
    });

    it('query targets the correct user_id column', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [], rowCount: 0 });
      await TokenService.revokeAllUserTokens(userId);
      const callArgs = (mockDb.query as jest.Mock).mock.calls[0];
      const sql: string = callArgs[0] || '';
      // The SQL should reference user_id
      expect(sql.toLowerCase()).toMatch(/user_id/);
    });

    it('performs a bulk update (UPDATE or DELETE, not per-token revoke)', async () => {
      (mockDb.query as jest.Mock).mockResolvedValue({ rows: [], rowCount: 0 });
      await TokenService.revokeAllUserTokens(userId);
      // Should be a single query (or at most 2 for select+update), not 64 individual revokes
      expect(mockDb.query).toHaveBeenCalledTimes(1);
    });
  });

  // ---------------------------------------------------------------------------
  // Integration-style: sign then verify round-trip
  // ---------------------------------------------------------------------------
  describe('sign → verify round-trip', () => {
    it('a freshly signed token verifies correctly', () => {
      const payload = { sub: 'round-trip-user', email: 'rt@example.com', tier: 'enterprise' };
      const token = TokenService.signAccessToken(payload);
      const decoded = TokenService.verifyAccessToken(token);
      expect(decoded.sub).toBe(payload.sub);
      expect(decoded.email).toBe(payload.email);
      expect(decoded.tier).toBe(payload.tier);
    });

    it('decoded jti matches what was signed', () => {
      const payload = { sub: 'jti-user', email: 'jti@example.com', tier: 'free' };
      const token = TokenService.signAccessToken(payload);
      const fromDecode = jwt.decode(token) as JWTPayload;
      const fromVerify = TokenService.verifyAccessToken(token);
      expect(fromVerify.jti).toBe(fromDecode.jti);
    });
  });

  // ---------------------------------------------------------------------------
  // Integration-style: generateOpaqueToken → hashToken round-trip
  // ---------------------------------------------------------------------------
  describe('generateOpaqueToken → hashToken round-trip', () => {
    it('hashToken of a generated token is a valid sha256 hex', () => {
      const token = TokenService.generateOpaqueToken();
      const hash = TokenService.hashToken(token);
      expect(hash).toMatch(/^[a-f0-9]{64}$/);
    });

    it('different tokens produce different hashes', () => {
      const t1 = TokenService.generateOpaqueToken();
      const t2 = TokenService.generateOpaqueToken();
      expect(TokenService.hashToken(t1)).not.toBe(TokenService.hashToken(t2));
    });

    it('same token always hashes to the same value', () => {
      const token = TokenService.generateOpaqueToken();
      expect(TokenService.hashToken(token)).toBe(TokenService.hashToken(token));
    });
  });
});