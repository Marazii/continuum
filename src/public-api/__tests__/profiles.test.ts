import request from 'supertest';
import express, { Application } from 'express';
import { Router } from 'express';

// ─── Mocks ────────────────────────────────────────────────────────────────────

// Mock authenticateApiKey middleware
jest.mock('../middleware/authenticateApiKey', () => ({
  authenticateApiKey: jest.fn((req: any, _res: any, next: any) => {
    req.apiKey = {
      id: 'key-id-1',
      user_id: 'user-id-1',
      key_hash: 'abc123hash',
      key_prefix: 'lmef_abc',
      name: 'Test Key',
      tier: 'pro',
      scopes: ['profiles:read', 'profiles:write'],
      is_active: true,
      last_used_at: null,
      expires_at: null,
      created_at: new Date('2024-01-01'),
      updated_at: new Date('2024-01-01'),
    };
    next();
  }),
}));

// Mock rate limiter
jest.mock('../middleware/rateLimiter', () => ({
  createRateLimiter: jest.fn(() => (_req: any, _res: any, next: any) => next()),
  rateLimitStore: new Map(),
}));

// Mock publicProfileService
jest.mock('../publicProfileService', () => ({
  createPublicProfile: jest.fn(),
  getPublicProfile: jest.fn(),
}));

// ─── Imports (after mocks) ────────────────────────────────────────────────────

import { authenticateApiKey } from '../middleware/authenticateApiKey';
import { createRateLimiter } from '../middleware/rateLimiter';
import { createPublicProfile, getPublicProfile } from '../publicProfileService';
import profilesRouter from '../routes/profiles';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function buildApp(): Application {
  const app = express();
  app.use(express.json());
  app.use('/api/public/v1/profiles', profilesRouter);
  return app;
}

