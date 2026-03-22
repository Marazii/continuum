import request from 'supertest';
import express, { Application } from 'express';
import { v4 as uuidv4 } from 'uuid';

// Mock dependencies before imports
jest.mock('../../../db/client', () => ({
  db: {
    query: jest.fn(),
  },
}));

jest.mock('../../../middleware/auth', () => ({
  authenticate: jest.fn((req: any, res: any, next: any) => {
    if (req.headers.authorization === 'Bearer valid-admin-token') {
      req.user = { id: 'user-123', orgId: 'org-123', role: 'enterprise_admin' };
      next();
    } else if (req.headers.authorization === 'Bearer valid-user-token') {
      req.user = { id: 'user-456', orgId: 'org-123', role: 'member' };
      next();
    } else {
      res.status(401).json({ error: 'Unauthorized' });
    }
  }),
}));

jest.mock('../../../middleware/requireRole', () => ({
  requireRole: jest.fn((role: string) => (req: any, res: any, next: any) => {
    if (req.user && req.user.role === role) {
      next();
    } else {
      res.status(403).json({ error: 'Forbidden' });
    }
  }),
}));

jest.mock('../../../utils/encryption', () => ({
  encrypt: jest.fn((text: string, key: string) => `encrypted:${text}`),
  decrypt: jest.fn((cipher: string, key: string) => cipher.replace('encrypted:', '')),
}));

jest.mock('../../../config', () => ({
  config: {
    ENCRYPTION_KEY: 'test-encryption-key-32chars-padded!',
    SIEM_ENCRYPTION_KEY: 'test-siem-key-32chars-padded!!!!',
    APP_ENV: 'test',
  },
}));

jest.mock('../../../services/integrations/splunk.adapter', () => ({
  SplunkAdapter: jest.fn().mockImplementation(() => ({
    testConnection: jest.fn().mockResolvedValue({ success: true, latencyMs: 42 }),
    sendEvent: jest.fn().mockResolvedValue(undefined),
  })),
}));

jest.mock('../../../services/integrations/sentinel.adapter', () => ({
  SentinelAdapter: jest.fn().mockImplementation(() => ({
    testConnection: jest.fn().mockResolvedValue({ success: true, latencyMs: 88 }),
    sendEvent: jest.fn().mockResolvedValue(undefined),
  })),
}));

import { db } from '../../../db/client';
import { encrypt, decrypt } from '../../../utils/encryption';

// Import the router after mocks are set up
let siemRouter: any;
let app: Application;

const mockDb = db as jest.Mocked<typeof db>;

const mockSiemConfig = {
  id: 'config-uuid-1',
  org_id: 'org-123',
  provider: 'splunk',
  enabled: true,
  display_name: 'Splunk Production',
  credentials_enc: 'encrypted:{"hecToken":"tok-secret"}',
  event_mapping: {
    anomaly_alert: { enabled: true, splunkIndex: 'security', splunkSourcetype: 'continuum:anomaly' },
  },
  endpoint_config: {
    hecUrl: 'https://splunk.corp.com:8088/services/collector/event',
    index: 'main',
    sourcetype: 'continuum',
    source: 'continuum-app',
    tlsVerify: true,
  },
  created_by: 'user-123',
  created_at: new Date('2024-01-01T00:00:00Z'),
  updated_at: new Date('2024-01-01T00:00:00Z'),
  deleted_at: null,
};

const mockSentinelConfig = {
  id: 'config-uuid-2',
  org_id: 'org-123',
  provider: 'sentinel',
  enabled: true,
  display_name: 'Azure Sentinel',
  credentials_enc: 'encrypted:{"tenantId":"tid","clientId":"cid","clientSecret":"csec"}',
  event_mapping: {
    audit_log: { enabled: true, sentinelStreamName: 'Custom-AuditLogs' },
  },
  endpoint_config: {
    workspaceId: 'ws-id-123',
    dcrImmutableId: 'dcr-immutable-123',
    dcrStreamName: 'Custom-ContinuumEvents',
    region: 'eastus',
  },
  created_by: 'user-123',
  created_at: new Date('2024-01-01T00:00:00Z'),
  updated_at: new Date('2024-01-01T00:00:00Z'),
  deleted_at: null,
};

