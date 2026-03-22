import request from 'supertest';
import express, { Application } from 'express';
import { Router } from 'express';

// We'll mock the controller before importing the router
jest.mock('../../controllers/router.controller', () => ({
  RouterController: jest.fn().mockImplementation(() => ({
    suggest: jest.fn((req: any, res: any) => {
      res.status(200).json({
        detected_task_type: 'coding',
        task_description_summary: 'Write a function to sort an array',
        ranked_models: [
          {
            connected_model_id: 'model-uuid-1',
            model_provider: 'openai',
            model_name: 'gpt-4o',
            display_name: 'GPT-4o',
            score: 92,
            rationale: 'GPT-4o scores 92/100 for coding tasks.',
            task_type_match: 'coding',
            strength_scores: { coding: 92 },
          },
        ],
        total_connected_models: 1,
        persona_id: null,
        evaluated_at: new Date().toISOString(),
      });
    }),
  })),
}));

jest.mock('../../middleware/auth', () => ({
  authenticate: (req: any, res: any, next: any) => {
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Unauthorized', message: 'No token provided' });
    }
    const token = authHeader.split(' ')[1];
    if (token === 'invalid-token') {
      return res.status(401).json({ error: 'Unauthorized', message: 'Invalid token' });
    }
    req.user = { id: 'user-uuid-123', email: 'test@example.com' };
    next();
  },
}));

// Import router after mocks
import routerRoutes from '../router.routes';

function buildApp(): Application {
  const app = express();
  app.use(express.json());
  app.use('/api/router', routerRoutes);
  return app;
}

const VALID_TOKEN = 'Bearer valid-test-token';

