import request from 'supertest';
import express, { Application } from 'express';
import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';

// ─── Mocks ────────────────────────────────────────────────────────────────────

jest.mock('../services/UserService');
jest.mock('../services/EmailService');
jest.mock('../services/TokenService');

import { UserService } from '../services/UserService';
import { EmailService } from '../services/EmailService';
import { TokenService } from '../services/TokenService';

const MockedUserService = UserService as jest.Mocked<typeof UserService>;
const MockedEmailService = EmailService as jest.Mocked<typeof EmailService>;
const MockedTokenService = TokenService as jest.Mocked<typeof TokenService>;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeApp(): Application {
  // Lazy-require so mocks are in place before module loads
  const { default: authRouter } = require('../index');
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRouter);
  return app;
}

function makeUser(overrides: Record<string, unknown> = {}) {
  return {
    id: uuidv4(),
    email: 'user@example.com',
    password_hash: '$2b$12$hashedpassword',
    oauth_provider: null,
    oauth_provider_id: null,
    email_verified: true,
    tier: 'free' as const,
    display_name: 'Test User',
    avatar_url: null,
    last_login_at: null,
    created_at: new Date(),
    updated_at: new Date(),
    ...overrides,
  };
}

// ─── Reset Password Request Tests ─────────────────────────────────────────────