beforeAll(async () => {
  // Dynamic import to ensure mocks are in place
  const routerModule = await import('../siem.router');
  siemRouter = routerModule.siemRouter || routerModule.default;

  app = express();
  app.use(express.json());
  app.use('/api/enterprise/siem', siemRouter);
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('SIEM Router - Authentication Guards', () => {
  describe('GET /api/enterprise/siem/configs', () => {
    it('should return 401 when no auth token provided', async () => {
      const res = await request(app)
        .get('/api/enterprise/siem/configs')
        .expect(401);

      expect(res.body.error).toBe('Unauthorized');
    });

    it('should return 401 when invalid auth token provided', async () => {
      const res = await request(app)
        .get('/api/enterprise/siem/configs')
        .set('Authorization', 'Bearer invalid-token')
        .expect(401);

      expect(res.body.error).toBe('Unauthorized');
    });

    it('should return 403 when authenticated as non-admin role', async () => {
      const res = await request(app)
        .get('/api/enterprise/siem/configs')
        .set('Authorization', 'Bearer valid-user-token')
        .expect(403);

      expect(res.body.error).toBe('Forbidden');
    });
  });

  describe('POST /api/enterprise/siem/configs', () => {
    it('should return 401 when no auth token provided', async () => {
      const res = await request(app)
        .post('/api/enterprise/siem/configs')
        .send({ provider: 'splunk' })
        .expect(401);

      expect(res.body.error).toBe('Unauthorized');
    });

    it('should return 403 when authenticated as non-admin role', async () => {
      const res = await request(app)
        .post('/api/enterprise/siem/configs')
        .set('Authorization', 'Bearer valid-user-token')
        .send({ provider: 'splunk' })
        .expect(403);

      expect(res.body.error).toBe('Forbidden');
    });
  });

  describe('PUT /api/enterprise/siem/configs/:id', () => {
    it('should return 401 when no auth token provided', async () => {
      const res = await request(app)
        .put('/api/enterprise/siem/configs/config-uuid-1')
        .send({ enabled: false })
        .expect(401);

      expect(res.body.error).toBe('Unauthorized');
    });

    it('should return 403 when authenticated as non-admin role', async () => {
      const res = await request(app)
        .put('/api/enterprise/siem/configs/config-uuid-1')
        .set('Authorization', 'Bearer valid-user-token')
        .send({ enabled: false })
        .expect(403);

      expect(res.body.error).toBe('Forbidden');
    });
  });

  describe('DELETE /api/enterprise/siem/configs/:id', () => {
    it('should return 401 when no auth token provided', async () => {
      const res = await request(app)
        .delete('/api/enterprise/siem/configs/config-uuid-1')
        .expect(401);

      expect(res.body.error).toBe('Unauthorized');
    });

    it('should return 403 when authenticated as non-admin role', async () => {
      const res = await request(app)
        .delete('/api/enterprise/siem/configs/config-uuid-1')
        .set('Authorization', 'Bearer valid-user-token')
        .expect(403);

      expect(res.body.error).toBe('Forbidden');
    });
  });

  describe('POST /api/enterprise/siem/configs/:id/test', () => {
    it('should return 401 when no auth token provided', async () => {
      const res = await request(app)
        .post('/api/enterprise/siem/configs/config-uuid-1/test')
        .expect(401);

      expect(res.body.error).toBe('Unauthorized');
    });

    it('should return 403 when authenticated as non-admin role', async () => {
      const res = await request(app)
        .post('/api/enterprise/siem/configs/config-uuid-1/test')
        .set('Authorization', 'Bearer valid-user-token')
        .expect(403);

      expect(res.body.error).toBe('Forbidden');
    });
  });
});

describe('SIEM Router - GET /api/enterprise/siem/configs', () => {
  it('should return list of SIEM configs for org without credentials', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [mockSiemConfig, mockSentinelConfig],
      rowCount: 2,
    });

    const res = await request(app)
      .get('/api/enterprise/siem/configs')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(200);

    expect(res.body).toHaveProperty('configs');
    expect(res.body.configs).toHaveLength(2);

    const splunkConfig = res.body.configs.find((c: any) => c.provider === 'splunk');
    expect(splunkConfig).toBeDefined();
    expect(splunkConfig.id).toBe('config-uuid-1');
    expect(splunkConfig.displayName).toBe('Splunk Production');
    expect(splunkConfig.provider).toBe('splunk');
    expect(splunkConfig.enabled).toBe(true);
    expect(splunkConfig.orgId).toBe('org-123');

    // Credentials must never be returned
    expect(splunkConfig).not.toHaveProperty('credentialsEnc');
    expect(splunkConfig).not.toHaveProperty('credentials_enc');
    expect(splunkConfig).not.toHaveProperty('credentials');
    expect(splunkConfig).not.toHaveProperty('hecToken');
  });

  it('should return sentinel config with proper camelCase fields', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [mockSentinelConfig],
      rowCount: 1,
    });

    const res = await request(app)
      .get('/api/enterprise/siem/configs')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(200);

    const sentinelConfig = res.body.configs[0];
    expect(sentinelConfig.provider).toBe('sentinel');
    expect(sentinelConfig.displayName).toBe('Azure Sentinel');
    expect(sentinelConfig.endpointConfig).toMatchObject({
      workspaceId: 'ws-id-123',
      dcrImmutableId: 'dcr-immutable-123',
      dcrStreamName: 'Custom-ContinuumEvents',
      region: 'eastus',
    });
    expect(sentinelConfig).not.toHaveProperty('credentials_enc');
    expect(sentinelConfig).not.toHaveProperty('clientSecret');
  });

  it('should only return configs for the authenticated user org', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [mockSiemConfig],
      rowCount: 1,
    });

    await request(app)
      .get('/api/enterprise/siem/configs')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(200);

    const queryCall = (mockDb.query as jest.Mock).mock.calls[0];
    const queryText = queryCall[0];
    const queryParams = queryCall[1];

    // Must filter by org_id
    expect(queryText).toMatch(/org_id/i);
    expect(queryParams).toContain('org-123');
  });

  it('should return empty array when no configs exist', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [],
      rowCount: 0,
    });

    const res = await request(app)
      .get('/api/enterprise/siem/configs')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(200);

    expect(res.body.configs).toEqual([]);
  });

  it('should return 500 on database error', async () => {
    (mockDb.query as jest.Mock).mockRejectedValueOnce(new Error('DB connection failed'));

    const res = await request(app)
      .get('/api/enterprise/siem/configs')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(500);

    expect(res.body).toHaveProperty('error');
  });

  it('should not include soft-deleted configs', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [],
      rowCount: 0,
    });

    await request(app)
      .get('/api/enterprise/siem/configs')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(200);

    const queryCall = (mockDb.query as jest.Mock).mock.calls[0];
    const queryText = queryCall[0];
    // Query should filter out soft-deleted records
    expect(queryText).toMatch(/deleted_at IS NULL/i);
  });
});

