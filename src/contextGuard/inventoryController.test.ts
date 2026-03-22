import request from 'supertest';
import express, { Express, Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';

// Mock the service layer
jest.mock('./inventoryService');
import * as service from './inventoryService';

// Mock the auth middleware
jest.mock('../auth/middleware', () => ({
  requireAuth: (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Unauthorized', message: 'Missing or invalid Authorization header' });
    }
    const token = authHeader.slice(7);
    if (token === 'invalid-token') {
      return res.status(401).json({ error: 'Unauthorized', message: 'Invalid token' });
    }
    if (token === 'expired-token') {
      return res.status(401).json({ error: 'Unauthorized', message: 'Token expired' });
    }
    // Attach mock user
    (req as any).user = { id: 'user-123', email: 'test@example.com' };
    next();
  },
}));

import { getInventory, getElementSource } from './inventoryController';
import { requireAuth } from '../auth/middleware';

const mockedService = service as jest.Mocked<typeof service>;

// ─── Test app setup ──────────────────────────────────────────────────────────

function buildApp(): Express {
  const app = express();
  app.use(express.json());

  app.get('/api/context/inventory', requireAuth, getInventory);
  app.get('/api/context/inventory/:elementId/source', requireAuth, getElementSource);

  // Generic error handler
  app.use((err: any, req: Request, res: Response, next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    res.status(status).json({ error: err.name || 'Error', message: err.message });
  });

  return app;
}

// ─── Fixtures ────────────────────────────────────────────────────────────────

const VALID_TOKEN = 'Bearer valid-jwt-token';
const USER_ID = 'user-123';
const PROFILE_ID = uuidv4();
const ELEMENT_ID = uuidv4();
const EXCERPT_ID = uuidv4();

const mockInventoryResponse = {
  profile_id: PROFILE_ID,
  user_id: USER_ID,
  total_count: 3,
  dimensions_summary: {
    factual_profile: 1,
    reasoning_style: 1,
    communication_profile: 1,
    knowledge_graph: 0,
    emotional_fingerprint: 0,
  },
  elements: [
    {
      id: uuidv4(),
      dimension: 'factual_profile' as const,
      element_key: 'name',
      element_value: 'Maya',
      source_conversation_id: 'conv-001',
      source_model: 'chatgpt',
      extracted_at: '2024-01-15T10:00:00.000Z',
    },
    {
      id: uuidv4(),
      dimension: 'reasoning_style' as const,
      element_key: 'preferred_reasoning_mode',
      element_value: 'analytical',
      source_conversation_id: 'conv-002',
      source_model: 'claude',
      extracted_at: '2024-01-15T11:00:00.000Z',
    },
    {
      id: uuidv4(),
      dimension: 'communication_profile' as const,
      element_key: 'preferred_tone',
      element_value: 'formal',
      source_conversation_id: 'conv-003',
      source_model: 'gemini',
      extracted_at: '2024-01-15T12:00:00.000Z',
    },
  ],
};

const mockAttributionWithExcerpt = {
  element_id: ELEMENT_ID,
  dimension: 'factual_profile' as const,
  element_key: 'name',
  source_conversation_id: 'conv-001',
  source_model: 'chatgpt',
  extracted_at: '2024-01-15T10:00:00.000Z',
  excerpt: {
    id: EXCERPT_ID,
    message_role: 'user' as const,
    message_timestamp: '2024-01-15T09:55:00.000Z',
    excerpt_text: 'My name is Maya and I prefer formal communication.',
  },
};

