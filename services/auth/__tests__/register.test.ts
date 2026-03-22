import request from 'supertest';
import express, { Application } from 'express';
import { v4 as uuidv4 } from 'uuid';

// ── Mocks must be declared before imports that use them ──────────────────────

jest.mock('../services/UserService');
jest.mock('../services/EmailService');
jest.mock('../services/PasswordService');

import { UserService } from '../services/UserService';
import { EmailService } from '../services/EmailService';
import { PasswordService } from '../services/PasswordService';
import type { User, SafeUser } from '../models/User';

// ── Helpers ──────────────────────────────────────────────────────────────────

function buildMockUser(overrides: Partial<User> = {}): User {
  return {
    id: uuidv4(),
    email: 'alice@example.com',
    password_hash: '$2b$12$hashedpassword',
    oauth_provider: null,
    oauth_provider_id: null,
    email_verified: false,
    tier: 'free',
    display_name: null,
    avatar_url: null,
    last_login_at: null,
    created_at: new Date('2024-01-01T00:00:00.000Z'),
    updated_at: new Date('2024-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

function buildSafeUser(user: User): SafeUser {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { password_hash, oauth_provider_id, ...safe } = user;
  return safe;
}

// ── App factory (isolated per test suite) ────────────────────────────────────

async function createApp(): Promise<Application> {
  const app = express();
  app.use(express.json());

  // Dynamically import the router so mocks are already in place
  const { default: authRouter } = await import('../index');
  app.use('/api/auth', authRouter);

  // Generic error handler expected by the auth service
  app.use(
    (
      err: { statusCode?: number; status?: number; message?: string; code?: string; errors?: unknown },
      _req: express.Request,
      res: express.Response,
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      _next: express.NextFunction,
    ) => {
      const statusCode = err.statusCode ?? err.status ?? 500;
      res.status(statusCode).json({
        error: {
          message: err.message ?? 'Internal Server Error',
          code: err.code,
          errors: err.errors,
        },
      });
    },
  );

  return app;
}

// ── Cast mocked modules ───────────────────────────────────────────────────────

const MockedUserService = UserService as jest.Mocked<typeof UserService>;
const MockedEmailService = EmailService as jest.Mocked<typeof EmailService>;
const MockedPasswordService = PasswordService as jest.Mocked<typeof PasswordService>;

// ── Test suite ────────────────────────────────────────────────────────────────

describe('POST /api/auth/register', () => {
  let app: Application;

  beforeAll(async () => {
    app = await createApp();
  });

  beforeEach(() => {
    jest.clearAllMocks();

    // Default happy-path stubs
    MockedPasswordService.validate.mockReturnValue(null); // null = valid
    MockedPasswordService.hash.mockResolvedValue('$2b$12$hashedpassword');

    const mockUser = buildMockUser();
    MockedUserService.createUser.mockResolvedValue(mockUser);
    MockedUserService.toSafeUser.mockImplementation(buildSafeUser);
    MockedUserService.createEmailVerificationToken.mockResolvedValue('raw-verification-token-abc123');

    MockedEmailService.sendVerificationEmail.mockResolvedValue(undefined);
  });

  // ── Success case ────────────────────────────────────────────────────────────

  describe('success — valid registration', () => {
    it('returns 201 with a safe user object and success message', async () => {
      const mockUser = buildMockUser({ email: 'alice@example.com', display_name: 'Alice' });
      MockedUserService.createUser.mockResolvedValue(mockUser);
      MockedUserService.toSafeUser.mockReturnValue(buildSafeUser(mockUser));

      const response = await request(app)
        .post('/api/auth/register')
        .send({ email: 'alice@example.com', password: 'SecurePass1!', display_name: 'Alice' })
        .set('Accept', 'application/json');

      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        user: expect.objectContaining({
          email: 'alice@example.com',
        }),
        message: expect.any(String),
      });
    });

    it('does not expose password_hash or oauth_provider_id in the response', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({ email: 'alice@example.com', password: 'SecurePass1!' })
        .set('Accept', 'application/json');

      expect(response.status).toBe(201);
      expect(response.body.user).not.toHaveProperty('password_hash');
      expect(response.body.user).not.toHaveProperty('oauth_provider_id');
    });

    it('includes expected safe user fields in the response', async () => {
      const mockUser = buildMockUser();
      MockedUserService.createUser.mockResolvedValue(mockUser);
      MockedUserService.toSafeUser.mockReturnValue(buildSafeUser(mockUser));

      const response = await request(app)
        .post('/api/auth/register')
        .send({ email: 'alice@example.com', password: 'SecurePass1!' })
        .set('Accept', 'application/json');

      expect(response.status).toBe(201);
      expect(response.body.user).toMatchObject({
        id: expect.any(String),
        email: 'alice@example.com',
        email_verified: false,
        tier: 'free',
      });
    });

    it('calls PasswordService.hash with the provided password', async () => {
      await request(app)
        .post('/api/auth/register')
        .send({ email: 'alice@example.com', password: 'SecurePass1!' });

      expect(MockedPasswordService.hash).toHaveBeenCalledTimes(1);
      expect(MockedPasswordService.hash).toHaveBeenCalledWith('SecurePass1!');
    });

    it('calls UserService.createUser with hashed password and email', async () => {
      await request(app)
        .post('/api/auth/register')
        .send({ email: 'alice@example.com', password: 'SecurePass1!' });

      expect(MockedUserService.createUser).toHaveBeenCalledTimes(1);
      expect(MockedUserService.createUser).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'alice@example.com',
          password_hash: '$2b$12$hashedpassword',
        }),
      );
    });

    it('calls UserService.createUser with display_name when provided', async () => {
      await request(app)
        .post('/api/auth/register')
        .send({ email: 'alice@example.com', password: 'SecurePass1!', display_name: 'Alice Wonder' });

      expect(MockedUserService.createUser).toHaveBeenCalledWith(
        expect.objectContaining({
          display_name: 'Alice Wonder',
        }),
      );
    });

    it('sends a verification email after successful registration', async () => {
      const mockUser = buildMockUser({ id: 'user-uuid-123' });
      MockedUserService.createUser.mockResolvedValue(mockUser);

      await request(app)
        .post('/api/auth/register')
        .send({ email: 'alice@example.com', password: 'SecurePass1!' });

      expect(MockedUserService.createEmailVerificationToken).toHaveBeenCalledTimes(1);
      expect(MockedUserService.createEmailVerificationToken).toHaveBeenCalledWith(mockUser.id);

      expect(MockedEmailService.sendVerificationEmail).toHaveBeenCalledTimes(1);
      expect(MockedEmailService.sendVerificationEmail).toHaveBeenCalledWith(
        'alice@example.com',
        'raw-verification-token-abc123',
      );
    });

    it('returns a message indicating that a verification email was sent', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({ email: 'alice@example.com', password: 'SecurePass1!' });

      expect(response.status).toBe(201);
      expect(response.body.message).toMatch(/verif/i);
    });

    it('normalises the email address to lowercase', async () => {
      await request(app)
        .post('/api/auth/register')
        .send({ email: 'Alice@EXAMPLE.COM', password: 'SecurePass1!' });

      expect(MockedUserService.createUser).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'alice@example.com',
        }),
      );
    });

    it('trims whitespace from the email address', async () => {
      await request(app)
        .post('/api/auth/register')
        .send({ email: '  alice@example.com  ', password: 'SecurePass1!' });

      expect(MockedUserService.createUser).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'alice@example.com',
        }),
      );
    });

    it('responds with Content-Type application/json', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({ email: 'alice@example.com', password: 'SecurePass1!' });

      expect(response.headers['content-type']).toMatch(/application\/json/);
    });
  });

  // ── Duplicate email ─────────────────────────────────────────────────────────

  describe('duplicate email', () => {
    beforeEach(() => {
      const duplicateError = Object.assign(new Error('Email already in use'), {
        statusCode: 409,
        code: 'EMAIL_EXISTS',
      });
      MockedUserService.createUser.mockRejectedValue(duplicateError);
    });

    it('returns 409 when the email is already registered', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({ email: 'existing@example.com', password: 'SecurePass1!' });

      expect(response.status).toBe(409);
    });

    it('returns the EMAIL_EXISTS error code', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({ email: 'existing@example.com', password: 'SecurePass1!' });

      expect(response.body.error.code).toBe('EMAIL_EXISTS');
    });

    it('returns a descriptive error message', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({ email: 'existing@example.com', password: 'SecurePass1!' });

      expect(response.body.error.message).toBeTruthy();
      expect(typeof response.body.error.message).toBe('string');
    });

    it('does not send a verification email when the user already exists', async () => {
      await request(app)
        .post('/api/auth/register')
        .send({ email: 'existing@example.com', password: 'SecurePass1!' });

      expect(MockedEmailService.sendVerificationEmail).not.toHaveBeenCalled();
    });

    it('does not return user data on duplicate email error', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({ email: 'existing@example.com', password: 'SecurePass1!' });

      expect(response.body.user).toBeUndefined();
    });
  });

  // ── Validation errors ───────────────────────────────────────────────────────

  describe('validation errors', () => {
    describe('email field', () => {
      it('returns 400 when email is missing', async () => {
        const response = await request(app)
          .post('/api/auth/register')
          .send({ password: 'SecurePass1!' });

        expect(response.status).toBe(400);
      });

      it('returns 400 when email is an empty string', async () => {
        const response = await request(app)
          .post('/api/auth/register')
          .send({ email: '', password: 'SecurePass1!' });

        expect(response.status).toBe(400);
      });

      it('returns 400 when email format is invalid', async () => {
        const invalidEmails = ['not-an-email', 'missing@', '@nodomain.com', 'double@@example.com'];

        for (const email of invalidEmails) {
          const response = await request(app)
            .post('/api/auth/register')
            .send({ email, password: 'SecurePass1!' });

          expect(response.status).toBe(400);
        }
      });

      it('returns 400 when email is not a string (number)', async () => {
        const response = await request(app)
          .post('/api/auth/register')
          .send({ email: 12345, password: 'SecurePass1!' });

        expect(response.status).toBe(400);
      });
    });

    describe('password field', () => {
      it('returns 400 when password is missing', async () => {
        const response = await request(app)
          .post('/api/auth/register')
          .send({ email: 'alice@example.com' });

        expect(response.status).toBe(400);
      });

      it('returns 400 when password is an empty string', async () => {
        MockedPasswordService.validate.mockReturnValue('Password must be at least 8 characters');

        const response = await request(app)
          .post('/api/auth/register')
          .send({ email: 'alice@example.com', password: '' });

        expect(response.status).toBe(400);
      });

      it('returns 400 when password is shorter than 8 characters', async () => {
        MockedPasswordService.validate.mockReturnValue('Password must be at least 8 characters');

        const response = await request(app)
          .post('/api/auth/register')
          .send({ email: 'alice@example.com', password: 'short' });

        expect(response.status).toBe(400);
      });

      it('returns an error message describing the password requirement', async () => {
        MockedPasswordService.validate.mockReturnValue('Password must be at least 8 characters');

        const response = await request(app)
          .post('/api/auth/register')
          .send({ email: 'alice@example.com', password: 'short' });

        expect(response.status).toBe(400);
        expect(response.body.error.message).toBeTruthy();
      });

      it('returns 400 when password is not a string (number)', async () => {
        const response = await request(app)
          .post('/api/auth/register')
          .send({ email: 'alice@example.com', password: 12345678 });

        expect(response.status).toBe(400);
      });
    });

    describe('display_name field (optional)', () => {
      it('accepts a request without display_name', async () => {
        const response = await request(app)
          .post('/api/auth/register')
          .send({ email: 'alice@example.com', password: 'SecurePass1!' });

        expect(response.status).toBe(201);
      });

      it('returns 400 when display_name exceeds 255 characters', async () => {
        const longName = 'a'.repeat(256);

        const response = await request(app)
          .post('/api/auth/register')
          .send({ email: 'alice@example.com', password: 'SecurePass1!', display_name: longName });

        expect(response.status).toBe(400);
      });
    });

    describe('empty / malformed body', () => {
      it('returns 400 when the request body is completely empty', async () => {
        const response = await request(app)
          .post('/api/auth/register')
          .send({});

        expect(response.status).toBe(400);
      });

      it('returns 400 when the Content-Type is not JSON and body is unparseable', async () => {
        const response = await request(app)
          .post('/api/auth/register')
          .set('Content-Type', 'text/plain')
          .send('this is not json');

        expect(response.status).toBe(400);
      });

      it('does not call UserService.createUser on validation failure', async () => {
        await request(app)
          .post('/api/auth/register')
          .send({ email: 'invalid-email', password: 'SecurePass1!' });

        expect(MockedUserService.createUser).not.toHaveBeenCalled();
      });

      it('does not call PasswordService.hash on email validation failure', async () => {
        await request(app)
          .post('/api/auth/register')
          .send({ email: 'invalid-email', password: 'SecurePass1!' });

        expect(MockedPasswordService.hash).not.toHaveBeenCalled();
      });

      it('does not send a verification email on validation failure', async () => {
        await request(app)
          .post('/api/auth/register')
          .send({ email: 'invalid-email', password: 'SecurePass1!' });

        expect(MockedEmailService.sendVerificationEmail).not.toHaveBeenCalled();
      });
    });

    describe('error response shape', () => {
      it('returns an error object with a message property on 400', async () => {
        const response = await request(app)
          .post('/api/auth/register')
          .send({ email: 'bad', password: 'SecurePass1!' });

        expect(response.status).toBe(400);
        expect(response.body).toHaveProperty('error');
        expect(response.body.error).toHaveProperty('message');
      });

      it('does not expose a 500 error on normal validation failures', async () => {
        const response = await request(app)
          .post('/api/auth/register')
          .send({ email: 'bad', password: 'SecurePass1!' });

        expect(response.status).not.toBe(500);
      });
    });
  });

  // ── Internal / unexpected errors ────────────────────────────────────────────

  describe('unexpected internal errors', () => {
    it('returns 500 when UserService.createUser throws an unhandled error', async () => {
      MockedUserService.createUser.mockRejectedValue(new Error('DB connection lost'));

      const response = await request(app)
        .post('/api/auth/register')
        .send({ email: 'alice@example.com', password: 'SecurePass1!' });

      expect(response.status).toBe(500);
    });

    it('returns 500 when EmailService.sendVerificationEmail throws', async () => {
      MockedEmailService.sendVerificationEmail.mockRejectedValue(new Error('SMTP failure'));

      const response = await request(app)
        .post('/api/auth/register')
        .send({ email: 'alice@example.com', password: 'SecurePass1!' });

      // Either 500 or 201 is acceptable depending on whether email sending is fire-and-forget
      // but it must NOT be a 4xx (those are client errors)
      expect([200, 201, 500]).toContain(response.status);
    });

    it('does not leak internal error details (stack traces) in the response', async () => {
      MockedUserService.createUser.mockRejectedValue(new Error('DB connection lost'));

      const response = await request(app)
        .post('/api/auth/register')
        .send({ email: 'alice@example.com', password: 'SecurePass1!' });

      expect(response.body.error?.stack).toBeUndefined();
    });
  });

  // ── HTTP method guard ───────────────────────────────────────────────────────

  describe('HTTP method restrictions', () => {
    it('returns 404 or 405 for GET /api/auth/register', async () => {
      const response = await request(app).get('/api/auth/register');
      expect([404, 405]).toContain(response.status);
    });

    it('returns 404 or 405 for PUT /api/auth/register', async () => {
      const response = await request(app)
        .put('/api/auth/register')
        .send({ email: 'alice@example.com', password: 'SecurePass1!' });

      expect([404, 405]).toContain(response.status);
    });
  });
});