describe('SIEM Router - GET /api/enterprise/siem/configs/:id', () => {
  it('should return a single SIEM config by id', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [mockSiemConfig],
      rowCount: 1,
    });

    const res = await request(app)
      .get('/api/enterprise/siem/configs/config-uuid-1')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(200);

    expect(res.body).toHaveProperty('config');
    expect(res.body.config.id).toBe('config-uuid-1');
    expect(res.body.config.provider).toBe('splunk');
    expect(res.body.config).not.toHaveProperty('credentialsEnc');
    expect(res.body.config).not.toHaveProperty('credentials_enc');
  });

  it('should return 404 when config not found', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [],
      rowCount: 0,
    });

    const res = await request(app)
      .get('/api/enterprise/siem/configs/nonexistent-id')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(404);

    expect(res.body).toHaveProperty('error');
  });

  it('should return 404 when config belongs to different org', async () => {
    // DB returns empty because query filters by org_id
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [],
      rowCount: 0,
    });

    const res = await request(app)
      .get('/api/enterprise/siem/configs/config-other-org')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(404);

    expect(res.body).toHaveProperty('error');
  });

  it('should return 401 when not authenticated', async () => {
    await request(app)
      .get('/api/enterprise/siem/configs/config-uuid-1')
      .expect(401);
  });
});

