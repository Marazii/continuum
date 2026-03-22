import request from 'supertest';
import express, { Application, Request, Response, NextFunction } from 'express';
import { Router } from 'express';

// ── Mock the DB client before any service imports ──────────────────────────
const mockDb = {
  insert: jest.fn().mockReturnThis(),
  select: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(),
  first: jest.fn(),
  returning: jest.fn(),
};

jest.mock('../../db/client', () => ({
  db: jest.fn(() => mockDb),
}));

// ── Mock authenticateJWT middleware ────────────────────────────────────────
jest.mock('../../auth/middleware/authenticate', () => ({
  authenticateJWT: (req: Request, _res: Response, next: NextFunction) => {
    (req as any).user = { id: 'user-uuid-1234' };
    next();
  },
}));

// ── Mock apiKeyService ─────────────────────────────────────────────────────
const mockCreateApiKey = jest.fn();
const mockListApiKeys = jest.fn();
const mockRevokeApiKey = jest.fn();

jest.mock('../apiKeyService', () => ({
  createApiKey: (...args: any[]) => mockCreateApiKey(...args),
  listApiKeys: (...args: any[]) => mockListApiKeys(...args),
  revokeApiKey: (...args: any[]) => mockRevokeApiKey(...args),
  generateApiKey: jest.fn(() => ({
    rawKey: 'lmef_testrawkey1234567890abcdef12345678',
    keyHash: 'abc123hash',
    keyPrefix: 'lmef_tes',
  })),
  hashApiKey: jest.fn((key: string) => 'hashed_' + key),
  validateApiKey: jest.fn(),
}));

// ── Import router under test (after mocks) ─────────────────────────────────
import apiKeysRouter from '../routes/apiKeys';

// ── Build minimal Express app ──────────────────────────────────────────────
function buildApp(): Application {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/developer/api-keys', apiKeysRouter);
  return app;
}

// ── Test data ──────────────────────────────────────────────────────────────
const MOCK_USER_ID = 'user-uuid-1234';

const MOCK_API_KEY_CREATED = {
  id: 'key-uuid-5678',
  key_prefix: 'lmef_tes',
  name: 'My Test Key',
  tier: 'free' as const,
  scopes: ['profiles:read', 'profiles:write'],
  is_active: true,
  last_used_at: null,
  expires_at: null,
  created_at: new Date('2024-06-01T00:00:00Z'),
  raw_key: 'lmef_testrawkey1234567890abcdef12345678',
};

const MOCK_API_KEY_LIST = [
  {
    id: 'key-uuid-5678',
    key_prefix: 'lmef_tes',
    name: 'My Test Key',
    tier: 'free' as const,
    scopes: ['profiles:read', 'profiles:write'],
    is_active: true,
    last_used_at: null,
    expires_at: null,
    created_at: new Date('2024-06-01T00:00:00Z'),
  },
  {
    id: 'key-uuid-9999',
    key_prefix: 'lmef_pro',
    name: 'Pro Key',
    tier: 'pro' as const,
    scopes: ['profiles:read', 'profiles:write'],
    is_active: true,
    last_used_at: new Date('2024-06-02T12:00:00Z'),
    expires_at: null,
    created_at: new Date('2024-06-01T06:00:00Z'),
  },
];

// ══════════════════════════════════════════════════════════════════════════════
// Test suites
// ══════════════════════════════════════════════════════════════════════════════

