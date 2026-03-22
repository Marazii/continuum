import request from 'supertest';
import express, { Application } from 'express';
import migrationsRouter from '../migrations.router';
import * as migrationService from '../../services/migration/migration.service';

// Mock the migration service
jest.mock('../../services/migration/migration.service');

// Mock auth middleware to simplify testing
jest.mock('../../middleware/auth.middleware', () => ({
  authMiddleware: (req: any, res: any, next: any) => {
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    req.user = { id: 'test-user-id', email: 'test@example.com' };
    next();
  },
}));

const mockedMigrationService = migrationService as jest.Mocked<typeof migrationService>;

function buildApp(): Application {
  const app = express();
  app.use(express.json());

  // Apply inline auth middleware for test
  app.use('/api/migrations', (req: any, res: any, next: any) => {
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    req.user = { id: 'test-user-id', email: 'test@example.com' };
    next();
  });

  app.use('/api/migrations', migrationsRouter);
  return app;
}

const VALID_TOKEN = 'Bearer valid-jwt-token';

const mockJob: migrationService.MigrationJob = {
  id: 'job-uuid-1234',
  userId: 'test-user-id',
  sourceModel: 'chatgpt',
  targetModel: 'claude',
  status: 'pending',
  lmefProfileId: null,
  errorMessage: null,
  metadata: {},
  createdAt: new Date('2024-01-01T00:00:00.000Z'),
  updatedAt: new Date('2024-01-01T00:00:00.000Z'),
  completedAt: null,
};

const mockCompletedJob: migrationService.MigrationJob = {
  ...mockJob,
  status: 'completed',
  lmefProfileId: 'profile-uuid-5678',
  metadata: {
    messagesProcessed: 42,
    extractionDurationMs: 1200,
    injectionDurationMs: 800,
    lmefVersion: '1.0',
    successRate: 1.0,
    stagesCompleted: ['extracting', 'packaging', 'injecting'],
  },
  completedAt: new Date('2024-01-01T00:05:00.000Z'),
};

describe('POST /api/migrations', () => {
  let app: Application;

  beforeEach(() => {
    app = buildApp();
    jest.clearAllMocks();
  });

  it('returns 202 with job_id when conversations_json provided', async () => {
    mockedMigrationService.createMigrationJob.mockResolvedValueOnce(mockJob);
    mockedMigrationService.runMigrationJob.mockResolvedValueOnce({
      job: mockCompletedJob,
    });

    const response = await request(app)
      .post('/api/migrations')
      .set('Authorization', VALID_TOKEN)
      .send({
        conversations_json: { conversations: [{ id: '1', messages: [] }] },
        claude_project_id: 'claude-proj-abc',
      });

    expect(response.status).toBe(202);
    expect(response.body).toHaveProperty('job_id', 'job-uuid-1234');
    expect(response.body).toHaveProperty('status', 'pending');
    expect(response.body).toHaveProperty('created_at');
    expect(mockedMigrationService.createMigrationJob).toHaveBeenCalledTimes(1);
    expect(mockedMigrationService.createMigrationJob).toHaveBeenCalledWith({
      userId: 'test-user-id',
      conversationsJson: { conversations: [{ id: '1', messages: [] }] },
      claudeProjectId: 'claude-proj-abc',
    });
  });

  it('returns 202 without claude_project_id when only conversations_json provided', async () => {
    mockedMigrationService.createMigrationJob.mockResolvedValueOnce(mockJob);
    mockedMigrationService.runMigrationJob.mockResolvedValueOnce({
      job: mockCompletedJob,
    });

    const response = await request(app)
      .post('/api/migrations')
      .set('Authorization', VALID_TOKEN)
      .send({
        conversations_json: { conversations: [] },
      });

    expect(response.status).toBe(202);
    expect(response.body).toHaveProperty('job_id', 'job-uuid-1234');
    expect(response.body).toHaveProperty('status', 'pending');
    expect(mockedMigrationService.createMigrationJob).toHaveBeenCalledWith({
      userId: 'test-user-id',
      conversationsJson: { conversations: [] },
      claudeProjectId: undefined,
    });
  });

  it('returns 400 when conversations_json missing', async () => {
    const response = await request(app)
      .post('/api/migrations')
      .set('Authorization', VALID_TOKEN)
      .send({});

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error');
    expect(response.body.error).toMatch(/conversations_json/i);
    expect(mockedMigrationService.createMigrationJob).not.toHaveBeenCalled();
  });

  it('returns 400 when conversations_json is null', async () => {
    const response = await request(app)
      .post('/api/migrations')
      .set('Authorization', VALID_TOKEN)
      .send({ conversations_json: null });

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error');
    expect(mockedMigrationService.createMigrationJob).not.toHaveBeenCalled();
  });

  it('returns 401 when no auth token', async () => {
    const response = await request(app)
      .post('/api/migrations')
      .send({
        conversations_json: { conversations: [] },
      });

    expect(response.status).toBe(401);
    expect(response.body).toHaveProperty('error');
    expect(mockedMigrationService.createMigrationJob).not.toHaveBeenCalled();
  });

  it('returns 500 when createMigrationJob throws a DB error', async () => {
    mockedMigrationService.createMigrationJob.mockRejectedValueOnce(
      new Error('Database connection failed')
    );

    const response = await request(app)
      .post('/api/migrations')
      .set('Authorization', VALID_TOKEN)
      .send({
        conversations_json: { conversations: [] },
      });

    expect(response.status).toBe(500);
    expect(response.body).toHaveProperty('error');
  });

  it('kicks off runMigrationJob asynchronously after responding 202', async () => {
    let resolveRun!: (value: migrationService.MigrationResult) => void;
    const runPromise = new Promise<migrationService.MigrationResult>((resolve) => {
      resolveRun = resolve;
    });

    mockedMigrationService.createMigrationJob.mockResolvedValueOnce(mockJob);
    mockedMigrationService.runMigrationJob.mockReturnValueOnce(runPromise);

    const response = await request(app)
      .post('/api/migrations')
      .set('Authorization', VALID_TOKEN)
      .send({ conversations_json: { conversations: [] } });

    // Should respond immediately with 202 without waiting for run to complete
    expect(response.status).toBe(202);
    expect(mockedMigrationService.runMigrationJob).toHaveBeenCalledWith('job-uuid-1234');

    // Resolve the run promise after the response
    resolveRun({ job: mockCompletedJob });
    await runPromise;
  });
});