describe('SIEM Router - POST /api/enterprise/siem/configs (Create)', () => {
  const validSplunkCreateRequest = {
    provider: 'splunk',
    displayName: 'New Splunk Config',
    credentials: {
      hecToken: 'splunk-hec-token-secret',
    },
    eventMapping: {
      anomaly_alert: {
        enabled: true,
        splunkIndex: 'security',
        splunkSourcetype: 'continuum:anomaly',
      },
      audit_log: {
        enabled: true,
        splunkIndex: 'audit',
      },
    },
    endpointConfig: {
      hecUrl: 'https://splunk.corp.com:8088/services/collector/event',
      index: 'main',
      sourcetype: 'continuum',
      source: 'continuum-app',
      tlsVerify: true,
    },
  };

  const validSentinelCreateRequest = {
    provider: 'sentinel',
    displayName: 'New Sentinel Config',
    credentials: {
      tenantId: 'tenant-id-123',
      clientId: 'client-id-123',
      clientSecret: 'client-secret-value',
    },
    eventMapping: {
      audit_log: {
        enabled: true,
        sentinelStreamName: 'Custom-AuditLogs',
      },
    },
    endpointConfig: {
      workspaceId: 'workspace-id-123',
      dcrImmutableId: 'dcr-immutable-id',
      dcrStreamName: 'Custom-ContinuumEvents',
      region: 'eastus',
    },
  };

  it('should create a Splunk SIEM config and encrypt credentials', async () => {
    const newId = uuidv4();
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [{ ...mockSiemConfig, id: newId }],
      rowCount: 1,
    });

    const res = await request(app)
      .post('/api/enterprise/siem/configs')
      .set('Authorization', 'Bearer valid-admin-token')
      .send(validSplunkCreateRequest)
      .expect(201);

    expect(res.body).toHaveProperty('config');
    expect(res.body.config.provider).toBe('splunk');
    expect(res.body.config.displayName).toBe('Splunk Production'); // from mock
    expect(res.body.config).not.toHaveProperty('credentials');
    expect(res.body.config).not.toHaveProperty('credentialsEnc');
    expect(res.body.config).not.toHaveProperty('credentials_enc');

    // Verify encryption was called with credentials
    expect(encrypt).toHaveBeenCalledWith(
      JSON.stringify(validSplunkCreateRequest.credentials),
      expect.any(String)
    );
  });

  it('should create a Sentinel SIEM config and encrypt credentials', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [{ ...mockSentinelConfig }],
      rowCount: 1,
    });

    const res = await request(app)
      .post('/api/enterprise/siem/configs')
      .set('Authorization', 'Bearer valid-admin-token')
      .send(validSentinelCreateRequest)
      .expect(201);

    expect(res.body).toHaveProperty('config');
    expect(res.body.config.provider).toBe('sentinel');

    expect(encrypt).toHaveBeenCalledWith(
      JSON.stringify(validSentinelCreateRequest.credentials),
      expect.any(String)
    );
  });

  it('should store encrypted credentials in DB, not plaintext', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [mockSiemConfig],
      rowCount: 1,
    });

    await request(app)
      .post('/api/enterprise/siem/configs')
      .set('Authorization', 'Bearer valid-admin-token')
      .send(validSplunkCreateRequest)
      .expect(201);

    const insertCall = (mockDb.query as jest.Mock).mock.calls[0];
    const queryText = insertCall[0];
    const queryParams = insertCall[1];

    // The plaintext token must NOT appear in DB query params
    expect(queryParams).not.toContain('splunk-hec-token-secret');
    // The encrypted value should be present instead
    expect(queryParams).toContain('encrypted:{"hecToken":"splunk-hec-token-secret"}');
  });

  it('should return 400 when provider is missing', async () => {
    const res = await request(app)
      .post('/api/enterprise/siem/configs')
      .set('Authorization', 'Bearer valid-admin-token')
      .send({
        displayName: 'Missing Provider Config',
        credentials: { hecToken: 'token' },
        endpointConfig: {},
        eventMapping: {},
      })
      .expect(400);

    expect(res.body).toHaveProperty('error');
  });

  it('should return 400 when provider is invalid', async () => {
    const res = await request(app)
      .post('/api/enterprise/siem/configs')
      .set('Authorization', 'Bearer valid-admin-token')
      .send({
        provider: 'qradar', // not supported
        displayName: 'Invalid Provider',
        credentials: { apiKey: 'key' },
        endpointConfig: {},
        eventMapping: {},
      })
      .expect(400);

    expect(res.body).toHaveProperty('error');
  });

  it('should return 400 when displayName is missing', async () => {
    const res = await request(app)
      .post('/api/enterprise/siem/configs')
      .set('Authorization', 'Bearer valid-admin-token')
      .send({
        provider: 'splunk',
        credentials: { hecToken: 'token' },
        endpointConfig: {
          hecUrl: 'https://splunk.corp.com:8088/services/collector/event',
          index: 'main',
          sourcetype: 'continuum',
          source: 'app',
          tlsVerify: true,
        },
        eventMapping: {},
      })
      .expect(400);

    expect(res.body).toHaveProperty('error');
  });

  it('should return 400 when credentials are missing', async () => {
    const res = await request(app)
      .post('/api/enterprise/siem/configs')
      .set('Authorization', 'Bearer valid-admin-token')
      .send({
        provider: 'splunk',
        displayName: 'No Creds Config',
        endpointConfig: {
          hecUrl: 'https://splunk.corp.com:8088/services/collector/event',
          index: 'main',
          sourcetype: 'continuum',
          source: 'app',
          tlsVerify: true,
        },
        eventMapping: {},
      })
      .expect(400);

    expect(res.body).toHaveProperty('error');
  });

  it('should return 400 when Splunk credentials missing hecToken', async () => {
    const res = await request(app)
      .post('/api/enterprise/siem/configs')
      .set('Authorization', 'Bearer valid-admin-token')
      .send({
        provider: 'splunk',
        displayName: 'Bad Splunk Config',
        credentials: { notAToken: 'value' }, // missing hecToken
        endpointConfig: {
          hecUrl: 'https://splunk.corp.com:8088/services/collector/event',
          index: 'main',
          sourcetype: 'continuum',
          source: 'app',
          tlsVerify: true,
        },
        eventMapping: {},
      })
      .expect(400);

    expect(res.body).toHaveProperty('error');
  });

  it('should return 400 when Splunk endpointConfig missing hecUrl', async () => {
    const res = await request(app)
      .post('/api/enterprise/siem/configs')
      .set('Authorization', 'Bearer valid-admin-token')
      .send({
        provider: 'splunk',
        displayName: 'No HEC URL',
        credentials: { hecToken: 'token' },
        endpointConfig: {
          index: 'main',
          sourcetype: 'continuum',
          source: 'app',
          tlsVerify: true,
          // missing hecUrl
        },
        eventMapping: {},
      })
      .expect(400);

    expect(res.body).toHaveProperty('error');
  });

  it('should set org_id from authenticated user context', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [mockSiemConfig],
      rowCount: 1,
    });

    await request(app)
      .post('/api/enterprise/siem/configs')
      .set('Authorization', 'Bearer valid-admin-token')
      .send(validSplunkCreateRequest)
      .expect(201);

    const insertCall = (mockDb.query as jest.Mock).mock.calls[0];
    const queryParams = insertCall[1];

    // org_id must come from JWT, not request body
    expect(queryParams).toContain('org-123');
  });

  it('should return 500 on database error during creation', async () => {
    (mockDb.query as jest.Mock).mockRejectedValueOnce(new Error('Insert failed'));

    const res = await request(app)
      .post('/api/enterprise/siem/configs')
      .set('Authorization', 'Bearer valid-admin-token')
      .send(validSplunkCreateRequest)
      .expect(500);

    expect(res.body).toHaveProperty('error');
  });
});