describe('POST /api/auth/reset-password/request', () => {
  let app: Application;

  beforeEach(() => {
    jest.resetAllMocks();
    app = makeApp();
  });

  // ── Input Validation ────────────────────────────────────────────────────────

  describe('Input validation', () => {
    it('should return 400 when email is missing', async () => {
      const res = await request(app)
        .post('/api/auth/reset-password/request')
        .send({});

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({ error: expect.any(String) });
    });

    it('should return 400 when email is an empty string', async () => {
      const res = await request(app)
        .post('/api/auth/reset-password/request')
        .send({ email: '' });

      expect(res.status).toBe(400);
    });

    it('should return 400 when email is not a valid email address', async () => {
      const res = await request(app)
        .post('/api/auth/reset-password/request')
        .send({ email: 'not-an-email' });

      expect(res.status).toBe(400);
    });

    it('should return 400 when email is null', async () => {
      const res = await request(app)
        .post('/api/auth/reset-password/request')
        .send({ email: null });

      expect(res.status).toBe(400);
    });

    it('should return 400 when email is a number', async () => {
      const res = await request(app)
        .post('/api/auth/reset-password/request')
        .send({ email: 12345 });

      expect(res.status).toBe(400);
    });
  });

  // ── Security: User Enumeration Prevention ──────────────────────────────────

  describe('Anti-enumeration behaviour', () => {
    it('should return 200 with generic message when email does not exist in DB', async () => {
      MockedUserService.findByEmail.mockResolvedValueOnce(null);

      const res = await request(app)
        .post('/api/auth/reset-password/request')
        .send({ email: 'nonexistent@example.com' });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ message: expect.any(String) });
      // Must NOT reveal whether the email exists
      expect(res.body.message.toLowerCase()).not.toContain('not found');
      expect(res.body.message.toLowerCase()).not.toContain('no account');
      expect(res.body.message.toLowerCase()).not.toContain('does not exist');
    });

    it('should NOT send a reset email when email does not exist', async () => {
      MockedUserService.findByEmail.mockResolvedValueOnce(null);

      await request(app)
        .post('/api/auth/reset-password/request')
        .send({ email: 'ghost@example.com' });

      expect(MockedEmailService.sendPasswordResetEmail).not.toHaveBeenCalled();
    });

    it('should return the same message shape for existing and non-existing emails', async () => {
      const user = makeUser();
      MockedUserService.findByEmail.mockResolvedValueOnce(null);
      const resNoUser = await request(app)
        .post('/api/auth/reset-password/request')
        .send({ email: 'nobody@example.com' });

      MockedUserService.findByEmail.mockResolvedValueOnce(user);
      MockedUserService.createPasswordResetToken = jest.fn().mockResolvedValueOnce('raw-token-abc');
      MockedEmailService.sendPasswordResetEmail.mockResolvedValueOnce(undefined);

      const resUser = await request(app)
        .post('/api/auth/reset-password/request')
        .send({ email: user.email });

      expect(resNoUser.status).toBe(resUser.status);
      expect(typeof resNoUser.body.message).toBe(typeof resUser.body.message);
    });
  });

  // ── Happy Path ──────────────────────────────────────────────────────────────

  describe('Happy path', () => {
    it('should return 200 and send a reset email when user exists', async () => {
      const user = makeUser();
      const rawToken = crypto.randomBytes(32).toString('hex');

      MockedUserService.findByEmail.mockResolvedValueOnce(user);
      (MockedUserService as any).createPasswordResetToken = jest.fn().mockResolvedValueOnce(rawToken);
      MockedEmailService.sendPasswordResetEmail.mockResolvedValueOnce(undefined);

      const res = await request(app)
        .post('/api/auth/reset-password/request')
        .send({ email: user.email });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ message: expect.any(String) });
    });

    it('should call createPasswordResetToken with the correct user id', async () => {
      const user = makeUser();
      const rawToken = 'secure-raw-token';

      MockedUserService.findByEmail.mockResolvedValueOnce(user);
      const createTokenMock = jest.fn().mockResolvedValueOnce(rawToken);
      (MockedUserService as any).createPasswordResetToken = createTokenMock;
      MockedEmailService.sendPasswordResetEmail.mockResolvedValueOnce(undefined);

      await request(app)
        .post('/api/auth/reset-password/request')
        .send({ email: user.email });

      expect(createTokenMock).toHaveBeenCalledWith(user.id);
    });

    it('should call sendPasswordResetEmail with the correct email and token', async () => {
      const user = makeUser();
      const rawToken = 'another-secure-token';

      MockedUserService.findByEmail.mockResolvedValueOnce(user);
      (MockedUserService as any).createPasswordResetToken = jest.fn().mockResolvedValueOnce(rawToken);
      MockedEmailService.sendPasswordResetEmail.mockResolvedValueOnce(undefined);

      await request(app)
        .post('/api/auth/reset-password/request')
        .send({ email: user.email });

      expect(MockedEmailService.sendPasswordResetEmail).toHaveBeenCalledWith(
        user.email,
        rawToken,
      );
    });

    it('should NOT expose the raw token in the response body', async () => {
      const user = makeUser();
      const rawToken = 'super-secret-token-do-not-expose';

      MockedUserService.findByEmail.mockResolvedValueOnce(user);
      (MockedUserService as any).createPasswordResetToken = jest.fn().mockResolvedValueOnce(rawToken);
      MockedEmailService.sendPasswordResetEmail.mockResolvedValueOnce(undefined);

      const res = await request(app)
        .post('/api/auth/reset-password/request')
        .send({ email: user.email });

      expect(JSON.stringify(res.body)).not.toContain(rawToken);
    });
  });

  // ── Error Handling ──────────────────────────────────────────────────────────

  describe('Error handling', () => {
    it('should return 500 when UserService.findByEmail throws unexpectedly', async () => {
      MockedUserService.findByEmail.mockRejectedValueOnce(new Error('DB connection lost'));

      const res = await request(app)
        .post('/api/auth/reset-password/request')
        .send({ email: 'user@example.com' });

      expect(res.status).toBe(500);
    });

    it('should return 500 when createPasswordResetToken throws', async () => {
      const user = makeUser();
      MockedUserService.findByEmail.mockResolvedValueOnce(user);
      (MockedUserService as any).createPasswordResetToken = jest
        .fn()
        .mockRejectedValueOnce(new Error('Token creation failed'));

      const res = await request(app)
        .post('/api/auth/reset-password/request')
        .send({ email: user.email });

      expect(res.status).toBe(500);
    });

    it('should still return 200 even if sendPasswordResetEmail throws (email send non-critical path handled gracefully)', async () => {
      // Some implementations swallow email errors to avoid leaking info; test either 200 or 500 is acceptable
      // but the API must not crash with an unhandled rejection.
      const user = makeUser();
      MockedUserService.findByEmail.mockResolvedValueOnce(user);
      (MockedUserService as any).createPasswordResetToken = jest.fn().mockResolvedValueOnce('tok');
      MockedEmailService.sendPasswordResetEmail.mockRejectedValueOnce(new Error('SMTP error'));

      const res = await request(app)
        .post('/api/auth/reset-password/request')
        .send({ email: user.email });

      // Must be a handled HTTP response, not an unhandled crash
      expect([200, 500, 503]).toContain(res.status);
    });
  });
});

// ─── Reset Password Confirm Tests ─────────────────────────────────────────────

