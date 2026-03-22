import request from 'supertest';
import express from 'express';
import { Pool } from 'pg';
import bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';

// ─── Mock dependencies before any imports that use them ───────────────────────

jest.mock('../../../src/db', () => ({
  pool: {
    query: jest.fn(),
    connect: jest.fn(),
  },
}));

jest.mock('../services/EmailService', () => ({
  EmailService: {
    sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
    sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('../services/TokenService', () => ({
  TokenService: {
    signAccessToken: jest.fn().mockReturnValue('mock.access.token'),
    verifyAccessToken: jest.fn(),
    generateOpaqueToken: jest.fn().mockReturnValue('mock-opaque-token-64-chars-long-random-hex-string-padded'),
    hashToken: jest.fn().mockReturnValue('mock-hashed-token'),
    createRefreshToken: jest.fn().mockResolvedValue('mock-refresh-token'),
    validateRefreshToken: jest.fn(),
    revokeRefreshToken: jest.fn().mockResolvedValue(undefined),
    revokeAllUserTokens: jest.fn().mockResolvedValue(undefined),
  },
}));

// ─── Import after mocks ────────────────────────────────────────────────────────

import { pool } from '../../../src/db';
import { TokenService } from '../services/TokenService';

// ─── Build test app ────────────────────────────────────────────────────────────

function buildApp() {
  const app = express();
  app.use(express.json());

  // Dynamically require the router to pick up mocks
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const loginRouter = require('../routes/login').default;
  app.use('/api/auth/login', loginRouter);

  // Generic error handler
  app.use(
    (
      err: { status?: number; message?: string; code?: string },
      _req: express.Request,
      res: express.Response,
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      _next: express.NextFunction,
    ) => {
      const status = err.status ?? 500;
      res.status(status).json({
        error: err.message ?? 'Internal Server Error',
        code: err.code,
      });
    },
  );

  return app;
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

const mockPool = pool as jest.Mocked<Pool>;

function makeUser(overrides: Record<string, unknown> = {}) {
  return {
    id: uuidv4(),
    email: 'user@example.com',
    password_hash: null as string | null,
    oauth_provider: null,
    oauth_provider_id: null,
    email_verified: true,
    tier: 'free',
    display_name: 'Test User',
    avatar_url: null,
    last_login_at: null,
    created_at: new Date(),
    updated_at: new Date(),
    ...overrides,
  };
}

async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('POST /api/auth/login', () => {
  let app: express.Application;

  beforeEach(() => {
    jest.clearAllMocks();
    app = buildApp();

    // Default: TokenService.signAccessToken returns a stable token
    (TokenService.signAccessToken as jest.Mock).mockReturnValue('mock.access.token');
    // Default: createRefreshToken returns a stable refresh token
    (TokenService.createRefreshToken as jest.Mock).mockResolvedValue('mock-refresh-token');
  });

  // ── 1. Successful login ─────────────────────────────────────────────────────

  describe('success case', () => {
    it('returns 200 with accessToken, refreshToken, expiresIn, and safe user on valid credentials', async () => {
      const plainPassword = 'ValidPass123!';
      const passwordHash = await hashPassword(plainPassword);
      const user = makeUser({ email: 'user@example.com', password_hash: passwordHash, email_verified: true });

      // First DB query: find user by email
      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [user], rowCount: 1 });
      // Second DB query: update last_login_at
      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [{ ...user, last_login_at: new Date() }], rowCount: 1 });

      const res = await request(app).post('/api/auth/login').send({
        email: 'user@example.com',
        password: plainPassword,
      });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        accessToken: expect.any(String),
        refreshToken: expect.any(String),
        expiresIn: expect.any(Number),
        user: expect.objectContaining({
          id: user.id,
          email: user.email,
          email_verified: true,
          tier: 'free',
        }),
      });

      // password_hash must NOT be exposed
      expect(res.body.user.password_hash).toBeUndefined();
      // oauth_provider_id must NOT be exposed
      expect(res.body.user.oauth_provider_id).toBeUndefined();
    });

    it('calls TokenService.signAccessToken with correct sub, email, and tier', async () => {
      const plainPassword = 'ValidPass123!';
      const passwordHash = await hashPassword(plainPassword);
      const user = makeUser({ email: 'pro@example.com', password_hash: passwordHash, tier: 'pro' });

      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [user], rowCount: 1 });
      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [user], rowCount: 1 });

      await request(app).post('/api/auth/login').send({
        email: 'pro@example.com',
        password: plainPassword,
      });

      expect(TokenService.signAccessToken).toHaveBeenCalledWith(
        expect.objectContaining({
          sub: user.id,
          email: user.email,
          tier: 'pro',
        }),
      );
    });

    it('calls TokenService.createRefreshToken with the user id and metadata', async () => {
      const plainPassword = 'ValidPass123!';
      const passwordHash = await hashPassword(plainPassword);
      const user = makeUser({ password_hash: passwordHash });

      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [user], rowCount: 1 });
      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [user], rowCount: 1 });

      await request(app)
        .post('/api/auth/login')
        .set('User-Agent', 'TestAgent/1.0')
        .send({ email: user.email, password: plainPassword });

      expect(TokenService.createRefreshToken).toHaveBeenCalledWith(
        user.id,
        expect.objectContaining({
          userAgent: expect.any(String),
        }),
      );
    });

    it('returns expiresIn as a positive integer (seconds)', async () => {
      const plainPassword = 'ValidPass123!';
      const passwordHash = await hashPassword(plainPassword);
      const user = makeUser({ password_hash: passwordHash });

      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [user], rowCount: 1 });
      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [user], rowCount: 1 });

      const res = await request(app).post('/api/auth/login').send({
        email: user.email,
        password: plainPassword,
      });

      expect(res.status).toBe(200);
      expect(typeof res.body.expiresIn).toBe('number');
      expect(res.body.expiresIn).toBeGreaterThan(0);
      expect(Number.isInteger(res.body.expiresIn)).toBe(true);
    });
  });

  // ── 2. Wrong password ──────────────────────────────────────────────────────

  describe('wrong password', () => {
    it('returns 401 when password does not match stored hash', async () => {
      const correctHash = await hashPassword('CorrectPassword!');
      const user = makeUser({ password_hash: correctHash, email_verified: true });

      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [user], rowCount: 1 });

      const res = await request(app).post('/api/auth/login').send({
        email: user.email,
        password: 'WrongPassword!',
      });

      expect(res.status).toBe(401);
      expect(res.body).toMatchObject({
        error: expect.any(String),
      });
    });

    it('does NOT issue tokens when password is wrong', async () => {
      const correctHash = await hashPassword('CorrectPassword!');
      const user = makeUser({ password_hash: correctHash });

      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [user], rowCount: 1 });

      await request(app).post('/api/auth/login').send({
        email: user.email,
        password: 'WrongPassword!',
      });

      expect(TokenService.signAccessToken).not.toHaveBeenCalled();
      expect(TokenService.createRefreshToken).not.toHaveBeenCalled();
    });

    it('returns 401 for empty password string', async () => {
      const correctHash = await hashPassword('SomePassword!');
      const user = makeUser({ password_hash: correctHash });

      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [user], rowCount: 1 });

      const res = await request(app).post('/api/auth/login').send({
        email: user.email,
        password: '',
      });

      // Could be 400 (validation) or 401 depending on implementation
      expect([400, 401]).toContain(res.status);
    });

    it('does not reveal whether the account exists vs wrong password (timing-safe response)', async () => {
      // Both wrong-password and not-found should return identical HTTP status
      const correctHash = await hashPassword('CorrectPassword!');
      const user = makeUser({ password_hash: correctHash });

      // Wrong password case
      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [user], rowCount: 1 });
      const wrongPassRes = await request(app).post('/api/auth/login').send({
        email: user.email,
        password: 'WrongPassword!',
      });

      // Not found case
      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [], rowCount: 0 });
      const notFoundRes = await request(app).post('/api/auth/login').send({
        email: 'nonexistent@example.com',
        password: 'WrongPassword!',
      });

      expect(wrongPassRes.status).toBe(notFoundRes.status);
    });
  });

  // ── 3. Unverified email ────────────────────────────────────────────────────

  describe('unverified email', () => {
    it('returns 403 when email_verified is false', async () => {
      const plainPassword = 'ValidPass123!';
      const passwordHash = await hashPassword(plainPassword);
      const user = makeUser({ password_hash: passwordHash, email_verified: false });

      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [user], rowCount: 1 });

      const res = await request(app).post('/api/auth/login').send({
        email: user.email,
        password: plainPassword,
      });

      expect(res.status).toBe(403);
      expect(res.body).toMatchObject({
        error: expect.any(String),
      });
    });

    it('does NOT issue tokens when email is unverified', async () => {
      const plainPassword = 'ValidPass123!';
      const passwordHash = await hashPassword(plainPassword);
      const user = makeUser({ password_hash: passwordHash, email_verified: false });

      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [user], rowCount: 1 });

      await request(app).post('/api/auth/login').send({
        email: user.email,
        password: plainPassword,
      });

      expect(TokenService.signAccessToken).not.toHaveBeenCalled();
      expect(TokenService.createRefreshToken).not.toHaveBeenCalled();
    });

    it('response body contains a code indicating unverified email', async () => {
      const plainPassword = 'ValidPass123!';
      const passwordHash = await hashPassword(plainPassword);
      const user = makeUser({ password_hash: passwordHash, email_verified: false });

      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [user], rowCount: 1 });

      const res = await request(app).post('/api/auth/login').send({
        email: user.email,
        password: plainPassword,
      });

      expect(res.status).toBe(403);
      // Either a code field or error message should mention verification
      const bodyStr = JSON.stringify(res.body).toLowerCase();
      const mentionsVerification =
        bodyStr.includes('verif') || bodyStr.includes('confirm') || bodyStr.includes('email_not_verified');
      expect(mentionsVerification).toBe(true);
    });
  });

  // ── 4. User not found ──────────────────────────────────────────────────────

  describe('user not found', () => {
    it('returns 401 when no user exists for the given email', async () => {
      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [], rowCount: 0 });

      const res = await request(app).post('/api/auth/login').send({
        email: 'ghost@example.com',
        password: 'SomePassword123!',
      });

      expect(res.status).toBe(401);
    });

    it('does NOT issue tokens when user is not found', async () => {
      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [], rowCount: 0 });

      await request(app).post('/api/auth/login').send({
        email: 'ghost@example.com',
        password: 'SomePassword123!',
      });

      expect(TokenService.signAccessToken).not.toHaveBeenCalled();
      expect(TokenService.createRefreshToken).not.toHaveBeenCalled();
    });

    it('returns 401 (not 404) to avoid user enumeration', async () => {
      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [], rowCount: 0 });

      const res = await request(app).post('/api/auth/login').send({
        email: 'doesnotexist@example.com',
        password: 'AnyPassword123!',
      });

      // Must be 401, not 404 — no user enumeration
      expect(res.status).toBe(401);
      expect(res.status).not.toBe(404);
    });
  });

  // ── 5. Input validation ────────────────────────────────────────────────────

  describe('input validation', () => {
    it('returns 400 when email is missing', async () => {
      const res = await request(app).post('/api/auth/login').send({
        password: 'ValidPass123!',
      });

      expect(res.status).toBe(400);
    });

    it('returns 400 when password is missing', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'user@example.com',
      });

      expect(res.status).toBe(400);
    });

    it('returns 400 when email is not a valid email address', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'not-an-email',
        password: 'ValidPass123!',
      });

      expect(res.status).toBe(400);
    });

    it('returns 400 when request body is empty', async () => {
      const res = await request(app).post('/api/auth/login').send({});

      expect(res.status).toBe(400);
    });

    it('does not query the database when validation fails', async () => {
      await request(app).post('/api/auth/login').send({
        email: 'bad-email',
        password: 'pass',
      });

      expect(mockPool.query).not.toHaveBeenCalled();
    });
  });

  // ── 6. OAuth users (no password_hash) ─────────────────────────────────────

  describe('oauth user attempting password login', () => {
    it('returns 401 when user has no password_hash (OAuth-only account)', async () => {
      const user = makeUser({ password_hash: null, oauth_provider: 'google', email_verified: true });

      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [user], rowCount: 1 });

      const res = await request(app).post('/api/auth/login').send({
        email: user.email,
        password: 'SomePassword123!',
      });

      expect(res.status).toBe(401);
    });

    it('does NOT issue tokens for OAuth-only accounts', async () => {
      const user = makeUser({ password_hash: null, oauth_provider: 'google', email_verified: true });

      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [user], rowCount: 1 });

      await request(app).post('/api/auth/login').send({
        email: user.email,
        password: 'SomePassword123!',
      });

      expect(TokenService.signAccessToken).not.toHaveBeenCalled();
      expect(TokenService.createRefreshToken).not.toHaveBeenCalled();
    });
  });

  // ── 7. Database errors ─────────────────────────────────────────────────────

  describe('database errors', () => {
    it('returns 500 when the database throws an unexpected error', async () => {
      (mockPool.query as jest.Mock).mockRejectedValueOnce(new Error('Connection refused'));

      const res = await request(app).post('/api/auth/login').send({
        email: 'user@example.com',
        password: 'ValidPass123!',
      });

      expect(res.status).toBe(500);
    });

    it('does not expose internal error details in the response', async () => {
      (mockPool.query as jest.Mock).mockRejectedValueOnce(new Error('pg: connection to server failed'));

      const res = await request(app).post('/api/auth/login').send({
        email: 'user@example.com',
        password: 'ValidPass123!',
      });

      expect(res.status).toBe(500);
      const bodyStr = JSON.stringify(res.body);
      expect(bodyStr).not.toContain('pg:');
      expect(bodyStr).not.toContain('connection to server');
    });
  });

  // ── 8. Content-Type ────────────────────────────────────────────────────────

  describe('content-type', () => {
    it('responds with JSON content-type on success', async () => {
      const plainPassword = 'ValidPass123!';
      const passwordHash = await hashPassword(plainPassword);
      const user = makeUser({ password_hash: passwordHash, email_verified: true });

      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [user], rowCount: 1 });
      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [user], rowCount: 1 });

      const res = await request(app).post('/api/auth/login').send({
        email: user.email,
        password: plainPassword,
      });

      expect(res.headers['content-type']).toMatch(/application\/json/);
    });

    it('responds with JSON content-type on error', async () => {
      (mockPool.query as jest.Mock).mockResolvedValueOnce({ rows: [], rowCount: 0 });

      const res = await request(app).post('/api/auth/login').send({
        email: 'ghost@example.com',
        password: 'SomePass123!',
      });

      expect(res.headers['content-type']).toMatch(/application\/json/);
    });
  });
});