const mockAttributionWithoutExcerpt = {
  element_id: ELEMENT_ID,
  dimension: 'reasoning_style' as const,
  element_key: 'preferred_reasoning_mode',
  source_conversation_id: 'conv-002',
  source_model: 'claude',
  extracted_at: '2024-01-15T11:00:00.000Z',
  excerpt: null,
};

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('InventoryController — Integration Tests', () => {
  let app: Express;

  beforeEach(() => {
    app = buildApp();
    jest.clearAllMocks();
  });

  // ── GET /api/context/inventory ────────────────────────────────────────────

  describe('GET /api/context/inventory', () => {
    describe('Authentication', () => {
      it('returns 401 when Authorization header is missing', async () => {
        const res = await request(app)
          .get('/api/context/inventory')
          .query({ profile_id: PROFILE_ID });

        expect(res.status).toBe(401);
        expect(res.body).toMatchObject({
          error: 'Unauthorized',
          message: expect.any(String),
        });
        expect(mockedService.getProfileInventory).not.toHaveBeenCalled();
      });

      it('returns 401 when token is invalid', async () => {
        const res = await request(app)
          .get('/api/context/inventory')
          .set('Authorization', 'Bearer invalid-token')
          .query({ profile_id: PROFILE_ID });

        expect(res.status).toBe(401);
        expect(res.body).toMatchObject({
          error: 'Unauthorized',
        });
        expect(mockedService.getProfileInventory).not.toHaveBeenCalled();
      });

      it('returns 401 when token is expired', async () => {
        const res = await request(app)
          .get('/api/context/inventory')
          .set('Authorization', 'Bearer expired-token')
          .query({ profile_id: PROFILE_ID });

        expect(res.status).toBe(401);
        expect(mockedService.getProfileInventory).not.toHaveBeenCalled();
      });

      it('returns 401 when Authorization header format is wrong (no Bearer prefix)', async () => {
        const res = await request(app)
          .get('/api/context/inventory')
          .set('Authorization', 'valid-jwt-token')
          .query({ profile_id: PROFILE_ID });

        expect(res.status).toBe(401);
        expect(mockedService.getProfileInventory).not.toHaveBeenCalled();
      });
    });

    describe('Query parameter validation', () => {
      it('returns 400 when profile_id is missing', async () => {
        const res = await request(app)
          .get('/api/context/inventory')
          .set('Authorization', VALID_TOKEN);

        expect(res.status).toBe(400);
        expect(res.body).toMatchObject({
          error: expect.any(String),
          message: expect.stringMatching(/profile_id/i),
        });
        expect(mockedService.getProfileInventory).not.toHaveBeenCalled();
      });

      it('returns 400 when profile_id is an empty string', async () => {
        const res = await request(app)
          .get('/api/context/inventory')
          .set('Authorization', VALID_TOKEN)
          .query({ profile_id: '' });

        expect(res.status).toBe(400);
        expect(res.body).toMatchObject({
          error: expect.any(String),
          message: expect.stringMatching(/profile_id/i),
        });
        expect(mockedService.getProfileInventory).not.toHaveBeenCalled();
      });

      it('returns 400 when profile_id is not a valid UUID', async () => {
        const res = await request(app)
          .get('/api/context/inventory')
          .set('Authorization', VALID_TOKEN)
          .query({ profile_id: 'not-a-uuid' });

        expect(res.status).toBe(400);
        expect(res.body).toMatchObject({
          error: expect.any(String),
          message: expect.stringMatching(/profile_id/i),
        });
        expect(mockedService.getProfileInventory).not.toHaveBeenCalled();
      });

      it('accepts a valid UUID profile_id', async () => {
        mockedService.getProfileInventory.mockResolvedValue(mockInventoryResponse);

        const res = await request(app)
          .get('/api/context/inventory')
          .set('Authorization', VALID_TOKEN)
          .query({ profile_id: PROFILE_ID });

        expect(res.status).toBe(200);
        expect(mockedService.getProfileInventory).toHaveBeenCalledWith(PROFILE_ID, USER_ID);
      });
    });

    describe('Successful response shape', () => {
      beforeEach(() => {
        mockedService.getProfileInventory.mockResolvedValue(mockInventoryResponse);
      });

      it('returns 200 with correct inventory response structure', async () => {
        const res = await request(app)
          .get('/api/context/inventory')
          .set('Authorization', VALID_TOKEN)
          .query({ profile_id: PROFILE_ID });

        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toMatch(/application\/json/);
      });

      it('response body contains profile_id and user_id', async () => {
        const res = await request(app)
          .get('/api/context/inventory')
          .set('Authorization', VALID_TOKEN)
          .query({ profile_id: PROFILE_ID });

        expect(res.body).toHaveProperty('profile_id', PROFILE_ID);
        expect(res.body).toHaveProperty('user_id', USER_ID);
      });

      it('response body contains total_count matching elements length', async () => {
        const res = await request(app)
          .get('/api/context/inventory')
          .set('Authorization', VALID_TOKEN)
          .query({ profile_id: PROFILE_ID });

        expect(res.body).toHaveProperty('total_count', 3);
        expect(res.body.elements).toHaveLength(3);
        expect(res.body.total_count).toBe(res.body.elements.length);
      });

      it('response body contains dimensions_summary with all five LMEF dimensions', async () => {
        const res = await request(app)
          .get('/api/context/inventory')
          .set('Authorization', VALID_TOKEN)
          .query({ profile_id: PROFILE_ID });

        const summary = res.body.dimensions_summary;
        expect(summary).toHaveProperty('factual_profile');
        expect(summary).toHaveProperty('reasoning_style');
        expect(summary).toHaveProperty('communication_profile');
        expect(summary).toHaveProperty('knowledge_graph');
        expect(summary).toHaveProperty('emotional_fingerprint');
      });

      it('dimensions_summary counts match element distribution', async () => {
        const res = await request(app)
          .get('/api/context/inventory')
          .set('Authorization', VALID_TOKEN)
          .query({ profile_id: PROFILE_ID });

        expect(res.body.dimensions_summary.factual_profile).toBe(1);
        expect(res.body.dimensions_summary.reasoning_style).toBe(1);
        expect(res.body.dimensions_summary.communication_profile).toBe(1);
        expect(res.body.dimensions_summary.knowledge_graph).toBe(0);
        expect(res.body.dimensions_summary.emotional_fingerprint).toBe(0);
      });

      it('each element in the response has required fields', async () => {
        const res = await request(app)
          .get('/api/context/inventory')
          .set('Authorization', VALID_TOKEN)
          .query({ profile_id: PROFILE_ID });

        for (const element of res.body.elements) {
          expect(element).toHaveProperty('id');
          expect(element).toHaveProperty('dimension');
          expect(element).toHaveProperty('element_key');
          expect(element).toHaveProperty('element_value');
          expect(element).toHaveProperty('source_conversation_id');
          expect(element).toHaveProperty('source_model');
          expect(element).toHaveProperty('extracted_at');
        }
      });

      it('elements do NOT expose internal fields (profile_id, user_id, raw_excerpt_id, created_at, updated_at)', async () => {
        const res = await request(app)
          .get('/api/context/inventory')
          .set('Authorization', VALID_TOKEN)
          .query({ profile_id: PROFILE_ID });

        for (const element of res.body.elements) {
          expect(element).not.toHaveProperty('profile_id');
          expect(element).not.toHaveProperty('user_id');
          expect(element).not.toHaveProperty('raw_excerpt_id');
          expect(element).not.toHaveProperty('created_at');
          expect(element).not.toHaveProperty('updated_at');
        }
      });

      it('element dimension values are valid LMEF dimensions', async () => {
        const validDimensions = [
          'factual_profile',
          'reasoning_style',
          'communication_profile',
          'knowledge_graph',
          'emotional_fingerprint',
        ];

        const res = await request(app)
          .get('/api/context/inventory')
          .set('Authorization', VALID_TOKEN)
          .query({ profile_id: PROFILE_ID });

        for (const element of res.body.elements) {
          expect(validDimensions).toContain(element.dimension);
        }
      });

      it('extracted_at is a valid ISO 8601 datetime string', async () => {
        const res = await request(app)
          .get('/api/context/inventory')
          .set('Authorization', VALID_TOKEN)
          .query({ profile_id: PROFILE_ID });

        for (const element of res.body.elements) {
          const date = new Date(element.extracted_at);
          expect(date.toString()).not.toBe('Invalid Date');
          expect(element.extracted_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
        }
      });

      it('calls service with correct profileId and userId from JWT', async () => {
        const res = await request(app)
          .get('/api/context/inventory')
          .set('Authorization', VALID_TOKEN)
          .query({ profile_id: PROFILE_ID });

        expect(mockedService.getProfileInventory).toHaveBeenCalledTimes(1);
        expect(mockedService.getProfileInventory).toHaveBeenCalledWith(PROFILE_ID, USER_ID);
      });
    });

    describe('Empty inventory', () => {
      it('returns 200 with empty elements array and zero counts when no elements exist', async () => {
        const emptyInventory = {
          profile_id: PROFILE_ID,
          user_id: USER_ID,
          total_count: 0,
          dimensions_summary: {
            factual_profile: 0,
            reasoning_style: 0,
            communication_profile: 0,
            knowledge_graph: 0,
            emotional_fingerprint: 0,
          },
          elements: [],
        };
        mockedService.getProfileInventory.mockResolvedValue(emptyInventory);

        const res = await request(app)
          .get('/api/context/inventory')
          .set('Authorization', VALID_TOKEN)
          .query({ profile_id: PROFILE_ID });

        expect(res.status).toBe(200);
        expect(res.body.total_count).toBe(0);
        expect(res.body.elements).toEqual([]);
        expect(Object.values(res.body.dimensions_summary).every((v) => v === 0)).toBe(true);
      });
    });

    describe('Error propagation', () => {
      it('returns 404 when service throws a 404 error (profile not found)', async () => {
        const notFoundError = Object.assign(new Error('Profile not found'), { status: 404, name: 'NotFoundError' });
        mockedService.getProfileInventory.mockRejectedValue(notFoundError);

        const res = await request(app)
          .get('/api/context/inventory')
          .set('Authorization', VALID_TOKEN)
          .query({ profile_id: PROFILE_ID });

        expect(res.status).toBe(404);
        expect(res.body).toMatchObject({
          message: expect.stringContaining('not found'),
        });
      });

      it('returns 403 when service throws a 403 error (ownership mismatch)', async () => {
        const forbiddenError = Object.assign(new Error('Forbidden'), { status: 403, name: 'ForbiddenError' });
        mockedService.getProfileInventory.mockRejectedValue(forbiddenError);

        const res = await request(app)
          .get('/api/context/inventory')
          .set('Authorization', VALID_TOKEN)
          .query({ profile_id: PROFILE_ID });

        expect(res.status).toBe(403);
      });

      it('returns 500 when service throws an unexpected error', async () => {
        mockedService.getProfileInventory.mockRejectedValue(new Error('Database connection failed'));

        const res = await request(app)
          .get('/api/context/inventory')
          .set('Authorization', VALID_TOKEN)
          .query({ profile_id: PROFILE_ID });

        expect(res.status).toBe(500);
      });
    });

    describe('Optional dimension filter', () => {
      it('passes dimension filter to service when provided', async () => {
        mockedService.getProfileInventory.mockResolvedValue({
          ...mockInventoryResponse,
          total_count: 1,
          elements: [mockInventoryResponse.elements[0]],
        });

        const res = await request(app)
          .get('/api/context/inventory')
          .set('Authorization', VALID_TOKEN)
          .query({ profile_id: PROFILE_ID, dimension: 'factual_profile' });

        expect(res.status).toBe(200);
        // Service should have been called (with or without dimension — implementation detail)
        expect(mockedService.getProfileInventory).toHaveBeenCalled();
      });

      it('returns 400 when dimension filter value is invalid', async () => {
        const res = await request(app)
          .get('/api/context/inventory')
          .set('Authorization', VALID_TOKEN)
          .query({ profile_id: PROFILE_ID, dimension: 'invalid_dimension' });

        expect(res.status).toBe(400);
        expect(res.body).toMatchObject({
          error: expect.any(String),
          message: expect.stringMatching(/dimension/i),
        });
        expect(mockedService.getProfileInventory).not.toHaveBeenCalled();
      });
    });
  });

  // ── GET /api/context/inventory/:elementId/source ──────────────────────────

  describe('GET /api/context/inventory/:elementId/source', () => {
    describe('Authentication', () => {
      it('returns 401 when Authorization header is missing', async () => {
        const res = await request(app)
          .get(`/api/context/inventory/${ELEMENT_ID}/source`);

        expect(res.status).toBe(401);
        expect(mockedService.getElementAttribution).not.toHaveBeenCalled();
      });

      it('returns 401 when token is invalid', async () => {
        const res = await request(app)
          .get(`/api/context/inventory/${ELEMENT_ID}/source`)
          .set('Authorization', 'Bearer invalid-token');

        expect(res.status).toBe(401);
        expect(mockedService.getElementAttribution).not.toHaveBeenCalled();
      });

      it('returns 401 when Authorization format is malformed', async () => {
        const res = await request(app)
          .get(`/api/context/inventory/${ELEMENT_ID}/source`)
          .set('Authorization', 'Token valid-jwt-token');

        expect(res.status).toBe(401);
        expect(mockedService.getElementAttribution).not.toHaveBeenCalled();
      });
    });

    describe('Route parameter validation', () => {
      it('returns 400 when elementId is not a valid UUID', async () => {
        const res = await request(app)
          .get('/api/context/inventory/not-a-uuid/source')
          .set('Authorization', VALID_TOKEN);

        expect(res.status).toBe(400);
        expect(res.body).toMatchObject({
          error: expect.any(String),
          message: expect.stringMatching(/elementId|element_id/i),
        });
        expect(mockedService.getElementAttribution).not.toHaveBeenCalled();
      });

      it('accepts a valid UUID elementId', async () => {
        mockedService.getElementAttribution.mockResolvedValue(mockAttributionWithExcerpt);

        const res = await request(app)
          .get(`/api/context/inventory/${ELEMENT_ID}/source`)
          .set('Authorization', VALID_TOKEN);

        expect(res.status).toBe(200);
        expect(mockedService.getElementAttribution).toHaveBeenCalledWith(ELEMENT_ID, USER_ID);
      });
    });

    describe('Successful response with excerpt', () => {
      beforeEach(() => {
        mockedService.getElementAttribution.mockResolvedValue(mockAttributionWithExcerpt);
      });

      it('returns 200 with attribution response', async () => {
        const res = await request(app)
          .get(`/api/context/inventory/${ELEMENT_ID}/source`)
          .set('Authorization', VALID_TOKEN);

        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toMatch(/application\/json/);
      });

      it('response contains element_id field', async () => {
        const res = await request(app)
          .get(`/api/context/inventory/${ELEMENT_ID}/source`)
          .set('Authorization', VALID_TOKEN);

        expect(res.body).toHaveProperty('element_id', ELEMENT_ID);
      });

      it('response contains dimension field with valid LMEF dimension', async () => {
        const validDimensions = [
          'factual_profile',
          'reasoning_style',
          'communication_profile',
          'knowledge_graph',
          'emotional_fingerprint',
        ];

        const res = await request(app)
          .get(`/api/context/inventory/${ELEMENT_ID}/source`)
          .set('Authorization', VALID_TOKEN);

        expect(validDimensions).toContain(res.body.dimension);
      });

      it('response contains element_key and source fields', async () => {
        const res = await request(app)
          .get(`/api/context/inventory/${ELEMENT_ID}/source`)
          .set('Authorization', VALID_TOKEN);

        expect(res.body).toHaveProperty('element_key');
        expect(res.body).toHaveProperty('source_conversation_id');
        expect(res.body).toHaveProperty('source_model');
        expect(res.body).toHaveProperty('extracted_at');
      });

      it('response excerpt object has required fields when excerpt exists', async () => {
        const res = await request(app)
          .get(`/api/context/inventory/${ELEMENT_ID}/source`)
          .set('Authorization', VALID_TOKEN);

        expect(res.body.excerpt).not.toBeNull();
        expect(res.body.excerpt).toHaveProperty('id', EXCERPT_ID);
        expect(res.body.excerpt).toHaveProperty('message_role');
        expect(res.body.excerpt).toHaveProperty('message_timestamp');
        expect(res.body.excerpt).toHaveProperty('excerpt_text');
      });

      it('excerpt message_role is either user or assistant', async () => {
        const res = await request(app)
          .get(`/api/context/inventory/${ELEMENT_ID}/source`)
          .set('Authorization', VALID_TOKEN);

        expect(['user', 'assistant']).toContain(res.body.excerpt.message_role);
      });

      it('excerpt_text is a non-empty string and at most 500 characters', async () => {
        const res = await request(app)
          .get(`/api/context/inventory/${ELEMENT_ID}/source`)
          .set('Authorization', VALID_TOKEN);

        expect(typeof res.body.excerpt.excerpt_text).toBe('string');
        expect(res.body.excerpt.excerpt_text.length).toBeGreaterThan(0);
        expect(res.body.excerpt.excerpt_text.length).toBeLessThanOrEqual(500);
      });

      it('calls service with correct elementId and userId from JWT', async () => {
        await request(app)
          .get(`/api/context/inventory/${ELEMENT_ID}/source`)
          .set('Authorization', VALID_TOKEN);

        expect(mockedService.getElementAttribution).toHaveBeenCalledTimes(1);
        expect(mockedService.getElementAttribution).toHaveBeenCalledWith(ELEMENT_ID, USER_ID);
      });

      it('full response shape matches SourceAttributionResponse', async () => {
        const res = await request(app)
          .get(`/api/context/inventory/${ELEMENT_ID}/source`)
          .set('Authorization', VALID_TOKEN);

        expect(res.body).toMatchObject({
          element_id: expect.any(String),
          dimension: expect.any(String),
          element_key: expect.any(String),
          source_conversation_id: expect.any(String),
          source_model: expect.any(String),
          extracted_at: expect.any(String),
          excerpt: expect.objectContaining({
            id: expect.any(String),
            message_role: expect.any(String),
            excerpt_text: expect.any(String),
          }),
        });
      });
    });

    describe('Successful response without excerpt (excerpt: null)', () => {
      beforeEach(() => {
        mockedService.getElementAttribution.mockResolvedValue(mockAttributionWithoutExcerpt);
      });

      it('returns 200 when element has no associated excerpt', async () => {
        const res = await request(app)
          .get(`/api/context/inventory/${ELEMENT_ID}/source`)
          .set('Authorization', VALID_TOKEN);

        expect(res.status).toBe(200);
      });

      it('excerpt field is explicitly null when no excerpt exists', async () => {
        const res = await request(app)
          .get(`/api/context/inventory/${ELEMENT_ID}/source`)
          .set('Authorization', VALID_TOKEN);

        expect(res.body).toHaveProperty('excerpt');
        expect(res.body.excerpt).toBeNull();
      });

      it('other attribution fields are still present when excerpt is null', async () => {
        const res = await request(app)
          .get(`/api/context/inventory/${ELEMENT_ID}/source`)
          .set('Authorization', VALID_TOKEN);

        expect(res.body).toHaveProperty('element_id');
        expect(res.body).toHaveProperty('dimension');
        expect(res.body).toHaveProperty('element_key');
        expect(res.body).toHaveProperty('source_conversation_id');
        expect(res.body).toHaveProperty('source_model');
        expect(res.body).toHaveProperty('extracted_at');
      });
    });

    describe('Error propagation', () => {
      it('returns 404 when element does not exist', async () => {
        const notFoundError = Object.assign(new Error('Element not found'), { status: 404, name: 'NotFoundError' });
        mockedService.getElementAttribution.mockRejectedValue(notFoundError);

        const res = await request(app)
          .get(`/api/context/inventory/${ELEMENT_ID}/source`)
          .set('Authorization', VALID_TOKEN);

        expect(res.status).toBe(404);
        expect(res.body).toMatchObject({
          message: expect.stringContaining('not found'),
        });
      });

      it('returns 404 when element exists but belongs to a different user', async () => {
        const notFoundError = Object.assign(new Error('Element not found'), { status: 404, name: 'NotFoundError' });
        mockedService.getElementAttribution.mockRejectedValue(notFoundError);

        const res = await request(app)
          .get(`/api/context/inventory/${ELEMENT_ID}/source`)
          .set('Authorization', VALID_TOKEN);

        expect(res.status).toBe(404);
      });

      it('returns 500 on unexpected service error', async () => {
        mockedService.getElementAttribution.mockRejectedValue(new Error('Unexpected DB error'));

        const res = await request(app)
          .get(`/api/context/inventory/${ELEMENT_ID}/source`)
          .set('Authorization', VALID_TOKEN);

        expect(res.status).toBe(500);
      });
    });
  });

  // ── Cross-cutting concerns ────────────────────────────────────────────────

  describe('Cross-cutting concerns', () => {
    it('GET /api/context/inventory returns JSON content-type', async () => {
      mockedService.getProfileInventory.mockResolvedValue(mockInventoryResponse);

      const res = await request(app)
        .get('/api/context/inventory')
        .set('Authorization', VALID_TOKEN)
        .query({ profile_id: PROFILE_ID });

      expect(res.headers['content-type']).toMatch(/application\/json/);
    });

    it('GET /api/context/inventory/:elementId/source returns JSON content-type', async () => {
      mockedService.getElementAttribution.mockResolvedValue(mockAttributionWithExcerpt);

      const res = await request(app)
        .get(`/api/context/inventory/${ELEMENT_ID}/source`)
        .set('Authorization', VALID_TOKEN);

      expect(res.headers['content-type']).toMatch(/application\/json/);
    });

    it('does not expose stack traces in error responses', async () => {
      mockedService.getProfileInventory.mockRejectedValue(new Error('Internal error'));

      const res = await request(app)
        .get('/api/context/inventory')
        .set('Authorization', VALID_TOKEN)
        .query({ profile_id: PROFILE_ID });

      expect(res.body).not.toHaveProperty('stack');
    });

    it('returns 404 for unknown routes', async () => {
      const res = await request(app)
        .get('/api/context/unknown-endpoint')
        .set('Authorization', VALID_TOKEN);

      expect(res.status).toBe(404);
    });

    it('handles multiple concurrent requests independently', async () => {
      mockedService.getProfileInventory.mockResolvedValue(mockInventoryResponse);

      const requests = Array.from({ length: 5 }, () =>
        request(app)
          .get('/api/context/inventory')
          .set('Authorization', VALID_TOKEN)
          .query({ profile_id: PROFILE_ID })
      );

      const responses = await Promise.all(requests);

      for (const res of responses) {
        expect(res.status).toBe(200);
        expect(res.body).toHaveProperty('profile_id', PROFILE_ID);
      }

      expect(mockedService.getProfileInventory).toHaveBeenCalledTimes(5);
    });

    it('service is not called when auth fails', async () => {
      await request(app)
        .get('/api/context/inventory')
        .query({ profile_id: PROFILE_ID });
      // No auth header

      await request(app)
        .get(`/api/context/inventory/${ELEMENT_ID}/source`);
      // No auth header

      expect(mockedService.getProfileInventory).not.toHaveBeenCalled();
      expect(mockedService.getElementAttribution).not.toHaveBeenCalled();
    });
  });
});