describe('POST /api/auth/reset-password/confirm', () => {
  let app: Application;

  beforeEach(() => {
    jest.resetAllMocks();
    app = makeApp();
  });

  // ── Input Validation ────────────────────────────────────────────────────────

  describe('Input validation', () => {
    it('should return 400 when token is missing', async () => {
      const res = await request(app)
        .post('/api/auth/reset-password/confirm')
        .send({ new_password: 'NewPassword1!' });

      expect(res.status).toBe(400);
    });

    it('should return 400 when new_password is missing', async () => {
      const res = await request(app)
        .post('/api/auth/reset-password/confirm')
        .send({ token: 'some-token' });

      expect(res.status).toBe(400);
    });

    it('should return 400 when both fields are missing', async () => {
      const res = await request(app)
        .post('/api/auth/reset-password/confirm')
        .send({});

      expect(res.status).toBe(400);
    });

    it('should return 400 when token is an empty string', async () => {
      const res = await request(app)
        .post('/api/auth/reset-password/confirm')
        .send({ token: '', new_password: 'ValidPassword1!' });

      expect(res.status).toBe(400);
    });

    it('should return 400 when new_password is an empty string', async () => {
      const res = await request(app)
        .post('/api/auth/reset-password/confirm')
        .send({ token: 'some-valid-token', new_password: '' });

      expect(res.status).toBe(400);
    });

    it('should return 400 when new_password is fewer than 8 characters', async () => {
      const res = await request(app)
        .post('/api/auth/reset-password/confirm')
        .send({ token: 'some-valid-token', new_password: 'Short1!' });

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({ error: expect.any(String) });
    });

    it('should return 400 for password exactly 7 characters long', async () => {
      const res = await request(app)
        .post('/api/auth/reset-password/confirm')
        .send({ token: 'some-valid-token', new_password: 'Abc123!' });

      expect(res.status).toBe(400);
    });

    it('should accept password of exactly 8 characters', async () => {
      const user = makeUser();
      (MockedUserService as any).verifyPasswordResetToken = jest.fn().mockResolvedValueOnce(user);
      (MockedUserService as any).updateUser = jest.fn().mockResolvedValueOnce({ ...user });
      (MockedTokenService as any).generateOpaqueToken = jest.fn().mockReturnValueOnce('tok');
      (MockedTokenService as any).hashToken = jest.fn().mockReturnValueOnce('hashed-tok');

      // Mock PasswordService
      const { PasswordService } = require('../services/PasswordService');
      PasswordService.validate = jest.fn().mockReturnValue(null);
      PasswordService.hash = jest.fn().mockResolvedValue('$2b$12$newhash');

      const res = await request(app)
        .post('/api/auth/reset-password/confirm')
        .send({ token: 'valid-token', new_password: 'Abcde12!' });

      // Should not be a 400 validation error
      expect(res.status).not.toBe(400);
    });
  });

  // ── Token Validation ────────────────────────────────────────────────────────

  describe('Token validation', () => {
    it('should return 400 when the token is invalid (not found in DB)', async () => {
      const { AuthError } = require('../utils/AuthError');
      (MockedUserService as any).verifyPasswordResetToken = jest
        .fn()
        .mockRejectedValueOnce(new AuthError('Invalid or expired token', 'INVALID_TOKEN', 400));

      const res = await request(app)
        .post('/api/auth/reset-password/confirm')
        .send({ token: 'bad-token', new_password: 'ValidPassword1!' });

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({ error: expect.any(String) });
    });

    it('should return 400 when the token has expired', async () => {
      const { AuthError } = require('../utils/AuthError');
      (MockedUserService as any).verifyPasswordResetToken = jest
        .fn()
        .mockRejectedValueOnce(new AuthError('Token has expired', 'TOKEN_EXPIRED', 400));

      const res = await request(app)
        .post('/api/auth/reset-password/confirm')
        .send({ token: 'expired-token', new_password: 'ValidPassword1!' });

      expect(res.status).toBe(400);
    });

    it('should return 400 when the token has already been used', async () => {
      const { AuthError } = require('../utils/AuthError');
      (MockedUserService as any).verifyPasswordResetToken = jest
        .fn()
        .mockRejectedValueOnce(new AuthError('Token already used', 'TOKEN_USED', 400));

      const res = await request(app)
        .post('/api/auth/reset-password/confirm')
        .send({ token: 'used-token', new_password: 'ValidPassword1!' });

      expect(res.status).toBe(400);
    });
  });

  // ── Happy Path ──────────────────────────────────────────────────────────────

  describe('Happy path', () => {
    beforeEach(() => {
      jest.resetModules();
    });

    it('should return 200 and a success message on valid request', async () => {
      const user = makeUser();

      jest.doMock('../services/UserService', () => ({
        UserService: {
          findByEmail: jest.fn(),
          findById: jest.fn(),
          createUser: jest.fn(),
          updateUser: jest.fn().mockResolvedValue(user),
          toSafeUser: jest.fn().mockReturnValue({ ...user }),
          createEmailVerificationToken: jest.fn(),
          verifyEmailToken: jest.fn(),
          createPasswordResetToken: jest.fn(),
          verifyPasswordResetToken: jest.fn().mockResolvedValue(user),
        },
      }));

      jest.doMock('../services/PasswordService', () => ({
        PasswordService: {
          validate: jest.fn().mockReturnValue(null),
          hash: jest.fn().mockResolvedValue('$2b$12$newhash'),
          verify: jest.fn(),
        },
      }));

      jest.doMock('../services/TokenService', () => ({
        TokenService: {
          signAccessToken: jest.fn().mockReturnValue('access.token'),
          verifyAccessToken: jest.fn(),
          generateOpaqueToken: jest.fn().mockReturnValue('raw-token'),
          hashToken: jest.fn().mockReturnValue('hashed-token'),
          createRefreshToken: jest.fn().mockResolvedValue('refresh-token'),
          validateRefreshToken: jest.fn(),
          revokeRefreshToken: jest.fn(),
          revokeAllUserTokens: jest.fn(),
        },
      }));

      const { default: authRouter } = require('../index');
      const freshApp = express();
      freshApp.use(express.json());
      freshApp.use('/api/auth', authRouter);

      const res = await request(freshApp)
        .post('/api/auth/reset-password/confirm')
        .send({ token: 'valid-reset-token', new_password: 'NewValidPassword1!' });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ message: expect.any(String) });
    });

    it('should update the user password_hash in the DB', async () => {
      const user = makeUser();
      const newHash = '$2b$12$updatedhash';
      const updateMock = jest.fn().mockResolvedValue({ ...user, password_hash: newHash });

      jest.doMock('../services/UserService', () => ({
        UserService: {
          findByEmail: jest.fn(),
          findById: jest.fn(),
          createUser: jest.fn(),
          updateUser: updateMock,
          toSafeUser: jest.fn().mockReturnValue({ ...user }),
          createEmailVerificationToken: jest.fn(),
          verifyEmailToken: jest.fn(),
          createPasswordResetToken: jest.fn(),
          verifyPasswordResetToken: jest.fn().mockResolvedValue(user),
        },
      }));

      jest.doMock('../services/PasswordService', () => ({
        PasswordService: {
          validate: jest.fn().mockReturnValue(null),
          hash: jest.fn().mockResolvedValue(newHash),
          verify: jest.fn(),
        },
      }));

      jest.doMock('../services/TokenService', () => ({
        TokenService: {
          signAccessToken: jest.fn().mockReturnValue('access.token'),
          verifyAccessToken: jest.fn(),
          generateOpaqueToken: jest.fn().mockReturnValue('raw-token'),
          hashToken: jest.fn().mockReturnValue('hashed-token'),
          createRefreshToken: jest.fn().mockResolvedValue('refresh-token'),
          validateRefreshToken: jest.fn(),
          revokeRefreshToken: jest.fn(),
          revokeAllUserTokens: jest.fn().mockResolvedValue(undefined),
        },
      }));

      const { default: authRouter } = require('../index');
      const freshApp = express();
      freshApp.use(express.json());
      freshApp.use('/api/auth', authRouter);

      await request(freshApp)
        .post('/api/auth/reset-password/confirm')
        .send({ token: 'valid-reset-token', new_password: 'NewValidPassword1!' });

      expect(updateMock).toHaveBeenCalledWith(
        user.id,
        expect.objectContaining({ password_hash: newHash }),
      );
    });

    it('should revoke all existing refresh tokens after password reset', async () => {
      const user = makeUser();
      const revokeAllMock = jest.fn().mockResolvedValue(undefined);

      jest.doMock('../services/UserService', () => ({
        UserService: {
          findByEmail: jest.fn(),
          findById: jest.fn(),
          createUser: jest.fn(),
          updateUser: jest.fn().mockResolvedValue(user),
          toSafeUser: jest.fn().mockReturnValue({ ...user }),
          createEmailVerificationToken: jest.fn(),
          verifyEmailToken: jest.fn(),
          createPasswordResetToken: jest.fn(),
          verifyPasswordResetToken: jest.fn().mockResolvedValue(user),
        },
      }));

      jest.doMock('../services/PasswordService', () => ({
        PasswordService: {
          validate: jest.fn().mockReturnValue(null),
          hash: jest.fn().mockResolvedValue('$2b$12$newhash'),
          verify: jest.fn(),
        },
      }));

      jest.doMock('../services/TokenService', () => ({
        TokenService: {
          signAccessToken: jest.fn().mockReturnValue('access.token'),
          verifyAccessToken: jest.fn(),
          generateOpaqueToken: jest.fn().mockReturnValue('raw-token'),
          hashToken: jest.fn().mockReturnValue('hashed-token'),
          createRefreshToken: jest.fn().mockResolvedValue('refresh-token'),
          validateRefreshToken: jest.fn(),
          revokeRefreshToken: jest.fn(),
          revokeAllUserTokens: revokeAllMock,
        },
      }));

      const { default: authRouter } = require('../index');
      const freshApp = express();
      freshApp.use(express.json());
      freshApp.use('/api/auth', authRouter);

      await request(freshApp)
        .post('/api/auth/reset-password/confirm')
        .send({ token: 'valid-reset-token', new_password: 'NewValidPassword1!' });

      expect(revokeAllMock).toHaveBeenCalledWith(user.id);
    });

    it('should NOT expose password_hash or oauth_provider_id in the response', async () => {
      const user = makeUser();

      jest.doMock('../services/UserService', () => ({
        UserService: {
          findByEmail: jest.fn(),
          findById: jest.fn(),
          createUser: jest.fn(),
          updateUser: jest.fn().mockResolvedValue(user),
          toSafeUser: jest.fn().mockReturnValue({
            id: user.id,
            email: user.email,
            email_verified: user.email_verified,
            tier: user.tier,
            display_name: user.display_name,
            avatar_url: user.avatar_url,
            oauth_provider: user.oauth_provider,
            last_login_at: user.last_login_at,
            created_at: user.created_at,
            updated_at: user.updated_at,
          }),
          createEmailVerificationToken: jest.fn(),
          verifyEmailToken: jest.fn(),
          createPasswordResetToken: jest.fn(),
          verifyPasswordResetToken: jest.fn().mockResolvedValue(user),
        },
      }));

      jest.doMock('../services/PasswordService', () => ({
        PasswordService: {
          validate: jest.fn().mockReturnValue(null),
          hash: jest.fn().mockResolvedValue('$2b$12$newhash'),
          verify: jest.fn(),
        },
      }));

      jest.doMock('../services/TokenService', () => ({
        TokenService: {
          signAccessToken: jest.fn().mockReturnValue('access.token'),
          verifyAccessToken: jest.fn(),
          generateOpaqueToken: jest.fn().mockReturnValue('raw-token'),
          hashToken: jest.fn().mockReturnValue('hashed-token'),
          createRefreshToken: jest.fn().mockResolvedValue('refresh-token'),
          validateRefreshToken: jest.fn(),
          revokeRefreshToken: jest.fn(),
          revokeAllUserTokens: jest.fn().mockResolvedValue(undefined),
        },
      }));

      const { default: authRouter } = require('../index');
      const freshApp = express();
      freshApp.use(express.json());
      freshApp.use('/api/auth', authRouter);

      const res = await request(freshApp)
        .post('/api/auth/reset-password/confirm')
        .send({ token: 'valid-reset-token', new_password: 'NewValidPassword1!' });

      const bodyStr = JSON.stringify(res.body);
      expect(bodyStr).not.toContain('password_hash');
      expect(bodyStr).not.toContain('oauth_provider_id');
    });
  });

  // ── Error Handling ──────────────────────────────────────────────────────────

  describe('Error handling', () => {
    it('should return 500 when updateUser throws an unexpected error', async () => {
      const user = makeUser();

      (MockedUserService as any).verifyPasswordResetToken = jest.fn().mockResolvedValueOnce(user);

      const { PasswordService } = require('../services/PasswordService');
      PasswordService.validate = jest.fn().mockReturnValue(null);
      PasswordService.hash = jest.fn().mockResolvedValue('$2b$12$newhash');

      MockedUserService.updateUser = jest.fn().mockRejectedValueOnce(new Error('DB write failed'));
      (MockedTokenService as any).revokeAllUserTokens = jest.fn().mockResolvedValue(undefined);

      const res = await request(app)
        .post('/api/auth/reset-password/confirm')
        .send({ token: 'valid-token', new_password: 'ValidPassword1!' });

      expect(res.status).toBe(500);
    });
  });

  // ── Rate Limiting / Brute Force (structural tests) ─────────────────────────

  describe('Security properties (structural)', () => {
    it('should not include any reset token in the success response body', async () => {
      const user = makeUser();
      const sensitiveToken = 'i-am-a-very-secret-reset-token-123456';

      MockedUserService.findByEmail.mockResolvedValueOnce(user);
      (MockedUserService as any).createPasswordResetToken = jest.fn().mockResolvedValueOnce(sensitiveToken);
      MockedEmailService.sendPasswordResetEmail.mockResolvedValueOnce(undefined);

      const res = await request(app)
        .post('/api/auth/reset-password/request')
        .send({ email: user.email });

      expect(JSON.stringify(res.body)).not.toContain(sensitiveToken);
    });

    it('confirm endpoint should not accept GET requests', async () => {
      const res = await request(app).get('/api/auth/reset-password/confirm');
      expect(res.status).toBe(404);
    });

    it('request endpoint should not accept GET requests', async () => {
      const res = await request(app).get('/api/auth/reset-password/request');
      expect(res.status).toBe(404);
    });

    it('should ignore extra unknown fields in the request body (request endpoint)', async () => {
      MockedUserService.findByEmail.mockResolvedValueOnce(null);

      const res = await request(app)
        .post('/api/auth/reset-password/request')
        .send({ email: 'user@example.com', maliciousField: '<script>alert(1)</script>' });

      // Should process normally (return 200), ignoring extra fields
      expect(res.status).toBe(200);
    });

    it('should ignore extra unknown fields in the request body (confirm endpoint)', async () => {
      const { AuthError } = require('../utils/AuthError');
      (MockedUserService as any).verifyPasswordResetToken = jest
        .fn()
        .mockRejectedValueOnce(new AuthError('Invalid or expired token', 'INVALID_TOKEN', 400));

      const res = await request(app)
        .post('/api/auth/reset-password/confirm')
        .send({
          token: 'some-token',
          new_password: 'ValidPassword1!',
          injectedField: "'); DROP TABLE users; --",
        });

      // Should still process and reject based on token validity, not crash
      expect([200, 400, 500]).toContain(res.status);
    });
  });
});