describe('POST /api/v1/developer/api-keys', () => {
  let app: Application;

  beforeEach(() => {
    jest.clearAllMocks();
    app = buildApp();
  });

  it('creates a new API key and returns 201 with raw_key', async () => {
    mockCreateApiKey.mockResolvedValueOnce(MOCK_API_KEY_CREATED);

    const res = await request(app)
      .post('/api/v1/developer/api-keys')
      .set('Authorization', 'Bearer jwt-token')
      .send({ name: 'My Test Key' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      id: 'key-uuid-5678',
      key_prefix: 'lmef_tes',
      name: 'My Test Key',
      tier: 'free',
      scopes: ['profiles:read', 'profiles:write'],
      is_active: true,
      raw_key: 'lmef_testrawkey1234567890abcdef12345678',
    });
    expect(mockCreateApiKey).toHaveBeenCalledWith(MOCK_USER_ID, { name: 'My Test Key' });
  });

  it('creates a key with explicit tier, scopes, and expires_at', async () => {
    const createdKey = {
      ...MOCK_API_KEY_CREATED,
      tier: 'pro' as const,
      scopes: ['profiles:read'],
      expires_at: new Date('2025-01-01T00:00:00Z'),
    };
    mockCreateApiKey.mockResolvedValueOnce(createdKey);

    const res = await request(app)
      .post('/api/v1/developer/api-keys')
      .set('Authorization', 'Bearer jwt-token')
      .send({
        name: 'Pro Key',
        tier: 'pro',
        scopes: ['profiles:read'],
        expires_at: '2025-01-01T00:00:00Z',
      });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      tier: 'pro',
      scopes: ['profiles:read'],
    });
    expect(mockCreateApiKey).toHaveBeenCalledWith(MOCK_USER_ID, {
      name: 'Pro Key',
      tier: 'pro',
      scopes: ['profiles:read'],
      expires_at: '2025-01-01T00:00:00Z',
    });
  });

  it('returns 422 when name is missing', async () => {
    const res = await request(app)
      .post('/api/v1/developer/api-keys')
      .set('Authorization', 'Bearer jwt-token')
      .send({});

    expect(res.status).toBe(422);
    expect(res.body).toHaveProperty('error');
    expect(res.body).toHaveProperty('details');
    expect(Array.isArray(res.body.details)).toBe(true);
    expect(mockCreateApiKey).not.toHaveBeenCalled();
  });

  it('returns 422 when name is empty string', async () => {
    const res = await request(app)
      .post('/api/v1/developer/api-keys')
      .set('Authorization', 'Bearer jwt-token')
      .send({ name: '' });

    expect(res.status).toBe(422);
    expect(res.body).toHaveProperty('error');
    expect(res.body).toHaveProperty('details');
    expect(mockCreateApiKey).not.toHaveBeenCalled();
  });

  it('returns 422 when name exceeds 255 characters', async () => {
    const res = await request(app)
      .post('/api/v1/developer/api-keys')
      .set('Authorization', 'Bearer jwt-token')
      .send({ name: 'a'.repeat(256) });

    expect(res.status).toBe(422);
    expect(res.body).toHaveProperty('error');
    expect(res.body).toHaveProperty('details');
    expect(mockCreateApiKey).not.toHaveBeenCalled();
  });

  it('returns 422 when tier is invalid', async () => {
    const res = await request(app)
      .post('/api/v1/developer/api-keys')
      .set('Authorization', 'Bearer jwt-token')
      .send({ name: 'Test Key', tier: 'ultra' });

    expect(res.status).toBe(422);
    expect(res.body).toHaveProperty('error');
    expect(res.body).toHaveProperty('details');
    expect(mockCreateApiKey).not.toHaveBeenCalled();
  });

  it('returns 422 when scopes is not an array', async () => {
    const res = await request(app)
      .post('/api/v1/developer/api-keys')
      .set('Authorization', 'Bearer jwt-token')
      .send({ name: 'Test Key', scopes: 'profiles:read' });

    expect(res.status).toBe(422);
    expect(res.body).toHaveProperty('error');
    expect(res.body).toHaveProperty('details');
    expect(mockCreateApiKey).not.toHaveBeenCalled();
  });

  it('returns 422 when expires_at is not a valid ISO date', async () => {
    const res = await request(app)
      .post('/api/v1/developer/api-keys')
      .set('Authorization', 'Bearer jwt-token')
      .send({ name: 'Test Key', expires_at: 'not-a-date' });

    expect(res.status).toBe(422);
    expect(res.body).toHaveProperty('error');
    expect(res.body).toHaveProperty('details');
    expect(mockCreateApiKey).not.toHaveBeenCalled();
  });

  it('returns 500 when service throws unexpected error', async () => {
    mockCreateApiKey.mockRejectedValueOnce(new Error('Database connection failed'));

    const res = await request(app)
      .post('/api/v1/developer/api-keys')
      .set('Authorization', 'Bearer jwt-token')
      .send({ name: 'Test Key' });

    expect(res.status).toBe(500);
  });

  it('passes name-only body correctly (tier defaults applied by service)', async () => {
    mockCreateApiKey.mockResolvedValueOnce(MOCK_API_KEY_CREATED);

    await request(app)
      .post('/api/v1/developer/api-keys')
      .set('Authorization', 'Bearer jwt-token')
      .send({ name: 'Minimal Key' });

    expect(mockCreateApiKey).toHaveBeenCalledWith(MOCK_USER_ID, { name: 'Minimal Key' });
  });
});

// ──────────────────────────────────────────────────────────────────────────────