describe('SIEM Router - PUT /api/enterprise/siem/configs/:id (Update)', () => {
  it('should update displayName and enabled status', async () => {
    // First query: fetch existing config
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [mockSiemConfig],
      rowCount: 1,
    });
    // Second query: update
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [{ ...mockSiemConfig, display_name: 'Updated Name', enabled: false }],
      rowCount: 1,
    });

    const res = await request(app)
      .put('/api/enterprise/siem/configs/config-uuid-1')
      .set('Authorization', 'Bearer valid-admin-token')
      .send({ displayName: 'Updated Name', enabled: false })
      .expect(200);

    expect(res.body).toHaveProperty('config');
    expect(res.body.config).not.toHaveProperty('credentials');
    expect(res.body.config).not.toHaveProperty('credentialsEnc');
  });

  it('should re-encrypt credentials when credentials are updated', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [mockSiemConfig],
      rowCount: 1,
    });
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [mockSiemConfig],
      rowCount: 1,
    });

    const newCredentials = { hecToken: 'new-token-value' };

    await request(app)
      .put('/api/enterprise/siem/configs/config-uuid-1')
      .set('Authorization', 'Bearer valid-admin-token')
      .send({ credentials: newCredentials })
      .expect(200);

    expect(encrypt).toHaveBeenCalledWith(
      JSON.stringify(newCredentials),
      expect.any(String)
    );

    const updateCall = (mockDb.query as jest.Mock).mock.calls[1];
    const queryParams = updateCall[1];
    expect(queryParams).not.toContain('new-token-value');
  });

  it('should update eventMapping without requiring credentials', async () => {
    const newEventMapping = {
      anomaly_alert: { enabled: false },
      audit_log: { enabled: true, splunkIndex: 'audit' },
    };

    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [mockSiemConfig],
      rowCount: 1,
    });
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [{ ...mockSiemConfig, event_mapping: newEventMapping }],
      rowCount: 1,
    });

    const res = await request(app)
      .put('/api/enterprise/siem/configs/config-uuid-1')
      .set('Authorization', 'Bearer valid-admin-token')
      .send({ eventMapping: newEventMapping })
      .expect(200);

    expect(res.body).toHaveProperty('config');
  });

  it('should return 404 when config not found', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [],
      rowCount: 0,
    });

    const res = await request(app)
      .put('/api/enterprise/siem/configs/nonexistent')
      .set('Authorization', 'Bearer valid-admin-token')
      .send({ enabled: false })
      .expect(404);

    expect(res.body).toHaveProperty('error');
  });

  it('should return 404 when config belongs to different org', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [],
      rowCount: 0,
    });

    const res = await request(app)
      .put('/api/enterprise/siem/configs/other-org-config')
      .set('Authorization', 'Bearer valid-admin-token')
      .send({ enabled: false })
      .expect(404);

    expect(res.body).toHaveProperty('error');
  });

  it('should return 400 when invalid provider is sent in update', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [mockSiemConfig],
      rowCount: 1,
    });

    const res = await request(app)
      .put('/api/enterprise/siem/configs/config-uuid-1')
      .set('Authorization', 'Bearer valid-admin-token')
      .send({ provider: 'qradar' }) // cannot change provider or invalid value
      .expect(400);

    expect(res.body).toHaveProperty('error');
  });

  it('should return 500 on database error during update', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [mockSiemConfig],
      rowCount: 1,
    });
    (mockDb.query as jest.Mock).mockRejectedValueOnce(new Error('Update failed'));

    const res = await request(app)
      .put('/api/enterprise/siem/configs/config-uuid-1')
      .set('Authorization', 'Bearer valid-admin-token')
      .send({ enabled: false })
      .expect(500);

    expect(res.body).toHaveProperty('error');
  });
});