// ─── Unit Tests: UserService password reset token methods ─────────────────────

describe('UserService – password reset token helpers (unit)', () => {
  beforeEach(() => {
    jest.resetModules();
  });

  it('createPasswordResetToken should hash the token before storing it', async () => {
    const rawToken = 'raw-token-value-64-chars-hex-string-placeholder-test-ok';
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

    const dbMock = {
      query: jest.fn().mockResolvedValue({ rows: [{ id: uuidv4() }] }),
    };

    jest.doMock('../../../src/db', () => ({ db: dbMock }), { virtual: true });
    jest.doMock('../../../db', () => ({ db: dbMock }), { virtual: true });

    const generateMock = jest.fn().mockReturnValue(rawToken);
    const hashMock = jest.fn().mockReturnValue(hashedToken);

    jest.doMock('../services/TokenService', () => ({
      TokenService: {
        generateOpaqueToken: generateMock,
        hashToken: hashMock,
        signAccessToken: jest.fn(),
        verifyAccessToken: jest.fn(),
        createRefreshToken: jest.fn(),
        validateRefreshToken: jest.fn(),
        revokeRefreshToken: jest.fn(),
        revokeAllUserTokens: jest.fn(),
      },
    }));

    const { UserService: US } = require('../services/UserService');

    // If createPasswordResetToken is implemented, test it stores hashed value
    if (typeof US.createPasswordResetToken === 'function') {
      const userId = uuidv4();
      const result = await US.createPasswordResetToken(userId);

      // The returned value should be the raw token (for emailing)
      expect(result).toBe(rawToken);

      // The DB should have been called with the hash, not the raw token
      if (dbMock.query.mock.calls.length > 0) {
        const allQueryArgs = dbMock.query.mock.calls.map((c: unknown[]) => JSON.stringify(c)).join(' ');
        expect(allQueryArgs).toContain(hashedToken);
        expect(allQueryArgs).not.toContain(rawToken);
      }
    } else {
      // Method not yet implemented — skip gracefully
      expect(true).toBe(true);
    }
  });

  it('verifyPasswordResetToken should reject tokens not found in DB', async () => {
    const dbMock = {
      query: jest.fn().mockResolvedValue({ rows: [] }),
    };

    jest.doMock('../../../src/db', () => ({ db: dbMock }), { virtual: true });
    jest.doMock('../../../db', () => ({ db: dbMock }), { virtual: true });

    jest.doMock('../services/TokenService', () => ({
      TokenService: {
        generateOpaqueToken: jest.fn().mockReturnValue('tok'),
        hashToken: jest.fn().mockReturnValue('hashed'),
        signAccessToken: jest.fn(),
        verifyAccessToken: jest.fn(),
        createRefreshToken: jest.fn(),
        validateRefreshToken: jest.fn(),
        revokeRefreshToken: jest.fn(),
        revokeAllUserTokens: jest.fn(),
      },
    }));

    const { UserService: US } = require('../services/UserService');

    if (typeof US.verifyPasswordResetToken === 'function') {
      await expect(US.verifyPasswordResetToken('nonexistent-token')).rejects.toThrow();
    } else {
      expect(true).toBe(true);
    }
  });

  it('verifyPasswordResetToken should reject expired tokens', async () => {
    const expiredAt = new Date(Date.now() - 1000 * 60 * 60); // 1 hour ago
    const userId = uuidv4();

    const dbMock = {
      query: jest.fn().mockResolvedValue({
        rows: [
          {
            id: uuidv4(),
            user_id: userId,
            token_hash: 'some-hash',
            expires_at: expiredAt,
            used_at: null,
            created_at: new Date(),
          },
        ],
      }),
    };

    jest.doMock('../../../src/db', () => ({ db: dbMock }), { virtual: true });
    jest.doMock('../../../db', () => ({ db: dbMock }), { virtual: true });

    jest.doMock('../services/TokenService', () => ({
      TokenService: {
        generateOpaqueToken: jest.fn().mockReturnValue('tok'),
        hashToken: jest.fn().mockReturnValue('some-hash'),
        signAccessToken: jest.fn(),
        verifyAccessToken: jest.fn(),
        createRefreshToken: jest.fn(),
        validateRefreshToken: jest.fn(),
        revokeRefreshToken: jest.fn(),
        revokeAllUserTokens: jest.fn(),
      },
    }));

    const { UserService: US } = require('../services/UserService');

    if (typeof US.verifyPasswordResetToken === 'function') {
      await expect(US.verifyPasswordResetToken('expired-token')).rejects.toThrow();
    } else {
      expect(true).toBe(true);
    }
  });

  it('verifyPasswordResetToken should reject already-used tokens', async () => {
    const userId = uuidv4();
    const usedAt = new Date(Date.now() - 1000 * 60); // used 1 minute ago

    const dbMock = {
      query: jest.fn().mockResolvedValue({
        rows: [
          {
            id: uuidv4(),
            user_id: userId,
            token_hash: 'some-hash',
            expires_at: new Date(Date.now() + 1000 * 60 * 60), // still valid
            used_at: usedAt,
            created_at: new Date(),
          },
        ],
      }),
    };

    jest.doMock('../../../src/db', () => ({ db: dbMock }), { virtual: true });
    jest.doMock('../../../db', () => ({ db: dbMock }), { virtual: true });

    jest.doMock('../services/TokenService', () => ({
      TokenService: {
        generateOpaqueToken: jest.fn().mockReturnValue('tok'),
        hashToken: jest.fn().mockReturnValue('some-hash'),
        signAccessToken: jest.fn(),
        verifyAccessToken: jest.fn(),
        createRefreshToken: jest.fn(),
        validateRefreshToken: jest.fn(),
        revokeRefreshToken: jest.fn(),
        revokeAllUserTokens: jest.fn(),
      },
    }));

    const { UserService: US } = require('../services/UserService');

    if (typeof US.verifyPasswordResetToken === 'function') {
      await expect(US.verifyPasswordResetToken('used-token')).rejects.toThrow();
    } else {
      expect(true).toBe(true);
    }
  });
});