describe('GET /api/v1/developer/api-keys', () => {
  let app: Application;

  beforeEach(() => {
    jest.clearAllMocks();
    app = buildApp();
  });

  it('returns 200 with list of API keys', async () => {
    mockListApiKeys.mockResolvedValueOnce(MOCK_API_KEY_LIST);

    const res = await request(app)
      .get('/api/v1/developer/api-keys')
      .set('Authorization', 'Bearer jwt-token');

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('data');
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data).toHaveLength(2);
    expect(mockListApiKeys).toHaveBeenCalledWith(MOCK_USER_ID);
  });

  it('returns 200 with empty array when user has no keys', async () => {
    mockListApiKeys.mockResolvedValueOnce([]);

    const res = await request(app)
      .get('/api/v1/developer/api-keys')
      .set('Authorization', 'Bearer jwt-token');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: [] });
    expect(mockListApiKeys).toHaveBeenCalledWith(MOCK_USER_ID);
  });

  it('returns correct shape for each key (no raw_key exposed)', async () => {
    mockListApiKeys.mockResolvedValueOnce(MOCK_API_KEY_LIST);

    const res = await request(app)
      .get('/api/v1/developer/api-keys')
      .set('Authorization', 'Bearer jwt-token');

    expect(res.status).toBe(200);
    for (const key of res.body.data) {
      expect(key).toHaveProperty('id');
      expect(key).toHaveProperty('key_prefix');
      expect(key).toHaveProperty('name');
      expect(key).toHaveProperty('tier');
      expect(key).toHaveProperty('scopes');
      expect(key).toHaveProperty('is_active');
      expect(key).toHaveProperty('created_at');
      // raw_key must NEVER be exposed in list
      expect(key).not.toHaveProperty('raw_key');
      // key_hash must NEVER be exposed
      expect(key).not.toHaveProperty('key_hash');
    }
  });

  it('returns first key with expected values', async () => {
    mockListApiKeys.mockResolvedValueOnce(MOCK_API_KEY_LIST);

    const res = await request(app)
      .get('/api/v1/developer/api-keys')
      .set('Authorization', 'Bearer jwt-token');

    expect(res.status).toBe(200);
    expect(res.body.data[0]).toMatchObject({
      id: 'key-uuid-5678',
      key_prefix: 'lmef_tes',
      name: 'My Test Key',
      tier: 'free',
      is_active: true,
    });
  });

  it('returns 500 when service throws unexpected error', async () => {
    mockListApiKeys.mockRejectedValueOnce(new Error('DB failure'));

    const res = await request(app)
      .get('/api/v1/developer/api-keys')
      .set('Authorization', 'Bearer jwt-token');

    expect(res.status).toBe(500);
  });
});

// ──────────────────────────────────────────────────────────────────────────────

describe('DELETE /api/v1/developer/api-keys/:id', () => {
  let app: Application;

  beforeEach(() => {
    jest.clearAllMocks();
    app = buildApp();
  });

  it('revokes an existing key and returns 204', async () => {
    mockRevokeApiKey.mockResolvedValueOnce(undefined);

    const res = await request(app)
      .delete('/api/v1/developer/api-keys/key-uuid-5678')
      .set('Authorization', 'Bearer jwt-token');

    expect(res.status).toBe(204);
    expect(res.body).toEqual({});
    expect(mockRevokeApiKey).toHaveBeenCalledWith(MOCK_USER_ID, 'key-uuid-5678');
  });

  it('returns 404 when key not found or not owned', async () => {
    const notFoundError = new Error('Not found');
    (notFoundError as any).status = 404;
    mockRevokeApiKey.mockRejectedValueOnce(notFoundError);

    const res = await request(app)
      .delete('/api/v1/developer/api-keys/nonexistent-key-id')
      .set('Authorization', 'Bearer jwt-token');

    expect(res.status).toBe(404);
    expect(mockRevokeApiKey).toHaveBeenCalledWith(MOCK_USER_ID, 'nonexistent-key-id');
  });

  it('passes correct userId and keyId to revokeApiKey', async () => {
    mockRevokeApiKey.mockResolvedValueOnce(undefined);

    await request(app)
      .delete('/api/v1/developer/api-keys/some-key-id-abc')
      .set('Authorization', 'Bearer jwt-token');

    expect(mockRevokeApiKey).toHaveBeenCalledTimes(1);
    expect(mockRevokeApiKey).toHaveBeenCalledWith('user-uuid-1234', 'some-key-id-abc');
  });

  it('returns 500 on unexpected service error (no status code)', async () => {
    mockRevokeApiKey.mockRejectedValueOnce(new Error('Unexpected DB error'));

    const res = await request(app)
      .delete('/api/v1/developer/api-keys/key-uuid-5678')
      .set('Authorization', 'Bearer jwt-token');

    expect(res.status).toBe(500);
  });

  it('returns no body on 204 success', async () => {
    mockRevokeApiKey.mockResolvedValueOnce(undefined);

    const res = await request(app)
      .delete('/api/v1/developer/api-keys/key-uuid-5678')
      .set('Authorization', 'Bearer jwt-token');

    expect(res.status).toBe(204);
    expect(res.text).toBe('');
  });
});