describe('SIEM Router - DELETE /api/enterprise/siem/configs/:id (Soft Delete)', () => {
  it('should soft-delete a SIEM config (set deleted_at)', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [mockSiemConfig],
      rowCount: 1,
    });
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [{ ...mockSiemConfig, deleted_at: new Date() }],
      rowCount: 1,
    });

    const res = await request(app)
      .delete('/api/enterprise/siem/configs/config-uuid-1')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(200);

    expect(res.body).toHaveProperty('message');

    // Verify soft delete - should set deleted_at, not DELETE row
    const deleteQuery = (mockDb.query as jest.Mock).mock.calls.find((call: any[]) =>
      call[0].toString().toLowerCase().includes('deleted_at')
    );
    expect(deleteQuery).toBeDefined();
    expect(deleteQuery![0]).not.toMatch(/^DELETE FROM/i);
  });

  it('should return 404 when config not found', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [],
      rowCount: 0,
    });

    const res = await request(app)
      .delete('/api/enterprise/siem/configs/nonexistent')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(404);

    expect(res.body).toHaveProperty('error');
  });

  it('should return 404 when config belongs to different org', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [],
      rowCount: 0,
    });

    const res = await request(app)
      .delete('/api/enterprise/siem/configs/other-org-config')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(404);

    expect(res.body).toHaveProperty('error');
  });

  it('should return 500 on database error during delete', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [mockSiemConfig],
      rowCount: 1,
    });
    (mockDb.query as jest.Mock).mockRejectedValueOnce(new Error('Delete failed'));

    const res = await request(app)
      .delete('/api/enterprise/siem/configs/config-uuid-1')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(500);

    expect(res.body).toHaveProperty('error');
  });
});

