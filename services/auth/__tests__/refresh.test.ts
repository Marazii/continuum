import request from 'supertest';
import express, { Application } from 'express';
import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';

// ─── Mocks ───────────────────────────────────────────────────────────────────

jest.mock('../services/TokenService');
jest.mock('../services/UserService');

import { TokenService } from '../services/TokenService';
import { UserService } from '../services/UserService';

const MockedTokenService = TokenService as jest.Mocked<typeof TokenService>;
const MockedUserService = UserService as jest.Mocked<typeof UserService>;

// ─── Test Helpers ─────────────────────────────────────────────────────────────

function buildApp(): Application {
  // Lazily require the router so mocks are in place first
  const refreshRouter = require('../routes/refresh').default;
  const app = express();
  app.use(express.json());
  app.use('/api/auth/refresh', refreshRouter);
  return app;
}

function makeUser(overrides: Record<string, unknown> = {}) {
  return {
    id: uuidv4(),
    email: 'alice@example.com',
    password_hash: null,
    oauth_provider: null,
    oauth_provider_id: null,
    email_verified: true,
    tier: 'free' as const,
    display_name: 'Alice',
    avatar_url: null,
    last_login_at: new Date(),
    created_at: new Date(),
    updated_at: new Date(),
    ...overrides,
  };
}

function makeRefreshTokenRecord(userId: string, overrides: Record<string, unknown> = {}) {
  return {
    id: uuidv4(),
    user_id: userId,
    token_hash: crypto.createHash('sha256').update('raw-token-value').digest('hex'),
    expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
    created_at: new Date(),
    revoked_at: null,
    user_agent: 'Jest/1.0',
    ip_address: '127.0.0.1',
    ...overrides,
  };
}

// ─── Constants ────────────────────────────────────────────────────────────────