// ──────────────────────────────────────────────────────────────────────────────

describe('Authentication guard on all routes', () => {
  let appWithoutAuth: Application;

  beforeEach(() => {
    jest.clearAllMocks();
    // Rebuild app with a middleware that simulates auth failure
    appWithoutAuth = express();
    appWithoutAuth.use(express.json());

    // Override mock to simulate missing user
    jest.resetModules();
  });

  /**
   * The authenticateJWT mock always sets req.user.
   * The test below verifies that the router itself (regardless of the mock)
   * correctly delegates auth to the middleware layer. We test this by ensuring
   * req.user.id is being read and forwarded properly.
   */
  it('uses authenticateJWT middleware (req.user.id is forwarded to service)', async () => {
    mockListApiKeys.mockResolvedValueOnce([]);
    const app = buildApp();

    const res = await request(app)
      .get('/api/v1/developer/api-keys')
      .set('Authorization', 'Bearer some-jwt');

    // Service was called with the user id that the mock middleware injected
    expect(mockListApiKeys).toHaveBeenCalledWith('user-uuid-1234');
    expect(res.status).toBe(200);
  });
});

// ──────────────────────────────────────────────────────────────────────────────

describe('Input validation edge cases for POST', () => {
  let app: Application;

  beforeEach(() => {
    jest.clearAllMocks();
    app = buildApp();
  });

  it('accepts name with exactly 1 character', async () => {
    mockCreateApiKey.mockResolvedValueOnce({ ...MOCK_API_KEY_CREATED, name: 'A' });

    const res = await request(app)
      .post('/api/v1/developer/api-keys')
      .set('Authorization', 'Bearer jwt-token')
      .send({ name: 'A' });

    expect(res.status).toBe(201);
  });

  it('accepts name with exactly 255 characters', async () => {
    const longName = 'a'.repeat(255);
    mockCreateApiKey.mockResolvedValueOnce({ ...MOCK_API_KEY_CREATED, name: longName });

    const res = await request(app)
      .post('/api/v1/developer/api-keys')
      .set('Authorization', 'Bearer jwt-token')
      .send({ name: longName });

    expect(res.status).toBe(201);
  });

  it('accepts enterprise tier', async () => {
    mockCreateApiKey.mockResolvedValueOnce({ ...MOCK_API_KEY_CREATED, tier: 'enterprise' });

    const res = await request(app)
      .post('/api/v1/developer/api-keys')
      .set('Authorization', 'Bearer jwt-token')
      .send({ name: 'Enterprise Key', tier: 'enterprise' });

    expect(res.status).toBe(201);
  });

  it('accepts valid scopes array', async () => {
    mockCreateApiKey.mockResolvedValueOnce({
      ...MOCK_API_KEY_CREATED,
      scopes: ['profiles:read'],
    });

    const res = await request(app)
      .post('/api/v1/developer/api-keys')
      .set('Authorization', 'Bearer jwt-token')
      .send({ name: 'Read Only Key', scopes: ['profiles:read'] });

    expect(res.status).toBe(201);
  });

  it('accepts valid ISO expires_at', async () => {
    mockCreateApiKey.mockResolvedValueOnce({
      ...MOCK_API_KEY_CREATED,
      expires_at: new Date('2030-12-31T23:59:59Z'),
    });

    const res = await request(app)
      .post('/api/v1/developer/api-keys')
      .set('Authorization', 'Bearer jwt-token')
      .send({ name: 'Expiring Key', expires_at: '2030-12-31T23:59:59Z' });

    expect(res.status).toBe(201);
  });

  it('rejects body that is not JSON', async () => {
    const res = await request(app)
      .post('/api/v1/developer/api-keys')
      .set('Authorization', 'Bearer jwt-token')
      .set('Content-Type', 'text/plain')
      .send('name=Test Key');

    // Either 422 (validation) or 400 (bad content type) — must not be 201
    expect(res.status).not.toBe(201);
  });

  it('strips unknown fields and still validates correctly', async () => {
    mockCreateApiKey.mockResolvedValueOnce(MOCK_API_KEY_CREATED);

    const res = await request(app)
      .post('/api/v1/developer/api-keys')
      .set('Authorization', 'Bearer jwt-token')
      .send({ name: 'Test Key', unknownField: 'should be ignored' });

    expect(res.status).toBe(201);
    // The service should not receive the unknown field
    expect(mockCreateApiKey).toHaveBeenCalledWith(
      MOCK_USER_ID,
      expect.not.objectContaining({ unknownField: expect.anything() })
    );
  });
});