describe('GET /api/migrations', () => {
  let app: Application;

  beforeEach(() => {
    app = buildApp();
    jest.clearAllMocks();
  });

  it('returns list of jobs for authenticated user', async () => {
    const mockListResult = {
      jobs: [mockJob, { ...mockJob, id: 'job-uuid-5678' }],
      total: 2,
    };

    mockedMigrationService.listMigrationJobs.mockResolvedValueOnce(mockListResult);

    const response = await request(app)
      .get('/api/migrations')
      .set('Authorization', VALID_TOKEN);

    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('jobs');
    expect(response.body).toHaveProperty('total', 2);
    expect(response.body).toHaveProperty('limit');
    expect(response.body).toHaveProperty('offset');
    expect(response.body.jobs).toHaveLength(2);
    expect(mockedMigrationService.listMigrationJobs).toHaveBeenCalledWith(
      'test-user-id',
      expect.any(Number),
      expect.any(Number)
    );
  });

  it('returns 401 when no auth token', async () => {
    const response = await request(app).get('/api/migrations');

    expect(response.status).toBe(401);
    expect(response.body).toHaveProperty('error');
    expect(mockedMigrationService.listMigrationJobs).not.toHaveBeenCalled();
  });

  it('respects limit and offset query parameters', async () => {
    const mockListResult = {
      jobs: [mockJob],
      total: 10,
    };

    mockedMigrationService.listMigrationJobs.mockResolvedValueOnce(mockListResult);

    const response = await request(app)
      .get('/api/migrations?limit=5&offset=5')
      .set('Authorization', VALID_TOKEN);

    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('limit', 5);
    expect(response.body).toHaveProperty('offset', 5);
    expect(mockedMigrationService.listMigrationJobs).toHaveBeenCalledWith(
      'test-user-id',
      5,
      5
    );
  });

  it('uses default limit and offset when not provided', async () => {
    mockedMigrationService.listMigrationJobs.mockResolvedValueOnce({
      jobs: [],
      total: 0,
    });

    const response = await request(app)
      .get('/api/migrations')
      .set('Authorization', VALID_TOKEN);

    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('limit', 20);
    expect(response.body).toHaveProperty('offset', 0);
  });

  it('returns 500 when listMigrationJobs throws', async () => {
    mockedMigrationService.listMigrationJobs.mockRejectedValueOnce(
      new Error('DB error')
    );

    const response = await request(app)
      .get('/api/migrations')
      .set('Authorization', VALID_TOKEN);

    expect(response.status).toBe(500);
    expect(response.body).toHaveProperty('error');
  });
});

