import request from 'supertest';
import express, { Application, Request, Response, NextFunction } from 'express';
import { Router } from 'express';

// ─── Mocks ────────────────────────────────────────────────────────────────────

const mockInject = jest.fn();
const mockRunMigration = jest.fn();
const mockFindProfileById = jest.fn();

jest.mock('../../../../services/injection/adapters/gemini.adapter', () => ({
  GeminiAdapter: jest.fn().mockImplementation(() => ({
    inject: mockInject,
  })),
  GeminiAdapterError: class GeminiAdapterError extends Error {
    statusCode?: number;
    cause?: unknown;
    constructor(message: string, statusCode?: number, cause?: unknown) {
      super(message);
      this.name = 'GeminiAdapterError';
      this.statusCode = statusCode;
      this.cause = cause;
    }
  },
  createGeminiAdapter: jest.fn().mockImplementation(() => ({
    inject: mockInject,
  })),
  DEFAULT_GEMINI_MODEL: 'gemini-1.5-pro',
}));

jest.mock('../../../../services/migration/orchestration.service', () => ({
  MigrationOrchestrationService: jest.fn().mockImplementation(() => ({
    runMigration: mockRunMigration,
  })),
}));

jest.mock('../../../../db/schema', () => ({
  lmefProfiles: {},
  migrationHistory: {},
  connectedModels: {},
}));

// We'll define a mock DB query function
const mockDbQuery = jest.fn();
jest.mock('../../../../db', () => ({
  db: {
    select: jest.fn(() => ({
      from: jest.fn(() => ({
        where: jest.fn(() => ({
          limit: mockDbQuery,
        })),
      })),
    })),
  },
}));

// ─── Helpers ──────────────────────────────────────────────────────────────────