describe('SIEM Router - POST /api/enterprise/siem/configs/:id/test (Connection Test)', () => {
  it('should test Splunk connection and return success result', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [mockSiemConfig],
      rowCount: 1,
    });

    const res = await request(app)
      .post('/api/enterprise/siem/configs/config-uuid-1/test')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(200);

    expect(res.body).toHaveProperty('result');
    expect(res.body.result.success).toBe(true);
    expect(res.body.result).toHaveProperty('latencyMs');
    expect(typeof res.body.result.latencyMs).toBe('number');
  });

  it('should test Sentinel connection and return success result', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [mockSentinelConfig],
      rowCount: 1,
    });

    const res = await request(app)
      .post('/api/enterprise/siem/configs/config-uuid-2/test')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(200);

    expect(res.body).toHaveProperty('result');
    expect(res.body.result.success).toBe(true);
  });

  it('should decrypt credentials before testing connection', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [mockSiemConfig],
      rowCount: 1,
    });

    await request(app)
      .post('/api/enterprise/siem/configs/config-uuid-1/test')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(200);

    expect(decrypt).toHaveBeenCalledWith(
      mockSiemConfig.credentials_enc,
      expect.any(String)
    );
  });

  it('should return test failure result when connection fails', async () => {
    const { SplunkAdapter } = require('../../../services/integrations/splunk.adapter');
    SplunkAdapter.mockImplementationOnce(() => ({
      testConnection: jest.fn().mockResolvedValue({
        success: false,
        latencyMs: 0,
        error: 'Connection refused',
      }),
    }));

    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [mockSiemConfig],
      rowCount: 1,
    });

    const res = await request(app)
      .post('/api/enterprise/siem/configs/config-uuid-1/test')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(200);

    expect(res.body.result.success).toBe(false);
    expect(res.body.result).toHaveProperty('error');
  });

  it('should return 404 when config not found', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [],
      rowCount: 0,
    });

    const res = await request(app)
      .post('/api/enterprise/siem/configs/nonexistent/test')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(404);

    expect(res.body).toHaveProperty('error');
  });

  it('should return 500 when adapter throws an unexpected error', async () => {
    const { SplunkAdapter } = require('../../../services/integrations/splunk.adapter');
    SplunkAdapter.mockImplementationOnce(() => ({
      testConnection: jest.fn().mockRejectedValue(new Error('Unexpected adapter error')),
    }));

    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [mockSiemConfig],
      rowCount: 1,
    });

    const res = await request(app)
      .post('/api/enterprise/siem/configs/config-uuid-1/test')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(500);

    expect(res.body).toHaveProperty('error');
  });
});