describe('GET /api/migrations/:id/status', () => {
  let app: Application;

  beforeEach(() => {
    app = buildApp();
    jest.clearAllMocks();
  });

  it('returns job status for valid job', async () => {
    const mockStatus = {
      status: 'completed' as migrationService.MigrationStatus,
      metadata: {
        messagesProcessed: 42,
        extractionDurationMs: 1200,
        successRate: 1.0,
        stagesCompleted: ['extracting', 'packaging', 'injecting'] as migrationService.MigrationStatus[],
      },
      errorMessage: null,
    };

    mockedMigrationService.getMigrationStatus.mockResolvedValueOnce(mockStatus);
    mockedMigrationService.getMigrationJob.mockResolvedValueOnce(mockCompletedJob);

    const response = await request(app)
      .get('/api/migrations/job-uuid-1234/status')
      .set('Authorization', VALID_TOKEN);

    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('job_id', 'job-uuid-1234');
    expect(response.body).toHaveProperty('status', 'completed');
    expect(response.body).toHaveProperty('metadata');
    expect(response.body).toHaveProperty('error_message', null);
    expect(response.body).toHaveProperty('updated_at');
    expect(mockedMigrationService.getMigrationStatus).toHaveBeenCalledWith(
      'job-uuid-1234',
      'test-user-id'
    );
  });

  it('returns 404 for non-existent job', async () => {
    mockedMigrationService.getMigrationStatus.mockResolvedValueOnce(null as any);

    const response = await request(app)
      .get('/api/migrations/non-existent-id/status')
      .set('Authorization', VALID_TOKEN);

    expect(response.status).toBe(404);
    expect(response.body).toHaveProperty('error', 'Migration not found');
  });

  it('returns 401 when no auth token', async () => {
    const response = await request(app).get(
      '/api/migrations/job-uuid-1234/status'
    );

    expect(response.status).toBe(401);
    expect(response.body).toHaveProperty('error');
    expect(mockedMigrationService.getMigrationStatus).not.toHaveBeenCalled();
  });

  it('returns 500 when getMigrationStatus throws', async () => {
    mockedMigrationService.getMigrationStatus.mockRejectedValueOnce(
      new Error('DB error')
    );

    const response = await request(app)
      .get('/api/migrations/job-uuid-1234/status')
      .set('Authorization', VALID_TOKEN);

    expect(response.status).toBe(500);
    expect(response.body).toHaveProperty('error');
  });

  it('returns status with error_message when job has failed', async () => {
    const mockFailedStatus = {
      status: 'failed' as migrationService.MigrationStatus,
      metadata: {
        stagesCompleted: ['extracting'] as migrationService.MigrationStatus[],
      },
      errorMessage: 'Claude API rate limit exceeded',
    };

    mockedMigrationService.getMigrationStatus.mockResolvedValueOnce(mockFailedStatus);
    mockedMigrationService.getMigrationJob.mockResolvedValueOnce({
      ...mockJob,
      status: 'failed',
      errorMessage: 'Claude API rate limit exceeded',
    });

    const response = await request(app)
      .get('/api/migrations/job-uuid-1234/status')
      .set('Authorization', VALID_TOKEN);

    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('status', 'failed');
    expect(response.body).toHaveProperty(
      'error_message',
      'Claude API rate limit exceeded'
    );
  });
});

describe('GET /api/migrations/:id', () => {
  let app: Application;

  beforeEach(() => {
    app = buildApp();
    jest.clearAllMocks();
  });

  it('returns full job object for valid job', async () => {
    mockedMigrationService.getMigrationJob.mockResolvedValueOnce(mockCompletedJob);

    const response = await request(app)
      .get('/api/migrations/job-uuid-1234')
      .set('Authorization', VALID_TOKEN);

    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('id', 'job-uuid-1234');
    expect(response.body).toHaveProperty('userId', 'test-user-id');
    expect(response.body).toHaveProperty('status', 'completed');
    expect(response.body).toHaveProperty('sourceModel', 'chatgpt');
    expect(response.body).toHaveProperty('targetModel', 'claude');
    expect(mockedMigrationService.getMigrationJob).toHaveBeenCalledWith(
      'job-uuid-1234',
      'test-user-id'
    );
  });

  it('returns 404 for non-existent job', async () => {
    mockedMigrationService.getMigrationJob.mockResolvedValueOnce(null);

    const response = await request(app)
      .get('/api/migrations/non-existent-id')
      .set('Authorization', VALID_TOKEN);

    expect(response.status).toBe(404);
    expect(response.body).toHaveProperty('error', 'Migration not found');
  });

  it('returns 401 when no auth token', async () => {
    const response = await request(app).get('/api/migrations/job-uuid-1234');

    expect(response.status).toBe(401);
    expect(response.body).toHaveProperty('error');
    expect(mockedMigrationService.getMigrationJob).not.toHaveBeenCalled();
  });

  it('returns 500 when getMigrationJob throws', async () => {
    mockedMigrationService.getMigrationJob.mockRejectedValueOnce(
      new Error('DB error')
    );

    const response = await request(app)
      .get('/api/migrations/job-uuid-1234')
      .set('Authorization', VALID_TOKEN);

    expect(response.status).toBe(500);
    expect(response.body).toHaveProperty('error');
  });

  it('returns job with all metadata fields when completed', async () => {
    mockedMigrationService.getMigrationJob.mockResolvedValueOnce(mockCompletedJob);

    const response = await request(app)
      .get('/api/migrations/job-uuid-1234')
      .set('Authorization', VALID_TOKEN);

    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('lmefProfileId', 'profile-uuid-5678');
    expect(response.body).toHaveProperty('metadata');
    expect(response.body.metadata).toHaveProperty('messagesProcessed', 42);
    expect(response.body.metadata).toHaveProperty('successRate', 1.0);
    expect(response.body).toHaveProperty('completedAt');
  });

  it('does not return job belonging to a different user', async () => {
    // getMigrationJob enforces user ownership and returns null for other users
    mockedMigrationService.getMigrationJob.mockResolvedValueOnce(null);

    const response = await request(app)
      .get('/api/migrations/job-owned-by-other-user')
      .set('Authorization', VALID_TOKEN);

    expect(response.status).toBe(404);
    expect(response.body).toHaveProperty('error', 'Migration not found');
  });
});