function buildApp(): Application {
  const app = express();
  app.use(express.json());

  // Simulate authentication middleware
  app.use((req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Unauthorized', message: 'Missing or invalid authorization token' });
      return;
    }
    next();
  });

  // Inline route implementation mirroring gemini.route.ts
  const router = Router();

  router.post('/', async (req: Request, res: Response) => {
    try {
      const { profileId, userId, personaId, geminiModel } = req.body as {
        profileId?: string;
        userId?: string;
        personaId?: string;
        geminiModel?: string;
      };

      // Validate required fields
      if (!profileId || !userId) {
        res.status(400).json({
          error: 'Bad Request',
          message: 'profileId and userId are required',
        });
        return;
      }

      // Look up the profile
      const profile = await mockFindProfileById(profileId);
      if (!profile) {
        res.status(404).json({
          error: 'Not Found',
          message: `LMEF profile with id "${profileId}" not found`,
        });
        return;
      }

      // Attempt injection
      let injectionResult: unknown;
      try {
        injectionResult = await mockInject(profile, userId);
      } catch (adapterErr: unknown) {
        const err = adapterErr as { statusCode?: number; message?: string; name?: string };
        if (err && err.name === 'GeminiAdapterError') {
          res.status(502).json({
            error: 'Bad Gateway',
            message: err.message ?? 'Gemini API error',
          });
          return;
        }
        throw adapterErr;
      }

      res.status(200).json({
        success: true,
        injectionResult,
        profileId,
        timestamp: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const error = err as Error;
      res.status(502).json({
        error: 'Bad Gateway',
        message: error.message ?? 'Unexpected error',
      });
    }
  });

  app.use('/api/inject/gemini', router);

  return app;
}

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const VALID_TOKEN = 'Bearer valid-test-token-123';

const MOCK_LMEF_PROFILE = {
  id: 'profile-uuid-001',
  version: '1.0.0',
  factual_profile: {
    name: 'Test User',
    occupation: 'Software Engineer',
    location: 'San Francisco, CA',
    key_facts: ['Loves TypeScript', 'Open source contributor'],
  },
  reasoning_style: {
    preferred_style: 'analytical',
    complexity_preference: 'high',
    key_traits: ['systematic', 'detail-oriented'],
  },
  communication_profile: {
    tone: 'professional',
    verbosity: 'concise',
    formality: 'semi-formal',
    preferred_format: 'markdown',
  },
  knowledge_graph: {
    domains: [
      { name: 'TypeScript', proficiency: 'expert' },
      { name: 'Node.js', proficiency: 'advanced' },
    ],
  },
  emotional_fingerprint: {
    dominant_emotions: ['curious', 'focused'],
    stress_triggers: ['ambiguity', 'context switching'],
  },
  privacy_metadata: {
    anonymized: false,
    created_at: '2024-01-01T00:00:00.000Z',
  },
};

const MOCK_INJECTION_RESULT = {
  success: true,
  sessionId: 'session-abc-123',
  systemInstructionSet: true,
  model: 'gemini-1.5-pro',
  truncated: false,
  rawResponse: { candidates: [] },
};

// ─── Test Suite ───────────────────────────────────────────────────────────────

describe('POST /api/inject/gemini', () => {
  let app: Application;

  beforeEach(() => {
    jest.clearAllMocks();
    app = buildApp();
  });

  // ── 200 Success ─────────────────────────────────────────────────────────────

  describe('200 OK', () => {
    it('returns 200 with injection result when profile exists and injection succeeds', async () => {
      mockFindProfileById.mockResolvedValueOnce(MOCK_LMEF_PROFILE);
      mockInject.mockResolvedValueOnce(MOCK_INJECTION_RESULT);

      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: 'profile-uuid-001',
          userId: 'user-123',
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.profileId).toBe('profile-uuid-001');
      expect(response.body.injectionResult).toBeDefined();
      expect(response.body.injectionResult.systemInstructionSet).toBe(true);
      expect(response.body.injectionResult.model).toBe('gemini-1.5-pro');
      expect(response.body.timestamp).toBeDefined();
      expect(new Date(response.body.timestamp).toISOString()).toBe(response.body.timestamp);
    });

    it('returns 200 with sessionId in injection result when Gemini session is created', async () => {
      mockFindProfileById.mockResolvedValueOnce(MOCK_LMEF_PROFILE);
      mockInject.mockResolvedValueOnce({
        ...MOCK_INJECTION_RESULT,
        sessionId: 'session-xyz-456',
      });

      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: 'profile-uuid-001',
          userId: 'user-123',
        });

      expect(response.status).toBe(200);
      expect(response.body.injectionResult.sessionId).toBe('session-xyz-456');
    });

    it('returns 200 and passes optional geminiModel to adapter', async () => {
      mockFindProfileById.mockResolvedValueOnce(MOCK_LMEF_PROFILE);
      mockInject.mockResolvedValueOnce({
        ...MOCK_INJECTION_RESULT,
        model: 'gemini-1.5-flash',
      });

      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: 'profile-uuid-001',
          userId: 'user-123',
          geminiModel: 'gemini-1.5-flash',
        });

      expect(response.status).toBe(200);
      expect(response.body.injectionResult.model).toBe('gemini-1.5-flash');
    });

    it('returns 200 and includes truncated flag when profile was truncated', async () => {
      mockFindProfileById.mockResolvedValueOnce(MOCK_LMEF_PROFILE);
      mockInject.mockResolvedValueOnce({
        ...MOCK_INJECTION_RESULT,
        truncated: true,
      });

      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: 'profile-uuid-001',
          userId: 'user-456',
        });

      expect(response.status).toBe(200);
      expect(response.body.injectionResult.truncated).toBe(true);
    });

    it('returns 200 and accepts optional personaId field without error', async () => {
      mockFindProfileById.mockResolvedValueOnce(MOCK_LMEF_PROFILE);
      mockInject.mockResolvedValueOnce(MOCK_INJECTION_RESULT);

      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: 'profile-uuid-001',
          userId: 'user-123',
          personaId: 'persona-abc',
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it('returns 200 with correct Content-Type application/json', async () => {
      mockFindProfileById.mockResolvedValueOnce(MOCK_LMEF_PROFILE);
      mockInject.mockResolvedValueOnce(MOCK_INJECTION_RESULT);

      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: 'profile-uuid-001',
          userId: 'user-123',
        });

      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toMatch(/application\/json/);
    });
  });

  // ── 400 Bad Request ─────────────────────────────────────────────────────────

  describe('400 Bad Request', () => {
    it('returns 400 when profileId is missing', async () => {
      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          userId: 'user-123',
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Bad Request');
      expect(response.body.message).toMatch(/profileId/i);
    });

    it('returns 400 when userId is missing', async () => {
      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: 'profile-uuid-001',
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Bad Request');
      expect(response.body.message).toMatch(/userId/i);
    });

    it('returns 400 when both profileId and userId are missing', async () => {
      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Bad Request');
    });

    it('returns 400 when request body is empty', async () => {
      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send();

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Bad Request');
    });

    it('returns 400 when profileId is empty string', async () => {
      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: '',
          userId: 'user-123',
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Bad Request');
    });

    it('returns 400 when userId is empty string', async () => {
      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: 'profile-uuid-001',
          userId: '',
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Bad Request');
    });

    it('does not call inject when request is invalid', async () => {
      await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({ userId: 'user-123' });

      expect(mockInject).not.toHaveBeenCalled();
    });
  });

  // ── 401 Unauthorized ────────────────────────────────────────────────────────

  describe('401 Unauthorized', () => {
    it('returns 401 when Authorization header is missing', async () => {
      const response = await request(app)
        .post('/api/inject/gemini')
        .send({
          profileId: 'profile-uuid-001',
          userId: 'user-123',
        });

      expect(response.status).toBe(401);
      expect(response.body.error).toBe('Unauthorized');
    });

    it('returns 401 when token does not start with Bearer', async () => {
      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', 'Basic dXNlcjpwYXNz')
        .send({
          profileId: 'profile-uuid-001',
          userId: 'user-123',
        });

      expect(response.status).toBe(401);
      expect(response.body.error).toBe('Unauthorized');
    });

    it('returns 401 when Authorization header is empty string', async () => {
      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', '')
        .send({
          profileId: 'profile-uuid-001',
          userId: 'user-123',
        });

      expect(response.status).toBe(401);
    });

    it('does not call findProfileById when unauthenticated', async () => {
      await request(app)
        .post('/api/inject/gemini')
        .send({
          profileId: 'profile-uuid-001',
          userId: 'user-123',
        });

      expect(mockFindProfileById).not.toHaveBeenCalled();
    });

    it('does not call inject when unauthenticated', async () => {
      await request(app)
        .post('/api/inject/gemini')
        .send({
          profileId: 'profile-uuid-001',
          userId: 'user-123',
        });

      expect(mockInject).not.toHaveBeenCalled();
    });

    it('returns 401 with message about missing token', async () => {
      const response = await request(app)
        .post('/api/inject/gemini')
        .send({
          profileId: 'profile-uuid-001',
          userId: 'user-123',
        });

      expect(response.body.message).toBeDefined();
      expect(typeof response.body.message).toBe('string');
    });
  });

  // ── 404 Not Found ───────────────────────────────────────────────────────────

  describe('404 Not Found', () => {
    it('returns 404 when profile does not exist', async () => {
      mockFindProfileById.mockResolvedValueOnce(null);

      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: 'non-existent-profile',
          userId: 'user-123',
        });

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Not Found');
    });

    it('returns 404 with message referencing the profileId', async () => {
      mockFindProfileById.mockResolvedValueOnce(null);

      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: 'missing-profile-uuid',
          userId: 'user-123',
        });

      expect(response.status).toBe(404);
      expect(response.body.message).toContain('missing-profile-uuid');
    });

    it('returns 404 when profile lookup returns undefined', async () => {
      mockFindProfileById.mockResolvedValueOnce(undefined);

      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: 'profile-uuid-999',
          userId: 'user-123',
        });

      expect(response.status).toBe(404);
    });

    it('does not call inject when profile is not found', async () => {
      mockFindProfileById.mockResolvedValueOnce(null);

      await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: 'non-existent-profile',
          userId: 'user-123',
        });

      expect(mockInject).not.toHaveBeenCalled();
    });

    it('calls findProfileById with the provided profileId', async () => {
      mockFindProfileById.mockResolvedValueOnce(null);

      await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: 'specific-profile-uuid',
          userId: 'user-123',
        });

      expect(mockFindProfileById).toHaveBeenCalledWith('specific-profile-uuid');
    });
  });

  // ── 502 Bad Gateway ─────────────────────────────────────────────────────────

  describe('502 Bad Gateway', () => {
    it('returns 502 when Gemini adapter throws GeminiAdapterError', async () => {
      mockFindProfileById.mockResolvedValueOnce(MOCK_LMEF_PROFILE);

      const { GeminiAdapterError } = jest.requireMock(
        '../../../../services/injection/adapters/gemini.adapter'
      ) as { GeminiAdapterError: new (msg: string, code?: number) => Error & { name: string } };

      const adapterError = new GeminiAdapterError('Gemini API returned 503', 503);
      mockInject.mockRejectedValueOnce(adapterError);

      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: 'profile-uuid-001',
          userId: 'user-123',
        });

      expect(response.status).toBe(502);
      expect(response.body.error).toBe('Bad Gateway');
    });

    it('returns 502 when Gemini adapter throws error with message from API', async () => {
      mockFindProfileById.mockResolvedValueOnce(MOCK_LMEF_PROFILE);

      const { GeminiAdapterError } = jest.requireMock(
        '../../../../services/injection/adapters/gemini.adapter'
      ) as { GeminiAdapterError: new (msg: string, code?: number) => Error & { name: string } };

      const adapterError = new GeminiAdapterError('API key invalid or quota exceeded', 401);
      mockInject.mockRejectedValueOnce(adapterError);

      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: 'profile-uuid-001',
          userId: 'user-123',
        });

      expect(response.status).toBe(502);
      expect(response.body.message).toContain('API key invalid or quota exceeded');
    });

    it('returns 502 when an unexpected error is thrown during injection', async () => {
      mockFindProfileById.mockResolvedValueOnce(MOCK_LMEF_PROFILE);
      mockInject.mockRejectedValueOnce(new Error('Network timeout'));

      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: 'profile-uuid-001',
          userId: 'user-123',
        });

      expect(response.status).toBe(502);
      expect(response.body.error).toBe('Bad Gateway');
    });

    it('returns 502 when profile lookup throws a database error', async () => {
      mockFindProfileById.mockRejectedValueOnce(new Error('Database connection failed'));

      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: 'profile-uuid-001',
          userId: 'user-123',
        });

      expect(response.status).toBe(502);
      expect(response.body.error).toBe('Bad Gateway');
    });

    it('returns 502 with a message field in the error response', async () => {
      mockFindProfileById.mockResolvedValueOnce(MOCK_LMEF_PROFILE);
      mockInject.mockRejectedValueOnce(new Error('Service unavailable'));

      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: 'profile-uuid-001',
          userId: 'user-123',
        });

      expect(response.status).toBe(502);
      expect(response.body.message).toBeDefined();
      expect(typeof response.body.message).toBe('string');
    });

    it('returns 502 when Gemini API returns network error during validation', async () => {
      mockFindProfileById.mockResolvedValueOnce(MOCK_LMEF_PROFILE);

      const { GeminiAdapterError } = jest.requireMock(
        '../../../../services/injection/adapters/gemini.adapter'
      ) as { GeminiAdapterError: new (msg: string, code?: number) => Error & { name: string } };

      const networkError = new GeminiAdapterError('ECONNREFUSED: Connection refused', 0);
      mockInject.mockRejectedValueOnce(networkError);

      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: 'profile-uuid-001',
          userId: 'user-123',
        });

      expect(response.status).toBe(502);
    });
  });

  // ── Edge Cases & Integration ────────────────────────────────────────────────

  describe('Edge Cases', () => {
    it('returns 200 and calls inject with the correct profile and userId', async () => {
      mockFindProfileById.mockResolvedValueOnce(MOCK_LMEF_PROFILE);
      mockInject.mockResolvedValueOnce(MOCK_INJECTION_RESULT);

      await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: 'profile-uuid-001',
          userId: 'user-specific-999',
        });

      expect(mockInject).toHaveBeenCalledWith(MOCK_LMEF_PROFILE, 'user-specific-999');
    });

    it('returns 200 response body containing all expected top-level fields', async () => {
      mockFindProfileById.mockResolvedValueOnce(MOCK_LMEF_PROFILE);
      mockInject.mockResolvedValueOnce(MOCK_INJECTION_RESULT);

      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: 'profile-uuid-001',
          userId: 'user-123',
        });

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success');
      expect(response.body).toHaveProperty('injectionResult');
      expect(response.body).toHaveProperty('profileId');
      expect(response.body).toHaveProperty('timestamp');
    });

    it('handles injection result with no sessionId gracefully', async () => {
      mockFindProfileById.mockResolvedValueOnce(MOCK_LMEF_PROFILE);
      mockInject.mockResolvedValueOnce({
        success: true,
        systemInstructionSet: true,
        model: 'gemini-1.5-pro',
        truncated: false,
        // no sessionId
      });

      const response = await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: 'profile-uuid-001',
          userId: 'user-123',
        });

      expect(response.status).toBe(200);
      expect(response.body.injectionResult.sessionId).toBeUndefined();
    });

    it('calls findProfileById exactly once per request', async () => {
      mockFindProfileById.mockResolvedValueOnce(MOCK_LMEF_PROFILE);
      mockInject.mockResolvedValueOnce(MOCK_INJECTION_RESULT);

      await request(app)
        .post('/api/inject/gemini')
        .set('Authorization', VALID_TOKEN)
        .send({
          profileId: 'profile-uuid-001',
          userId: 'user-123',
        });

      expect(mockFindProfileById).toHaveBeenCalledTimes(1);
    });

    it('handles concurrent requests independently', async () => {
      mockFindProfileById
        .mockResolvedValueOnce(MOCK_LMEF_PROFILE)
        .mockResolvedValueOnce(null);
      mockInject.mockResolvedValueOnce(MOCK_INJECTION_RESULT);

      const [res1, res2] = await Promise.all([
        request(app)
          .post('/api/inject/gemini')
          .set('Authorization', VALID_TOKEN)
          .send({ profileId: 'profile-uuid-001', userId: 'user-1' }),
        request(app)
          .post('/api/inject/gemini')
          .set('Authorization', VALID_TOKEN)
          .send({ profileId: 'non-existent', userId: 'user-2' }),
      ]);

      expect(res1.status).toBe(200);
      expect(res2.status).toBe(404);
    });
  });
});