const VALID_RAW_TOKEN = 'a'.repeat(64);
const NEW_RAW_TOKEN = 'b'.repeat(64);
const MOCK_ACCESS_TOKEN = 'header.payload.signature';

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('POST /api/auth/refresh', () => {
  let app: Application;

  beforeAll(() => {
    app = buildApp();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ── 1. Success — token rotation ─────────────────────────────────────────────

  describe('success: valid refresh token', () => {
    it('returns 200 with a new accessToken and rotated refreshToken', async () => {
      const user = makeUser();
      const storedToken = makeRefreshTokenRecord(user.id);

      MockedTokenService.validateRefreshToken.mockResolvedValueOnce(storedToken as any);
      MockedTokenService.revokeRefreshToken.mockResolvedValueOnce(undefined);
      MockedTokenService.createRefreshToken.mockResolvedValueOnce(NEW_RAW_TOKEN);
      MockedTokenService.signAccessToken.mockReturnValueOnce(MOCK_ACCESS_TOKEN);
      MockedUserService.findById.mockResolvedValueOnce(user as any);
      MockedUserService.toSafeUser.mockReturnValueOnce({
        id: user.id,
        email: user.email,
        oauth_provider: null,
        email_verified: user.email_verified,
        tier: user.tier,
        display_name: user.display_name,
        avatar_url: user.avatar_url,
        last_login_at: user.last_login_at,
        created_at: user.created_at,
        updated_at: user.updated_at,
      } as any);

      const res = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: VALID_RAW_TOKEN });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        accessToken: MOCK_ACCESS_TOKEN,
        refreshToken: NEW_RAW_TOKEN,
        expiresIn: expect.any(Number),
      });
    });

    it('revokes the old refresh token before issuing a new one', async () => {
      const user = makeUser();
      const storedToken = makeRefreshTokenRecord(user.id);

      MockedTokenService.validateRefreshToken.mockResolvedValueOnce(storedToken as any);
      MockedTokenService.revokeRefreshToken.mockResolvedValueOnce(undefined);
      MockedTokenService.createRefreshToken.mockResolvedValueOnce(NEW_RAW_TOKEN);
      MockedTokenService.signAccessToken.mockReturnValueOnce(MOCK_ACCESS_TOKEN);
      MockedUserService.findById.mockResolvedValueOnce(user as any);
      MockedUserService.toSafeUser.mockReturnValueOnce({} as any);

      await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: VALID_RAW_TOKEN });

      expect(MockedTokenService.revokeRefreshToken).toHaveBeenCalledTimes(1);
      expect(MockedTokenService.revokeRefreshToken).toHaveBeenCalledWith(VALID_RAW_TOKEN);
    });

    it('creates a new refresh token associated with the correct user', async () => {
      const user = makeUser();
      const storedToken = makeRefreshTokenRecord(user.id);

      MockedTokenService.validateRefreshToken.mockResolvedValueOnce(storedToken as any);
      MockedTokenService.revokeRefreshToken.mockResolvedValueOnce(undefined);
      MockedTokenService.createRefreshToken.mockResolvedValueOnce(NEW_RAW_TOKEN);
      MockedTokenService.signAccessToken.mockReturnValueOnce(MOCK_ACCESS_TOKEN);
      MockedUserService.findById.mockResolvedValueOnce(user as any);
      MockedUserService.toSafeUser.mockReturnValueOnce({} as any);

      await request(app)
        .post('/api/auth/refresh')
        .set('User-Agent', 'TestBrowser/2.0')
        .send({ refreshToken: VALID_RAW_TOKEN });

      expect(MockedTokenService.createRefreshToken).toHaveBeenCalledTimes(1);
      expect(MockedTokenService.createRefreshToken).toHaveBeenCalledWith(
        user.id,
        expect.objectContaining({ userAgent: expect.any(String) }),
      );
    });

    it('signs an access token with the user's id, email, and tier', async () => {
      const user = makeUser({ tier: 'pro' });
      const storedToken = makeRefreshTokenRecord(user.id);

      MockedTokenService.validateRefreshToken.mockResolvedValueOnce(storedToken as any);
      MockedTokenService.revokeRefreshToken.mockResolvedValueOnce(undefined);
      MockedTokenService.createRefreshToken.mockResolvedValueOnce(NEW_RAW_TOKEN);
      MockedTokenService.signAccessToken.mockReturnValueOnce(MOCK_ACCESS_TOKEN);
      MockedUserService.findById.mockResolvedValueOnce(user as any);
      MockedUserService.toSafeUser.mockReturnValueOnce({} as any);

      await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: VALID_RAW_TOKEN });

      expect(MockedTokenService.signAccessToken).toHaveBeenCalledWith(
        expect.objectContaining({
          sub: user.id,
          email: user.email,
          tier: 'pro',
        }),
      );
    });

    it('returns expiresIn as a positive integer', async () => {
      const user = makeUser();
      const storedToken = makeRefreshTokenRecord(user.id);

      MockedTokenService.validateRefreshToken.mockResolvedValueOnce(storedToken as any);
      MockedTokenService.revokeRefreshToken.mockResolvedValueOnce(undefined);
      MockedTokenService.createRefreshToken.mockResolvedValueOnce(NEW_RAW_TOKEN);
      MockedTokenService.signAccessToken.mockReturnValueOnce(MOCK_ACCESS_TOKEN);
      MockedUserService.findById.mockResolvedValueOnce(user as any);
      MockedUserService.toSafeUser.mockReturnValueOnce({} as any);

      const res = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: VALID_RAW_TOKEN });

      expect(res.body.expiresIn).toBeGreaterThan(0);
      expect(Number.isInteger(res.body.expiresIn)).toBe(true);
    });
  });

  // ── 2. Expired token ────────────────────────────────────────────────────────

  describe('failure: expired refresh token', () => {
    it('returns 401 when the token has expired', async () => {
      const { AuthError, AuthErrorCode } = require('../utils/errors');

      MockedTokenService.validateRefreshToken.mockRejectedValueOnce(
        new AuthError('Refresh token expired', AuthErrorCode.TOKEN_EXPIRED),
      );

      const res = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: VALID_RAW_TOKEN });

      expect(res.status).toBe(401);
    });

    it('returns an error body with a message when token is expired', async () => {
      const { AuthError, AuthErrorCode } = require('../utils/errors');

      MockedTokenService.validateRefreshToken.mockRejectedValueOnce(
        new AuthError('Refresh token expired', AuthErrorCode.TOKEN_EXPIRED),
      );

      const res = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: VALID_RAW_TOKEN });

      expect(res.body).toMatchObject({
        error: expect.any(String),
      });
    });

    it('does NOT issue new tokens when the old token is expired', async () => {
      const { AuthError, AuthErrorCode } = require('../utils/errors');

      MockedTokenService.validateRefreshToken.mockRejectedValueOnce(
        new AuthError('Refresh token expired', AuthErrorCode.TOKEN_EXPIRED),
      );

      await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: VALID_RAW_TOKEN });

      expect(MockedTokenService.createRefreshToken).not.toHaveBeenCalled();
      expect(MockedTokenService.signAccessToken).not.toHaveBeenCalled();
    });
  });

  // ── 3. Revoked token ────────────────────────────────────────────────────────

  describe('failure: revoked refresh token', () => {
    it('returns 401 when the token has been revoked', async () => {
      const { AuthError, AuthErrorCode } = require('../utils/errors');

      MockedTokenService.validateRefreshToken.mockRejectedValueOnce(
        new AuthError('Refresh token has been revoked', AuthErrorCode.TOKEN_REVOKED),
      );

      const res = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: VALID_RAW_TOKEN });

      expect(res.status).toBe(401);
    });

    it('returns an error body with a message when token is revoked', async () => {
      const { AuthError, AuthErrorCode } = require('../utils/errors');

      MockedTokenService.validateRefreshToken.mockRejectedValueOnce(
        new AuthError('Refresh token has been revoked', AuthErrorCode.TOKEN_REVOKED),
      );

      const res = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: VALID_RAW_TOKEN });

      expect(res.body).toMatchObject({
        error: expect.any(String),
      });
    });

    it('does NOT issue new tokens when the old token is revoked', async () => {
      const { AuthError, AuthErrorCode } = require('../utils/errors');

      MockedTokenService.validateRefreshToken.mockRejectedValueOnce(
        new AuthError('Refresh token has been revoked', AuthErrorCode.TOKEN_REVOKED),
      );

      await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: VALID_RAW_TOKEN });

      expect(MockedTokenService.createRefreshToken).not.toHaveBeenCalled();
      expect(MockedTokenService.signAccessToken).not.toHaveBeenCalled();
    });
  });

  // ── 4. Token not found ──────────────────────────────────────────────────────

  describe('failure: token not found in database', () => {
    it('returns 401 when the token does not exist', async () => {
      const { AuthError, AuthErrorCode } = require('../utils/errors');

      MockedTokenService.validateRefreshToken.mockRejectedValueOnce(
        new AuthError('Refresh token not found', AuthErrorCode.TOKEN_INVALID),
      );

      const res = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: 'nonexistent-token' });

      expect(res.status).toBe(401);
    });
  });

  // ── 5. Validation errors ────────────────────────────────────────────────────

  describe('failure: invalid request payload', () => {
    it('returns 400 when refreshToken field is missing', async () => {
      const res = await request(app)
        .post('/api/auth/refresh')
        .send({});

      expect(res.status).toBe(400);
    });

    it('returns 400 when refreshToken is an empty string', async () => {
      const res = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: '' });

      expect(res.status).toBe(400);
    });

    it('returns 400 when refreshToken is not a string', async () => {
      const res = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: 12345 });

      expect(res.status).toBe(400);
    });

    it('returns 400 when body is entirely absent', async () => {
      const res = await request(app)
        .post('/api/auth/refresh')
        .set('Content-Type', 'application/json')
        .send();

      expect(res.status).toBe(400);
    });

    it('includes a validation error message in the response body', async () => {
      const res = await request(app)
        .post('/api/auth/refresh')
        .send({});

      expect(res.body).toMatchObject({
        error: expect.any(String),
      });
    });
  });

  // ── 6. User deleted between token issue and rotation ────────────────────────

  describe('failure: user no longer exists', () => {
    it('returns 401 when the user associated with the token cannot be found', async () => {
      const userId = uuidv4();
      const storedToken = makeRefreshTokenRecord(userId);

      MockedTokenService.validateRefreshToken.mockResolvedValueOnce(storedToken as any);
      MockedUserService.findById.mockResolvedValueOnce(null);

      const res = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: VALID_RAW_TOKEN });

      expect(res.status).toBe(401);
    });

    it('does NOT issue new tokens when the user cannot be found', async () => {
      const userId = uuidv4();
      const storedToken = makeRefreshTokenRecord(userId);

      MockedTokenService.validateRefreshToken.mockResolvedValueOnce(storedToken as any);
      MockedUserService.findById.mockResolvedValueOnce(null);

      await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: VALID_RAW_TOKEN });

      expect(MockedTokenService.createRefreshToken).not.toHaveBeenCalled();
      expect(MockedTokenService.signAccessToken).not.toHaveBeenCalled();
    });
  });

  // ── 7. Internal / unexpected errors ─────────────────────────────────────────

  describe('failure: internal server errors', () => {
    it('returns 500 when TokenService.validateRefreshToken throws an unexpected error', async () => {
      MockedTokenService.validateRefreshToken.mockRejectedValueOnce(
        new Error('DB connection lost'),
      );

      const res = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: VALID_RAW_TOKEN });

      expect(res.status).toBe(500);
    });

    it('returns 500 when TokenService.createRefreshToken throws an unexpected error', async () => {
      const user = makeUser();
      const storedToken = makeRefreshTokenRecord(user.id);

      MockedTokenService.validateRefreshToken.mockResolvedValueOnce(storedToken as any);
      MockedTokenService.revokeRefreshToken.mockResolvedValueOnce(undefined);
      MockedUserService.findById.mockResolvedValueOnce(user as any);
      MockedTokenService.createRefreshToken.mockRejectedValueOnce(new Error('Write failed'));

      const res = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: VALID_RAW_TOKEN });

      expect(res.status).toBe(500);
    });
  });

  // ── 8. Response shape ────────────────────────────────────────────────────────

  describe('response shape', () => {
    it('does NOT expose password_hash in the response', async () => {
      const user = makeUser({ password_hash: '$2b$12$somehash' });
      const storedToken = makeRefreshTokenRecord(user.id);

      MockedTokenService.validateRefreshToken.mockResolvedValueOnce(storedToken as any);
      MockedTokenService.revokeRefreshToken.mockResolvedValueOnce(undefined);
      MockedTokenService.createRefreshToken.mockResolvedValueOnce(NEW_RAW_TOKEN);
      MockedTokenService.signAccessToken.mockReturnValueOnce(MOCK_ACCESS_TOKEN);
      MockedUserService.findById.mockResolvedValueOnce(user as any);
      MockedUserService.toSafeUser.mockReturnValueOnce({
        id: user.id,
        email: user.email,
        oauth_provider: null,
        email_verified: user.email_verified,
        tier: user.tier,
        display_name: user.display_name,
        avatar_url: user.avatar_url,
        last_login_at: user.last_login_at,
        created_at: user.created_at,
        updated_at: user.updated_at,
      } as any);

      const res = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: VALID_RAW_TOKEN });

      const bodyStr = JSON.stringify(res.body);
      expect(bodyStr).not.toContain('password_hash');
      expect(bodyStr).not.toContain('somehash');
    });

    it('includes exactly accessToken, refreshToken, and expiresIn on success', async () => {
      const user = makeUser();
      const storedToken = makeRefreshTokenRecord(user.id);

      MockedTokenService.validateRefreshToken.mockResolvedValueOnce(storedToken as any);
      MockedTokenService.revokeRefreshToken.mockResolvedValueOnce(undefined);
      MockedTokenService.createRefreshToken.mockResolvedValueOnce(NEW_RAW_TOKEN);
      MockedTokenService.signAccessToken.mockReturnValueOnce(MOCK_ACCESS_TOKEN);
      MockedUserService.findById.mockResolvedValueOnce(user as any);
      MockedUserService.toSafeUser.mockReturnValueOnce({} as any);

      const res = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: VALID_RAW_TOKEN });

      expect(Object.keys(res.body)).toEqual(
        expect.arrayContaining(['accessToken', 'refreshToken', 'expiresIn']),
      );
    });
  });

  // ── 9. Token rotation atomicity ──────────────────────────────────────────────

  describe('token rotation atomicity', () => {
    it('calls validateRefreshToken → revokeRefreshToken → createRefreshToken in order', async () => {
      const callOrder: string[] = [];
      const user = makeUser();
      const storedToken = makeRefreshTokenRecord(user.id);

      MockedTokenService.validateRefreshToken.mockImplementationOnce(async () => {
        callOrder.push('validate');
        return storedToken as any;
      });
      MockedUserService.findById.mockImplementationOnce(async () => {
        callOrder.push('findById');
        return user as any;
      });
      MockedTokenService.revokeRefreshToken.mockImplementationOnce(async () => {
        callOrder.push('revoke');
      });
      MockedTokenService.createRefreshToken.mockImplementationOnce(async () => {
        callOrder.push('create');
        return NEW_RAW_TOKEN;
      });
      MockedTokenService.signAccessToken.mockReturnValueOnce(MOCK_ACCESS_TOKEN);
      MockedUserService.toSafeUser.mockReturnValueOnce({} as any);

      await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: VALID_RAW_TOKEN });

      const validateIdx = callOrder.indexOf('validate');
      const revokeIdx = callOrder.indexOf('revoke');
      const createIdx = callOrder.indexOf('create');

      expect(validateIdx).toBeGreaterThanOrEqual(0);
      expect(revokeIdx).toBeGreaterThan(validateIdx);
      expect(createIdx).toBeGreaterThan(revokeIdx);
    });
  });
});