describe('POST /api/router/suggest', () => {
  let app: Application;

  beforeEach(() => {
    app = buildApp();
    jest.clearAllMocks();
  });

  // ---------------------------------------------------------------------------
  // Authentication tests
  // ---------------------------------------------------------------------------

  describe('Authentication', () => {
    it('should return 401 when no Authorization header is provided', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .send({ task_description: 'Write a sorting function in TypeScript' });

      expect(response.status).toBe(401);
      expect(response.body).toHaveProperty('error');
    });

    it('should return 401 when Authorization header is malformed (no Bearer prefix)', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', 'valid-test-token')
        .send({ task_description: 'Write a sorting function in TypeScript' });

      expect(response.status).toBe(401);
      expect(response.body).toHaveProperty('error');
    });

    it('should return 401 when an invalid token is provided', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', 'Bearer invalid-token')
        .send({ task_description: 'Write a sorting function in TypeScript' });

      expect(response.status).toBe(401);
      expect(response.body).toHaveProperty('error');
    });

    it('should proceed to the handler when a valid token is provided', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Write a sorting function in TypeScript' });

      expect(response.status).toBe(200);
    });
  });

  // ---------------------------------------------------------------------------
  // Validation tests
  // ---------------------------------------------------------------------------

  describe('Validation', () => {
    it('should return 400 when task_description is missing', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({});

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });

    it('should return 400 when task_description is an empty string', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: '' });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });

    it('should return 400 when task_description exceeds 2000 characters', async () => {
      const longDescription = 'a'.repeat(2001);
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: longDescription });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });

    it('should return 400 when task_description is not a string', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 12345 });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });

    it('should return 400 when top_k is less than 1', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Write a sorting function', top_k: 0 });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });

    it('should return 400 when top_k exceeds 10', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Write a sorting function', top_k: 11 });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });

    it('should return 400 when top_k is not an integer', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Write a sorting function', top_k: 2.5 });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });

    it('should return 400 when persona_id is not a string', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Write a sorting function', persona_id: 12345 });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });

    it('should accept a valid request with only task_description', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Write a sorting function in TypeScript' });

      expect(response.status).toBe(200);
    });

    it('should accept a valid request with all optional fields', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({
          task_description: 'Write a sorting function in TypeScript',
          persona_id: 'persona-uuid-456',
          top_k: 5,
        });

      expect(response.status).toBe(200);
    });

    it('should accept task_description of exactly 1 character', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'a' });

      expect(response.status).toBe(200);
    });

    it('should accept task_description of exactly 2000 characters', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'a'.repeat(2000) });

      expect(response.status).toBe(200);
    });

    it('should accept top_k of exactly 1', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Write a sorting function', top_k: 1 });

      expect(response.status).toBe(200);
    });

    it('should accept top_k of exactly 10', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Write a sorting function', top_k: 10 });

      expect(response.status).toBe(200);
    });
  });

  // ---------------------------------------------------------------------------
  // Response shape tests
  // ---------------------------------------------------------------------------

  describe('Response shape', () => {
    it('should return a response with the correct top-level fields', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Write a sorting function in TypeScript' });

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('detected_task_type');
      expect(response.body).toHaveProperty('task_description_summary');
      expect(response.body).toHaveProperty('ranked_models');
      expect(response.body).toHaveProperty('total_connected_models');
      expect(response.body).toHaveProperty('persona_id');
      expect(response.body).toHaveProperty('evaluated_at');
    });

    it('should return detected_task_type as a valid TaskType string', async () => {
      const validTaskTypes = [
        'coding',
        'writing',
        'research',
        'analysis',
        'creative',
        'math',
        'conversation',
        'unknown',
      ];

      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Write a sorting function in TypeScript' });

      expect(response.status).toBe(200);
      expect(validTaskTypes).toContain(response.body.detected_task_type);
    });

    it('should return task_description_summary as a string of at most 120 characters', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Write a sorting function in TypeScript' });

      expect(response.status).toBe(200);
      expect(typeof response.body.task_description_summary).toBe('string');
      expect(response.body.task_description_summary.length).toBeLessThanOrEqual(120);
    });

    it('should return ranked_models as an array', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Write a sorting function in TypeScript' });

      expect(response.status).toBe(200);
      expect(Array.isArray(response.body.ranked_models)).toBe(true);
    });

    it('should return ranked_models items with the correct shape', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Write a sorting function in TypeScript' });

      expect(response.status).toBe(200);
      expect(response.body.ranked_models.length).toBeGreaterThan(0);

      const model = response.body.ranked_models[0];
      expect(model).toHaveProperty('connected_model_id');
      expect(model).toHaveProperty('model_provider');
      expect(model).toHaveProperty('model_name');
      expect(model).toHaveProperty('display_name');
      expect(model).toHaveProperty('score');
      expect(model).toHaveProperty('rationale');
      expect(model).toHaveProperty('task_type_match');
      expect(model).toHaveProperty('strength_scores');
    });

    it('should return model scores as numbers between 0 and 100', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Write a sorting function in TypeScript' });

      expect(response.status).toBe(200);
      for (const model of response.body.ranked_models) {
        expect(typeof model.score).toBe('number');
        expect(model.score).toBeGreaterThanOrEqual(0);
        expect(model.score).toBeLessThanOrEqual(100);
      }
    });

    it('should return total_connected_models as a non-negative integer', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Write a sorting function in TypeScript' });

      expect(response.status).toBe(200);
      expect(typeof response.body.total_connected_models).toBe('number');
      expect(response.body.total_connected_models).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(response.body.total_connected_models)).toBe(true);
    });

    it('should return evaluated_at as a valid ISO 8601 timestamp', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Write a sorting function in TypeScript' });

      expect(response.status).toBe(200);
      const evaluatedAt = response.body.evaluated_at;
      expect(typeof evaluatedAt).toBe('string');
      const parsed = new Date(evaluatedAt);
      expect(parsed.toISOString()).toBe(evaluatedAt);
    });

    it('should return persona_id as null when not provided', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Write a sorting function in TypeScript' });

      expect(response.status).toBe(200);
      expect(response.body.persona_id).toBeNull();
    });

    it('should return rationale as a non-empty string for each model', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Write a sorting function in TypeScript' });

      expect(response.status).toBe(200);
      for (const model of response.body.ranked_models) {
        expect(typeof model.rationale).toBe('string');
        expect(model.rationale.length).toBeGreaterThan(0);
      }
    });

    it('should return strength_scores as an object', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Write a sorting function in TypeScript' });

      expect(response.status).toBe(200);
      for (const model of response.body.ranked_models) {
        expect(typeof model.strength_scores).toBe('object');
        expect(model.strength_scores).not.toBeNull();
      }
    });
  });

  // ---------------------------------------------------------------------------
  // Content-Type tests
  // ---------------------------------------------------------------------------

  describe('Content-Type', () => {
    it('should respond with Content-Type application/json', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Write a sorting function in TypeScript' });

      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toMatch(/application\/json/);
    });

    it('should return 400 when request body is not JSON', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .set('Content-Type', 'text/plain')
        .send('task_description=Write a sorting function');

      // Express with express.json() will either 400 or parse as empty body → 400 from validation
      expect([400, 415]).toContain(response.status);
    });
  });

  // ---------------------------------------------------------------------------
  // HTTP method tests
  // ---------------------------------------------------------------------------

  describe('HTTP methods', () => {
    it('should return 404 or 405 for GET /api/router/suggest', async () => {
      const response = await request(app)
        .get('/api/router/suggest')
        .set('Authorization', VALID_TOKEN);

      expect([404, 405]).toContain(response.status);
    });

    it('should return 404 or 405 for PUT /api/router/suggest', async () => {
      const response = await request(app)
        .put('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Write a function' });

      expect([404, 405]).toContain(response.status);
    });

    it('should return 404 or 405 for DELETE /api/router/suggest', async () => {
      const response = await request(app)
        .delete('/api/router/suggest')
        .set('Authorization', VALID_TOKEN);

      expect([404, 405]).toContain(response.status);
    });
  });

  // ---------------------------------------------------------------------------
  // Edge case / whitespace trimming tests
  // ---------------------------------------------------------------------------

  describe('Edge cases', () => {
    it('should return 400 when task_description is only whitespace', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: '   ' });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });

    it('should handle a null persona_id gracefully (treat as absent)', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Explain quantum entanglement', persona_id: null });

      // null persona_id should be treated as no persona (200) or rejected (400) — document both
      expect([200, 400]).toContain(response.status);
    });

    it('should ignore unknown extra fields in the request body', async () => {
      const response = await request(app)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({
          task_description: 'Write a sorting function in TypeScript',
          unknown_field: 'should be ignored',
          another_field: 42,
        });

      expect(response.status).toBe(200);
    });
  });

  // ---------------------------------------------------------------------------
  // Service error handling tests
  // ---------------------------------------------------------------------------

  describe('Service error handling', () => {
    it('should return 500 when the service throws an unexpected error', async () => {
      // Re-mock the controller for this test to simulate a service failure
      const { RouterController } = require('../../controllers/router.controller');
      RouterController.mockImplementationOnce(() => ({
        suggest: jest.fn((_req: any, res: any) => {
          res.status(500).json({ error: 'Internal Server Error', message: 'Unexpected error' });
        }),
      }));

      // Rebuild app with the new mock instance
      const freshApp = buildApp();

      const response = await request(freshApp)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Write a sorting function in TypeScript' });

      expect(response.status).toBe(500);
      expect(response.body).toHaveProperty('error');
    });

    it('should return 404 when the user has no connected models', async () => {
      const { RouterController } = require('../../controllers/router.controller');
      RouterController.mockImplementationOnce(() => ({
        suggest: jest.fn((_req: any, res: any) => {
          res.status(404).json({
            error: 'Not Found',
            message: 'No active connected models found for this user',
          });
        }),
      }));

      const freshApp = buildApp();

      const response = await request(freshApp)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({ task_description: 'Write a sorting function in TypeScript' });

      expect(response.status).toBe(404);
      expect(response.body).toHaveProperty('error');
      expect(response.body).toHaveProperty('message');
    });

    it('should return 403 when the persona does not belong to the user', async () => {
      const { RouterController } = require('../../controllers/router.controller');
      RouterController.mockImplementationOnce(() => ({
        suggest: jest.fn((_req: any, res: any) => {
          res.status(403).json({
            error: 'Forbidden',
            message: 'Persona does not belong to the authenticated user',
          });
        }),
      }));

      const freshApp = buildApp();

      const response = await request(freshApp)
        .post('/api/router/suggest')
        .set('Authorization', VALID_TOKEN)
        .send({
          task_description: 'Write a sorting function in TypeScript',
          persona_id: 'other-user-persona-uuid',
        });

      expect(response.status).toBe(403);
      expect(response.body).toHaveProperty('error');
    });
  });
});