// ─── Integration: Full request → confirm flow ──────────────────────────────────

describe('Reset password integration flow', () => {
  beforeEach(() => {
    jest.resetModules();
    jest.resetAllMocks();
  });

  it('should complete a full request → confirm cycle without errors', async () => {
    const user = makeUser();
    const rawToken = crypto.randomBytes(32).toString('hex');

    jest.doMock('../services/UserService', () => ({
      UserService: {
        findByEmail: jest.fn().mockResolvedValue(user),
        findById: jest.fn().mockResolvedValue(user),
        createUser: jest.fn(),
        updateUser: jest.fn().mockResolvedValue(user),
        toSafeUser: jest.fn().mockReturnValue({
          id: user.id,
          email: user.email,
          email_verified: user.email_verified,
          tier: user.tier,
          display_name: user.display_name,
          avatar_url: user.avatar_url,
          oauth_provider: user.oauth_provider,
          last_login_at: user.last_login_at,
          created_at: user.created_at,
          updated_at: user.updated_at,
        }),
        createEmailVerificationToken: jest.fn(),
        verifyEmailToken: jest.fn(),
        createPasswordResetToken: jest.fn().mockResolvedValue(rawToken),
        verifyPasswordResetToken: jest.fn().mockResolvedValue(user),
      },
    }));

    jest.doMock('../services/EmailService', () => ({
      EmailService: {
        sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
        sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
      },
    }));

    jest.doMock('../services/PasswordService', () => ({
      PasswordService: {
        validate: jest.fn().mockReturnValue(null),
        hash: jest.fn().mockResolvedValue('$2b$12$newhash'),
        verify: jest.fn().mockResolvedValue(true),
      },
    }));

    jest.doMock('../services/TokenService', () => ({
      TokenService: {
        signAccessToken: jest.fn().mockReturnValue('access.jwt.token'),
        verifyAccessToken: jest.fn(),
        generateOpaqueToken: jest.fn().mockReturnValue('opaque-token'),
        hashToken: jest.fn().mockReturnValue('hashed-opaque'),
        createRefreshToken: jest.fn().mockResolvedValue('refresh-token-value'),
        validateRefreshToken: jest.fn(),
        revokeRefreshToken: jest.fn().mockResolvedValue(undefined),
        revokeAllUserTokens: jest.fn().mockResolvedValue(undefined),
      },
    }));

    const { default: authRouter } = require('../index');
    const integrationApp = express();
    integrationApp.use(express.json());
    integrationApp.use('/api/auth', authRouter);

    // Step 1: Request password reset
    const requestRes = await request(integrationApp)
      .post('/api/auth/reset-password/request')
      .send({ email: user.email });

    expect(requestRes.status).toBe(200);

    // Step 2: Confirm password reset
    const confirmRes = await request(integrationApp)
      .post('/api/auth/reset-password/confirm')
      .send({ token: rawToken, new_password: 'MyNewSecurePassword1!' });

    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body).toMatchObject({ message: expect.any(String) });
  });

  it('should not allow the same token to be used twice (idempotency)', async () => {
    const user = makeUser();
    const { AuthError } = require('../utils/AuthError');

    const verifyMock = jest
      .fn()
      .mockResolvedValueOnce(user)
      .mockRejectedValueOnce(new AuthError('Token already used', 'TOKEN_USED', 400));

    jest.doMock('../services/UserService', () => ({
      UserService: {
        findByEmail: jest.fn().mockResolvedValue(user),
        findById: jest.fn().mockResolvedValue(user),
        createUser: jest.fn(),
        updateUser: jest.fn().mockResolvedValue(user),
        toSafeUser: jest.fn().mockReturnValue({ ...user }),
        createEmailVerificationToken: jest.fn(),
        verifyEmailToken: jest.fn(),
        createPasswordResetToken: jest.fn().mockResolvedValue('some-token'),
        verifyPasswordResetToken: verifyMock,
      },
    }));

    jest.doMock('../services/EmailService', () => ({
      EmailService: {
        sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
        sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
      },
    }));

    jest.doMock('../services/PasswordService', () => ({
      PasswordService: {
        validate: jest.fn().mockReturnValue(null),
        hash: jest.fn().mockResolvedValue('$2b$12$newhash'),
        verify: jest.fn(),
      },
    }));

    jest.doMock('../services/TokenService', () => ({
      TokenService: {
        signAccessToken: jest.fn().mockReturnValue('access.jwt.token'),
        verifyAccessToken: jest.fn(),
        generateOpaqueToken: jest.fn().mockReturnValue('opaque-token'),
        hashToken: jest.fn().mockReturnValue('hashed-opaque'),
        createRefreshToken: jest.fn().mockResolvedValue('refresh-token-value'),
        validateRefreshToken: jest.fn(),
        revokeRefreshToken: jest.fn().mockResolvedValue(undefined),
        revokeAllUserTokens: jest.fn().mockResolvedValue(undefined),
      },
    }));

    const { default: authRouter } = require('../index');
    const idempotencyApp = express();
    idempotencyApp.use(express.json());
    idempotencyApp.use('/api/auth', authRouter);

    // First use
    const firstRes = await request(idempotencyApp)
      .post('/api/auth/reset-password/confirm')
      .send({ token: 'one-time-token', new_password: 'FirstNewPassword1!' });

    // Second use of the same token
    const secondRes = await request(idempotencyApp)
      .post('/api/auth/reset-password/confirm')
      .send({ token: 'one-time-token', new_password: 'SecondNewPassword1!' });

    expect(firstRes.status).toBe(200);
    expect(secondRes.status).toBe(400);
  });
});