const mockCreatePublicProfile = createPublicProfile as jest.MockedFunction<typeof createPublicProfile>;
const mockGetPublicProfile = getPublicProfile as jest.MockedFunction<typeof getPublicProfile>;

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Public Profiles Router', () => {
  let app: Application;

  beforeEach(() => {
    app = buildApp();
    jest.clearAllMocks();
  });

  // ── POST /api/public/v1/profiles ──────────────────────────────────────────

  describe('POST /api/public/v1/profiles', () => {
    const validProfile = {
      factual_profile: { name: 'Alice', age: 30 },
      reasoning_style: { style: 'analytical' },
      communication_profile: { tone: 'formal' },
      knowledge_graph: { domains: ['tech', 'science'] },
      emotional_fingerprint: { empathy: 0.8 },
      privacy_metadata: { consent: true },
    };

    it('should create a profile and return 201 with data', async () => {
      const createdProfile = {
        id: 'profile-id-1',
        user_id: 'user-id-1',
        ...validProfile,
        created_at: new Date('2024-01-01').toISOString(),
        updated_at: new Date('2024-01-01').toISOString(),
      };

      mockCreatePublicProfile.mockResolvedValueOnce(createdProfile);

      const res = await request(app)
        .post('/api/public/v1/profiles')
        .set('Authorization', 'Bearer lmef_testkey123')
        .send(validProfile);

      expect(res.status).toBe(201);
      expect(res.body).toEqual({ data: createdProfile });
      expect(mockCreatePublicProfile).toHaveBeenCalledTimes(1);
      expect(mockCreatePublicProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          apiKey: expect.objectContaining({ id: 'key-id-1' }),
          userId: 'user-id-1',
        }),
        expect.objectContaining(validProfile),
      );
    });

    it('should create a profile with only some optional fields', async () => {
      const partialInput = {
        factual_profile: { name: 'Bob' },
      };

      const createdProfile = {
        id: 'profile-id-2',
        user_id: 'user-id-1',
        factual_profile: { name: 'Bob' },
        created_at: new Date('2024-01-01').toISOString(),
        updated_at: new Date('2024-01-01').toISOString(),
      };

      mockCreatePublicProfile.mockResolvedValueOnce(createdProfile);

      const res = await request(app)
        .post('/api/public/v1/profiles')
        .set('Authorization', 'Bearer lmef_testkey123')
        .send(partialInput);

      expect(res.status).toBe(201);
      expect(res.body).toEqual({ data: createdProfile });
    });

    it('should create a profile with an empty body (all fields optional)', async () => {
      const createdProfile = {
        id: 'profile-id-3',
        user_id: 'user-id-1',
        created_at: new Date('2024-01-01').toISOString(),
        updated_at: new Date('2024-01-01').toISOString(),
      };

      mockCreatePublicProfile.mockResolvedValueOnce(createdProfile);

      const res = await request(app)
        .post('/api/public/v1/profiles')
        .set('Authorization', 'Bearer lmef_testkey123')
        .send({});

      expect(res.status).toBe(201);
      expect(res.body).toEqual({ data: createdProfile });
    });

    it('should return 422 when factual_profile is not an object', async () => {
      const res = await request(app)
        .post('/api/public/v1/profiles')
        .set('Authorization', 'Bearer lmef_testkey123')
        .send({ factual_profile: 'not-an-object' });

      expect(res.status).toBe(422);
      expect(res.body).toHaveProperty('error');
      expect(res.body).toHaveProperty('details');
      expect(Array.isArray(res.body.details)).toBe(true);
      expect(mockCreatePublicProfile).not.toHaveBeenCalled();
    });

    it('should return 422 when reasoning_style is an array instead of object', async () => {
      const res = await request(app)
        .post('/api/public/v1/profiles')
        .set('Authorization', 'Bearer lmef_testkey123')
        .send({ reasoning_style: ['invalid'] });

      expect(res.status).toBe(422);
      expect(res.body).toHaveProperty('error');
      expect(res.body).toHaveProperty('details');
      expect(mockCreatePublicProfile).not.toHaveBeenCalled();
    });

    it('should return 422 when knowledge_graph is a number', async () => {
      const res = await request(app)
        .post('/api/public/v1/profiles')
        .set('Authorization', 'Bearer lmef_testkey123')
        .send({ knowledge_graph: 42 });

      expect(res.status).toBe(422);
      expect(res.body).toHaveProperty('error');
      expect(res.body).toHaveProperty('details');
      expect(mockCreatePublicProfile).not.toHaveBeenCalled();
    });

    it('should return 422 when privacy_metadata is a boolean', async () => {
      const res = await request(app)
        .post('/api/public/v1/profiles')
        .set('Authorization', 'Bearer lmef_testkey123')
        .send({ privacy_metadata: true });

      expect(res.status).toBe(422);
      expect(res.body).toHaveProperty('error');
      expect(res.body).toHaveProperty('details');
    });

    it('should propagate service errors as 500', async () => {
      mockCreatePublicProfile.mockRejectedValueOnce(new Error('Database connection failed'));

      const res = await request(app)
        .post('/api/public/v1/profiles')
        .set('Authorization', 'Bearer lmef_testkey123')
        .send({ factual_profile: { name: 'Test' } });

      expect(res.status).toBe(500);
    });

    it('should call authenticateApiKey middleware', async () => {
      mockCreatePublicProfile.mockResolvedValueOnce({ id: 'profile-id-99', user_id: 'user-id-1' });

      await request(app)
        .post('/api/public/v1/profiles')
        .set('Authorization', 'Bearer lmef_testkey123')
        .send({});

      expect(authenticateApiKey).toHaveBeenCalled();
    });

    it('should call rate limiter middleware', async () => {
      mockCreatePublicProfile.mockResolvedValueOnce({ id: 'profile-id-99', user_id: 'user-id-1' });

      await request(app)
        .post('/api/public/v1/profiles')
        .set('Authorization', 'Bearer lmef_testkey123')
        .send({});

      expect(createRateLimiter).toHaveBeenCalled();
    });
  });

  // ── GET /api/public/v1/profiles/:id ──────────────────────────────────────

  describe('GET /api/public/v1/profiles/:id', () => {
    const profileId = 'profile-id-abc';

    it('should return 200 with profile data when found', async () => {
      const foundProfile = {
        id: profileId,
        user_id: 'user-id-1',
        factual_profile: { name: 'Alice' },
        created_at: new Date('2024-01-01').toISOString(),
        updated_at: new Date('2024-01-01').toISOString(),
      };

      mockGetPublicProfile.mockResolvedValueOnce(foundProfile);

      const res = await request(app)
        .get(`/api/public/v1/profiles/${profileId}`)
        .set('Authorization', 'Bearer lmef_testkey123');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ data: foundProfile });
      expect(mockGetPublicProfile).toHaveBeenCalledTimes(1);
      expect(mockGetPublicProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          apiKey: expect.objectContaining({ id: 'key-id-1' }),
          userId: 'user-id-1',
        }),
        profileId,
      );
    });

    it('should return 404 when profile is not found', async () => {
      const notFoundError = new Error('Profile not found');
      (notFoundError as any).statusCode = 404;
      mockGetPublicProfile.mockRejectedValueOnce(notFoundError);

      const res = await request(app)
        .get(`/api/public/v1/profiles/nonexistent-id`)
        .set('Authorization', 'Bearer lmef_testkey123');

      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: 'Profile not found' });
    });

    it('should return 404 when profile belongs to another user', async () => {
      const notFoundError = new Error('Profile not found');
      (notFoundError as any).statusCode = 404;
      mockGetPublicProfile.mockRejectedValueOnce(notFoundError);

      const res = await request(app)
        .get(`/api/public/v1/profiles/other-users-profile`)
        .set('Authorization', 'Bearer lmef_testkey123');

      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: 'Profile not found' });
    });

    it('should return 200 with a complete profile containing all LMEF fields', async () => {
      const fullProfile = {
        id: profileId,
        user_id: 'user-id-1',
        factual_profile: { name: 'Alice', age: 30, location: 'NYC' },
        reasoning_style: { style: 'analytical', depth: 'deep' },
        communication_profile: { tone: 'formal', preferred_channel: 'email' },
        knowledge_graph: { domains: ['tech', 'science'], expertise: 'intermediate' },
        emotional_fingerprint: { empathy: 0.8, openness: 0.9 },
        privacy_metadata: { consent: true, anonymized: false },
        created_at: new Date('2024-01-01').toISOString(),
        updated_at: new Date('2024-06-01').toISOString(),
      };

      mockGetPublicProfile.mockResolvedValueOnce(fullProfile);

      const res = await request(app)
        .get(`/api/public/v1/profiles/${profileId}`)
        .set('Authorization', 'Bearer lmef_testkey123');

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        id: profileId,
        factual_profile: { name: 'Alice' },
        reasoning_style: { style: 'analytical' },
      });
    });

    it('should propagate service errors as 500', async () => {
      mockGetPublicProfile.mockRejectedValueOnce(new Error('Unexpected DB error'));

      const res = await request(app)
        .get(`/api/public/v1/profiles/${profileId}`)
        .set('Authorization', 'Bearer lmef_testkey123');

      expect(res.status).toBe(500);
    });

    it('should pass the profile id from the URL to the service', async () => {
      const targetId = 'specific-profile-uuid-123';
      const profile = { id: targetId, user_id: 'user-id-1' };

      mockGetPublicProfile.mockResolvedValueOnce(profile);

      await request(app)
        .get(`/api/public/v1/profiles/${targetId}`)
        .set('Authorization', 'Bearer lmef_testkey123');

      expect(mockGetPublicProfile).toHaveBeenCalledWith(
        expect.anything(),
        targetId,
      );
    });

    it('should call authenticateApiKey middleware on GET', async () => {
      mockGetPublicProfile.mockResolvedValueOnce({ id: profileId, user_id: 'user-id-1' });

      await request(app)
        .get(`/api/public/v1/profiles/${profileId}`)
        .set('Authorization', 'Bearer lmef_testkey123');

      expect(authenticateApiKey).toHaveBeenCalled();
    });
  });

  // ── Middleware integration ────────────────────────────────────────────────

  describe('Middleware integration', () => {
    it('should apply authentication before reaching route handler', async () => {
      const callOrder: string[] = [];

      const mockAuthMiddleware = authenticateApiKey as jest.MockedFunction<typeof authenticateApiKey>;
      mockAuthMiddleware.mockImplementationOnce((req: any, _res: any, next: any) => {
        callOrder.push('auth');
        req.apiKey = {
          id: 'key-id-1',
          user_id: 'user-id-1',
          key_hash: 'abc123hash',
          key_prefix: 'lmef_abc',
          name: 'Test Key',
          tier: 'pro',
          scopes: ['profiles:read', 'profiles:write'],
          is_active: true,
          last_used_at: null,
          expires_at: null,
          created_at: new Date('2024-01-01'),
          updated_at: new Date('2024-01-01'),
        };
        next();
      });

      mockCreatePublicProfile.mockImplementationOnce(async () => {
        callOrder.push('handler');
        return { id: 'new-profile', user_id: 'user-id-1' };
      });

      await request(app)
        .post('/api/public/v1/profiles')
        .set('Authorization', 'Bearer lmef_testkey123')
        .send({});

      expect(callOrder[0]).toBe('auth');
      expect(callOrder[callOrder.length - 1]).toBe('handler');
    });

    it('should build PublicApiContext from req.apiKey correctly', async () => {
      let capturedCtx: any = null;

      mockGetPublicProfile.mockImplementationOnce(async (ctx, _id) => {
        capturedCtx = ctx;
        return { id: 'p1', user_id: 'user-id-1' };
      });

      await request(app)
        .get('/api/public/v1/profiles/p1')
        .set('Authorization', 'Bearer lmef_testkey123');

      expect(capturedCtx).not.toBeNull();
      expect(capturedCtx.userId).toBe('user-id-1');
      expect(capturedCtx.apiKey.id).toBe('key-id-1');
      expect(capturedCtx.apiKey.tier).toBe('pro');
    });
  });

  // ── Edge cases ────────────────────────────────────────────────────────────

  describe('Edge cases', () => {
    it('should handle profile IDs with special characters in URL', async () => {
      const specialId = 'profile-with-dashes-123';
      mockGetPublicProfile.mockResolvedValueOnce({ id: specialId, user_id: 'user-id-1' });

      const res = await request(app)
        .get(`/api/public/v1/profiles/${specialId}`)
        .set('Authorization', 'Bearer lmef_testkey123');

      expect(res.status).toBe(200);
      expect(mockGetPublicProfile).toHaveBeenCalledWith(expect.anything(), specialId);
    });

    it('should handle large factual_profile objects', async () => {
      const largeProfile: Record<string, unknown> = {};
      for (let i = 0; i < 100; i++) {
        largeProfile[`field_${i}`] = `value_${i}`;
      }

      const createdProfile = { id: 'large-profile', user_id: 'user-id-1', factual_profile: largeProfile };
      mockCreatePublicProfile.mockResolvedValueOnce(createdProfile);

      const res = await request(app)
        .post('/api/public/v1/profiles')
        .set('Authorization', 'Bearer lmef_testkey123')
        .send({ factual_profile: largeProfile });

      expect(res.status).toBe(201);
      expect(res.body.data.factual_profile).toEqual(largeProfile);
    });

    it('should return 422 with details array for multiple invalid fields', async () => {
      const res = await request(app)
        .post('/api/public/v1/profiles')
        .set('Authorization', 'Bearer lmef_testkey123')
        .send({
          factual_profile: 'invalid',
          reasoning_style: 123,
          knowledge_graph: false,
        });

      expect(res.status).toBe(422);
      expect(res.body).toHaveProperty('error');
      expect(res.body).toHaveProperty('details');
      expect(Array.isArray(res.body.details)).toBe(true);
      expect(res.body.details.length).toBeGreaterThanOrEqual(1);
    });

    it('should respond with JSON content-type for success responses', async () => {
      mockCreatePublicProfile.mockResolvedValueOnce({ id: 'p1', user_id: 'user-id-1' });

      const res = await request(app)
        .post('/api/public/v1/profiles')
        .set('Authorization', 'Bearer lmef_testkey123')
        .send({});

      expect(res.headers['content-type']).toMatch(/application\/json/);
    });

    it('should respond with JSON content-type for error responses', async () => {
      const res = await request(app)
        .post('/api/public/v1/profiles')
        .set('Authorization', 'Bearer lmef_testkey123')
        .send({ factual_profile: 'bad' });

      expect(res.headers['content-type']).toMatch(/application\/json/);
    });

    it('should handle nested objects in emotional_fingerprint', async () => {
      const input = {
        emotional_fingerprint: {
          primary: { valence: 0.7, arousal: 0.5 },
          secondary: { empathy: 0.8, compassion: 0.9 },
        },
      };

      const created = { id: 'nested-profile', user_id: 'user-id-1', ...input };
      mockCreatePublicProfile.mockResolvedValueOnce(created);

      const res = await request(app)
        .post('/api/public/v1/profiles')
        .set('Authorization', 'Bearer lmef_testkey123')
        .send(input);

      expect(res.status).toBe(201);
      expect(res.body.data.emotional_fingerprint).toEqual(input.emotional_fingerprint);
    });

    it('should handle UUID-format profile IDs correctly', async () => {
      const uuidId = '550e8400-e29b-41d4-a716-446655440000';
      const profile = { id: uuidId, user_id: 'user-id-1' };
      mockGetPublicProfile.mockResolvedValueOnce(profile);

      const res = await request(app)
        .get(`/api/public/v1/profiles/${uuidId}`)
        .set('Authorization', 'Bearer lmef_testkey123');

      expect(res.status).toBe(200);
      expect(mockGetPublicProfile).toHaveBeenCalledWith(expect.anything(), uuidId);
    });
  });
});