describe('SIEM Router - GET /api/enterprise/siem/queue', () => {
  const mockQueueEvents = [
    {
      id: 'event-uuid-1',
      siem_config_id: 'config-uuid-1',
      event_type: 'anomaly_alert',
      payload: { alertId: 'alert-1', severity: 'high' },
      status: 'pending',
      attempts: 0,
      last_error: null,
      created_at: new Date('2024-01-01T00:00:00Z'),
      sent_at: null,
      next_retry_at: new Date('2024-01-01T00:00:00Z'),
    },
    {
      id: 'event-uuid-2',
      siem_config_id: 'config-uuid-1',
      event_type: 'audit_log',
      payload: { action: 'login', userId: 'u1' },
      status: 'sent',
      attempts: 1,
      last_error: null,
      created_at: new Date('2024-01-01T00:01:00Z'),
      sent_at: new Date('2024-01-01T00:01:05Z'),
      next_retry_at: new Date('2024-01-01T00:01:00Z'),
    },
    {
      id: 'event-uuid-3',
      siem_config_id: 'config-uuid-1',
      event_type: 'anomaly_alert',
      payload: { alertId: 'alert-2', severity: 'low' },
      status: 'failed',
      attempts: 3,
      last_error: 'Connection timeout',
      created_at: new Date('2024-01-01T00:02:00Z'),
      sent_at: null,
      next_retry_at: new Date('2024-01-01T00:10:00Z'),
    },
  ];

  it('should return queue events for the org', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: mockQueueEvents,
      rowCount: 3,
    });

    const res = await request(app)
      .get('/api/enterprise/siem/queue')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(200);

    expect(res.body).toHaveProperty('events');
    expect(res.body.events).toHaveLength(3);
  });

  it('should return 401 without auth', async () => {
    await request(app)
      .get('/api/enterprise/siem/queue')
      .expect(401);
  });

  it('should return 403 for non-admin', async () => {
    await request(app)
      .get('/api/enterprise/siem/queue')
      .set('Authorization', 'Bearer valid-user-token')
      .expect(403);
  });

  it('should support status filter query param', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [mockQueueEvents[2]], // only failed
      rowCount: 1,
    });

    const res = await request(app)
      .get('/api/enterprise/siem/queue?status=failed')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(200);

    expect(res.body.events).toHaveLength(1);
    expect(res.body.events[0].status).toBe('failed');

    const queryCall = (mockDb.query as jest.Mock).mock.calls[0];
    const queryText = queryCall[0];
    expect(queryText).toMatch(/status/i);
  });

  it('should support configId filter query param', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: mockQueueEvents.filter(e => e.siem_config_id === 'config-uuid-1'),
      rowCount: 3,
    });

    const res = await request(app)
      .get('/api/enterprise/siem/queue?configId=config-uuid-1')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(200);

    expect(res.body).toHaveProperty('events');

    const queryCall = (mockDb.query as jest.Mock).mock.calls[0];
    const queryParams = queryCall[1];
    expect(queryParams).toContain('config-uuid-1');
  });

  it('should return 400 for invalid status filter', async () => {
    const res = await request(app)
      .get('/api/enterprise/siem/queue?status=invalid-status')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(400);

    expect(res.body).toHaveProperty('error');
  });

  it('should return events with camelCase fields', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [mockQueueEvents[0]],
      rowCount: 1,
    });

    const res = await request(app)
      .get('/api/enterprise/siem/queue')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(200);

    const event = res.body.events[0];
    expect(event).toHaveProperty('id');
    expect(event).toHaveProperty('siemConfigId');
    expect(event).toHaveProperty('eventType');
    expect(event).toHaveProperty('status');
    expect(event).toHaveProperty('attempts');
    expect(event).toHaveProperty('createdAt');
  });
});

describe('SIEM Router - Response format consistency', () => {
  it('should always return ISO string dates, not Date objects', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [mockSiemConfig],
      rowCount: 1,
    });

    const res = await request(app)
      .get('/api/enterprise/siem/configs')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(200);

    const config = res.body.configs[0];
    expect(typeof config.createdAt).toBe('string');
    expect(typeof config.updatedAt).toBe('string');
    // Verify it's a valid ISO date string
    expect(new Date(config.createdAt).toISOString()).toBe(config.createdAt);
  });

  it('should return consistent error format', async () => {
    (mockDb.query as jest.Mock).mockRejectedValueOnce(new Error('DB error'));

    const res = await request(app)
      .get('/api/enterprise/siem/configs')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(500);

    expect(res.body).toHaveProperty('error');
    expect(typeof res.body.error).toBe('string');
  });

  it('should never leak encryption keys in responses', async () => {
    (mockDb.query as jest.Mock).mockResolvedValueOnce({
      rows: [mockSiemConfig],
      rowCount: 1,
    });

    const res = await request(app)
      .get('/api/enterprise/siem/configs')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(200);

    const responseBody = JSON.stringify(res.body);
    expect(responseBody).not.toContain('test-siem-key');
    expect(responseBody).not.toContain('test-encryption-key');
    expect(responseBody).not.toContain('ENCRYPTION_KEY');
    expect(responseBody