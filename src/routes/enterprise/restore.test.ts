import request from 'supertest';
import express, { Router, Request, Response, NextFunction } from 'express';

// Mock all dependencies before importing the route
jest.mock('../../services/restoreService');
jest.mock('../../services/backupService');
jest.mock('../../services/profileService');
jest.mock('../../adapters/claudeAdapter');
jest.mock('../../adapters/geminiAdapter');
jest.mock('../../middleware/auth');
jest.mock('../../middleware/enterpriseAuth');

import {
  executeRestore,
  dryRunRestore,
  getRestoreLogs,
} from '../../services/restoreService';
import { requireAuth, requireAdminRole } from '../../middleware/auth';
import { requireOrgAdmin, assertSameOrg } from '../../middleware/enterpriseAuth';

const mockedExecuteRestore = executeRestore as jest.MockedFunction<typeof executeRestore>;
const mockedDryRunRestore = dryRunRestore as jest.MockedFunction<typeof dryRunRestore>;
const mockedGetRestoreLogs = getRestoreLogs as jest.MockedFunction<typeof getRestoreLogs>;
const mockedRequireAuth = requireAuth as jest.MockedFunction<typeof requireAuth>;
const mockedRequireOrgAdmin = requireOrgAdmin as jest.MockedFunction<typeof requireOrgAdmin>;
const mockedAssertSameOrg = assertSameOrg as jest.MockedFunction<typeof assertSameOrg>;

// Helper to build the Express app for testing
function buildApp(overrideUserId?: string, makeAdminFail?: boolean) {
  const app = express();
  app.use(express.json());

  // Mock requireAuth to attach a user to the request
  mockedRequireAuth.mockImplementation((req: Request, res: Response, next: NextFunction) => {
    (req as any).user = { id: overrideUserId ?? 'admin-user-id-123' };
    next();
  });

  // Mock requireOrgAdmin
  if (makeAdminFail) {
    mockedRequireOrgAdmin.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      res.status(403).json({ error: 'Forbidden: org admin required' });
    });
  } else {
    mockedRequireOrgAdmin.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      next();
    });
  }

  // Dynamically import the router
  // We need to re-require the router with mocked dependencies
  const restoreRouter = require('./restore').default;

  app.use('/api/enterprise/employees/:userId', restoreRouter);

  return app;
}

const VALID_SNAPSHOT_ID = 'b1e2c3d4-e5f6-7890-abcd-ef1234567890';
const EMPLOYEE_USER_ID = 'employee-user-id-456';
const ADMIN_USER_ID = 'admin-user-id-123';

const mockRestoreJobResult = {
  restoreLogId: 'log-id-abc-123',
  employeeId: EMPLOYEE_USER_ID,
  snapshotId: VALID_SNAPSHOT_ID,
  preRestoreVersionId: 'pre-restore-version-id-789',
  propagationResults: [
    {
      connectedModelId: 'model-id-1',
      provider: 'claude',
      status: 'success',
    },
  ],
  status: 'success' as const,
  restoredAt: new Date().toISOString(),
};

const mockDryRunResult = {
  employeeId: EMPLOYEE_USER_ID,
  snapshotId: VALID_SNAPSHOT_ID,
  snapshotCreatedAt: new Date().toISOString(),
  activeProfileUpdatedAt: new Date().toISOString(),
  connectedModelCount: 2,
  valid: true,
  validationErrors: [],
};

const mockRestoreLogEntries = [
  {
    id: 'log-entry-1',
    adminId: ADMIN_USER_ID,
    employeeId: EMPLOYEE_USER_ID,
    snapshotId: VALID_SNAPSHOT_ID,
    preRestoreVersionId: 'pre-restore-version-id-789',
    propagationResults: [
      { connectedModelId: 'model-id-1', provider: 'claude', status: 'success' },
    ],
    status: 'success' as const,
    createdAt: new Date().toISOString(),
  },
];

describe('POST /api/enterprise/employees/:userId/restore', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.resetModules();
  });

  // Scenario 1: Valid restore request → 200, status: 'success', restoreLogId present
  it('scenario 1: valid restore request returns 200 with success status and restoreLogId', async () => {
    mockedRequireAuth.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      (req as any).user = { id: ADMIN_USER_ID };
      next();
    });
    mockedRequireOrgAdmin.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      next();
    });
    mockedAssertSameOrg.mockResolvedValue(undefined);
    mockedExecuteRestore.mockResolvedValue(mockRestoreJobResult);

    const restoreRouter = require('./restore').default;
    const app = express();
    app.use(express.json());
    app.use('/api/enterprise/employees/:userId', restoreRouter);

    const response = await request(app)
      .post(`/api/enterprise/employees/${EMPLOYEE_USER_ID}/restore`)
      .send({ snapshotId: VALID_SNAPSHOT_ID })
      .expect(200);

    expect(response.body).toHaveProperty('restoreLogId');
    expect(response.body.restoreLogId).toBe('log-id-abc-123');
    expect(response.body.status).toBe('success');
    expect(response.body.employeeId).toBe(EMPLOYEE_USER_ID);
    expect(response.body.snapshotId).toBe(VALID_SNAPSHOT_ID);
    expect(mockedExecuteRestore).toHaveBeenCalledWith(
      ADMIN_USER_ID,
      EMPLOYEE_USER_ID,
      VALID_SNAPSHOT_ID
    );
  });

  // Scenario 2: dryRun: true → 200, DryRunResult, no DB writes
  it('scenario 2: dryRun=true returns 200 with DryRunResult and does not call executeRestore', async () => {
    mockedRequireAuth.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      (req as any).user = { id: ADMIN_USER_ID };
      next();
    });
    mockedRequireOrgAdmin.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      next();
    });
    mockedAssertSameOrg.mockResolvedValue(undefined);
    mockedDryRunRestore.mockResolvedValue(mockDryRunResult);

    const restoreRouter = require('./restore').default;
    const app = express();
    app.use(express.json());
    app.use('/api/enterprise/employees/:userId', restoreRouter);

    const response = await request(app)
      .post(`/api/enterprise/employees/${EMPLOYEE_USER_ID}/restore`)
      .send({ snapshotId: VALID_SNAPSHOT_ID, dryRun: true })
      .expect(200);

    expect(response.body).toHaveProperty('valid', true);
    expect(response.body).toHaveProperty('connectedModelCount', 2);
    expect(response.body).toHaveProperty('validationErrors');
    expect(response.body.validationErrors).toHaveLength(0);
    expect(response.body.employeeId).toBe(EMPLOYEE_USER_ID);
    expect(response.body.snapshotId).toBe(VALID_SNAPSHOT_ID);
    expect(mockedExecuteRestore).not.toHaveBeenCalled();
    expect(mockedDryRunRestore).toHaveBeenCalledWith(EMPLOYEE_USER_ID, VALID_SNAPSHOT_ID);
  });

  // Scenario 3: Missing snapshotId → 400
  it('scenario 3: missing snapshotId returns 400 with error', async () => {
    mockedRequireAuth.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      (req as any).user = { id: ADMIN_USER_ID };
      next();
    });
    mockedRequireOrgAdmin.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      next();
    });

    const restoreRouter = require('./restore').default;
    const app = express();
    app.use(express.json());
    app.use('/api/enterprise/employees/:userId', restoreRouter);

    const response = await request(app)
      .post(`/api/enterprise/employees/${EMPLOYEE_USER_ID}/restore`)
      .send({})
      .expect(400);

    expect(response.body).toHaveProperty('error');
    expect(mockedExecuteRestore).not.toHaveBeenCalled();
    expect(mockedDryRunRestore).not.toHaveBeenCalled();
  });

  // Scenario 3b: Invalid UUID format for snapshotId → 400
  it('scenario 3b: invalid snapshotId format returns 400 with error', async () => {
    mockedRequireAuth.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      (req as any).user = { id: ADMIN_USER_ID };
      next();
    });
    mockedRequireOrgAdmin.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      next();
    });

    const restoreRouter = require('./restore').default;
    const app = express();
    app.use(express.json());
    app.use('/api/enterprise/employees/:userId', restoreRouter);

    const response = await request(app)
      .post(`/api/enterprise/employees/${EMPLOYEE_USER_ID}/restore`)
      .send({ snapshotId: 'not-a-valid-uuid' })
      .expect(400);

    expect(response.body).toHaveProperty('error');
    expect(mockedExecuteRestore).not.toHaveBeenCalled();
  });

  // Scenario 4: Snapshot not found (service throws 404) → 404
  it('scenario 4: snapshot not found returns 404', async () => {
    mockedRequireAuth.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      (req as any).user = { id: ADMIN_USER_ID };
      next();
    });
    mockedRequireOrgAdmin.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      next();
    });
    mockedAssertSameOrg.mockResolvedValue(undefined);

    const notFoundError = new Error('Snapshot not found');
    (notFoundError as any).status = 404;
    mockedExecuteRestore.mockRejectedValue(notFoundError);

    const restoreRouter = require('./restore').default;
    const app = express();
    app.use(express.json());
    app.use('/api/enterprise/employees/:userId', restoreRouter);

    const response = await request(app)
      .post(`/api/enterprise/employees/${EMPLOYEE_USER_ID}/restore`)
      .send({ snapshotId: VALID_SNAPSHOT_ID })
      .expect(404);

    expect(response.body).toHaveProperty('error');
    expect(response.body.error).toContain('not found');
  });

  // Scenario 5: Snapshot belongs to different user (403) → 403
  it('scenario 5: snapshot belongs to different user returns 403', async () => {
    mockedRequireAuth.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      (req as any).user = { id: ADMIN_USER_ID };
      next();
    });
    mockedRequireOrgAdmin.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      next();
    });
    mockedAssertSameOrg.mockResolvedValue(undefined);

    const forbiddenError = new Error('Snapshot does not belong to this user');
    (forbiddenError as any).status = 403;
    mockedExecuteRestore.mockRejectedValue(forbiddenError);

    const restoreRouter = require('./restore').default;
    const app = express();
    app.use(express.json());
    app.use('/api/enterprise/employees/:userId', restoreRouter);

    const response = await request(app)
      .post(`/api/enterprise/employees/${EMPLOYEE_USER_ID}/restore`)
      .send({ snapshotId: VALID_SNAPSHOT_ID })
      .expect(403);

    expect(response.body).toHaveProperty('error');
  });

  // Scenario 6: All propagations fail → status: 'failed' → 422
  it('scenario 6: all propagations fail returns 422 with failed status', async () => {
    mockedRequireAuth.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      (req as any).user = { id: ADMIN_USER_ID };
      next();
    });
    mockedRequireOrgAdmin.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      next();
    });
    mockedAssertSameOrg.mockResolvedValue(undefined);

    const failedResult = {
      ...mockRestoreJobResult,
      propagationResults: [
        {
          connectedModelId: 'model-id-1',
          provider: 'claude',
          status: 'failed' as const,
          error: 'Connection refused',
        },
        {
          connectedModelId: 'model-id-2',
          provider: 'gemini',
          status: 'failed' as const,
          error: 'Timeout',
        },
      ],
      status: 'failed' as const,
    };

    mockedExecuteRestore.mockResolvedValue(failedResult);

    const restoreRouter = require('./restore').default;
    const app = express();
    app.use(express.json());
    app.use('/api/enterprise/employees/:userId', restoreRouter);

    const response = await request(app)
      .post(`/api/enterprise/employees/${EMPLOYEE_USER_ID}/restore`)
      .send({ snapshotId: VALID_SNAPSHOT_ID })
      .expect(422);

    expect(response.body.status).toBe('failed');
    expect(response.body).toHaveProperty('restoreLogId');
    expect(response.body.propagationResults).toHaveLength(2);
    expect(response.body.propagationResults.every((r: any) => r.status === 'failed')).toBe(true);
  });

  // Scenario 7: Non-admin user → 403 from middleware
  it('scenario 7: non-admin user receives 403 from middleware', async () => {
    mockedRequireAuth.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      (req as any).user = { id: 'regular-user-id' };
      next();
    });
    mockedRequireOrgAdmin.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      res.status(403).json({ error: 'Forbidden: org admin required' });
    });

    const restoreRouter = require('./restore').default;
    const app = express();
    app.use(express.json());
    app.use('/api/enterprise/employees/:userId', restoreRouter);

    const response = await request(app)
      .post(`/api/enterprise/employees/${EMPLOYEE_USER_ID}/restore`)
      .send({ snapshotId: VALID_SNAPSHOT_ID })
      .expect(403);

    expect(response.body).toHaveProperty('error');
    expect(mockedExecuteRestore).not.toHaveBeenCalled();
  });

  // Scenario 9: Profile overwrite fails → status: 'failed', log written → 422
  it('scenario 9: profile overwrite fails returns 422 with failed status and log entry', async () => {
    mockedRequireAuth.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      (req as any).user = { id: ADMIN_USER_ID };
      next();
    });
    mockedRequireOrgAdmin.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      next();
    });
    mockedAssertSameOrg.mockResolvedValue(undefined);

    const overwriteFailedResult = {
      ...mockRestoreJobResult,
      propagationResults: [],
      status: 'failed' as const,
      errorMessage: 'Failed to overwrite active profile: DB constraint violation',
    };

    mockedExecuteRestore.mockResolvedValue(overwriteFailedResult);

    const restoreRouter = require('./restore').default;
    const app = express();
    app.use(express.json());
    app.use('/api/enterprise/employees/:userId', restoreRouter);

    const response = await request(app)
      .post(`/api/enterprise/employees/${EMPLOYEE_USER_ID}/restore`)
      .send({ snapshotId: VALID_SNAPSHOT_ID })
      .expect(422);

    expect(response.body.status).toBe('failed');
    expect(response.body).toHaveProperty('restoreLogId');
    expect(response.body.propagationResults).toHaveLength(0);
  });

  // Scenario 10: Partial propagation (1 of 2 fails) → 200, status: 'partial'
  it('scenario 10: partial propagation (1 of 2 fails) returns 200 with partial status', async () => {
    mockedRequireAuth.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      (req as any).user = { id: ADMIN_USER_ID };
      next();
    });
    mockedRequireOrgAdmin.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      next();
    });
    mockedAssertSameOrg.mockResolvedValue(undefined);

    const partialResult = {
      ...mockRestoreJobResult,
      propagationResults: [
        {
          connectedModelId: 'model-id-1',
          provider: 'claude',
          status: 'success' as const,
        },
        {
          connectedModelId: 'model-id-2',
          provider: 'gemini',
          status: 'failed' as const,
          error: 'Gemini API unavailable',
        },
      ],
      status: 'partial' as const,
    };

    mockedExecuteRestore.mockResolvedValue(partialResult);

    const restoreRouter = require('./restore').default;
    const app = express();
    app.use(express.json());
    app.use('/api/enterprise/employees/:userId', restoreRouter);

    const response = await request(app)
      .post(`/api/enterprise/employees/${EMPLOYEE_USER_ID}/restore`)
      .send({ snapshotId: VALID_SNAPSHOT_ID })
      .expect(200);

    expect(response.body.status).toBe('partial');
    expect(response.body).toHaveProperty('restoreLogId');
    expect(response.body.propagationResults).toHaveLength(2);
    const successResults = response.body.propagationResults.filter((r: any) => r.status === 'success');
    const failedResults = response.body.propagationResults.filter((r: any) => r.status === 'failed');
    expect(successResults).toHaveLength(1);
    expect(failedResults).toHaveLength(1);
  });

  // Unhandled error → 500
  it('unhandled error returns 500', async () => {
    mockedRequireAuth.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      (req as any).user = { id: ADMIN_USER_ID };
      next();
    });
    mockedRequireOrgAdmin.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      next();
    });
    mockedAssertSameOrg.mockResolvedValue(undefined);

    const unexpectedError = new Error('Unexpected database crash');
    mockedExecuteRestore.mockRejectedValue(unexpectedError);

    const restoreRouter = require('./restore').default;
    const app = express();
    app.use(express.json());
    app.use('/api/enterprise/employees/:userId', restoreRouter);

    const response = await request(app)
      .post(`/api/enterprise/employees/${EMPLOYEE_USER_ID}/restore`)
      .send({ snapshotId: VALID_SNAPSHOT_ID })
      .expect(500);

    expect(response.body).toHaveProperty('error', 'Internal server error');
  });
});

describe('GET /api/enterprise/employees/:userId/restore/logs', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.resetModules();
  });

  // Scenario 8: GET logs returns paginated results → 200, {entries, total}
  it('scenario 8: returns paginated restore log entries with 200', async () => {
    mockedRequireAuth.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      (req as any).user = { id: ADMIN_USER_ID };
      next();
    });
    mockedRequireOrgAdmin.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      next();
    });

    mockedGetRestoreLogs.mockResolvedValue({
      entries: mockRestoreLogEntries,
      total: 1,
    });

    const restoreRouter = require('./restore').default;
    const app = express();
    app.use(express.json());
    app.use('/api/enterprise/employees/:userId', restoreRouter);

    const response = await request(app)
      .get(`/api/enterprise/employees/${EMPLOYEE_USER_ID}/restore/logs`)
      .query({ page: 1, pageSize: 20 })
      .expect(200);

    expect(response.body).toHaveProperty('entries');
    expect(response.body).toHaveProperty('total', 1);
    expect(response.body.entries).toHaveLength(1);
    expect(response.body.entries[0]).toHaveProperty('id', 'log-entry-1');
    expect(response.body.entries[0]).toHaveProperty('status', 'success');
    expect(response.body.entries[0]).toHaveProperty('employeeId', EMPLOYEE_USER_ID);
    expect(mockedGetRestoreLogs).toHaveBeenCalledWith(EMPLOYEE_USER_ID, 1, 20);
  });

  it('scenario 8b: uses default pagination when no query params provided', async () => {
    mockedRequireAuth.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      (req as any).user = { id: ADMIN_USER_ID };
      next();
    });
    mockedRequireOrgAdmin.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      next();
    });

    mockedGetRestoreLogs.mockResolvedValue({
      entries: mockRestoreLogEntries,
      total: 1,
    });

    const restoreRouter = require('./restore').default;
    const app = express();
    app.use(express.json());
    app.use('/api/enterprise/employees/:userId', restoreRouter);

    const response = await request(app)
      .get(`/api/enterprise/employees/${EMPLOYEE_USER_ID}/restore/logs`)
      .expect(200);

    expect(response.body).toHaveProperty('entries');
    expect(response.body).toHaveProperty('total');
    expect(mockedGetRestoreLogs).toHaveBeenCalledWith(EMPLOYEE_USER_ID, 1, 20);
  });

  it('scenario 8c: non-admin cannot access restore logs', async () => {
    mockedRequireAuth.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      (req as any).user = { id: 'regular-user-id' };
      next();
    });
    mockedRequireOrgAdmin.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      res.status(403).json({ error: 'Forbidden: org admin required' });
    });

    const restoreRouter = require('./restore').default;
    const app = express();
    app.use(express.json());
    app.use('/api/enterprise/employees/:userId', restoreRouter);

    const response = await request(app)
      .get(`/api/enterprise/employees/${EMPLOYEE_USER_ID}/restore/logs`)
      .expect(403);

    expect(response.body).toHaveProperty('error');
    expect(mockedGetRestoreLogs).not.toHaveBeenCalled();
  });

  it('scenario 8d: returns empty entries when no logs exist', async () => {
    mockedRequireAuth.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      (req as any).user = { id: ADMIN_USER_ID };
      next();
    });
    mockedRequireOrgAdmin.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      next();
    });

    mockedGetRestoreLogs.mockResolvedValue({
      entries: [],
      total: 0,
    });

    const restoreRouter = require('./restore').default;
    const app = express();
    app.use(express.json());
    app.use('/api/enterprise/employees/:userId', restoreRouter);

    const response = await request(app)
      .get(`/api/enterprise/employees/${EMPLOYEE_USER_ID}/restore/logs`)
      .expect(200);

    expect(response.body).toHaveProperty('entries');
    expect(response.body.entries).toHaveLength(0);
    expect(response.body.total).toBe(0);
  });

  it('handles getRestoreLogs error with 500', async () => {
    mockedRequireAuth.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      (req as any).user = { id: ADMIN_USER_ID };
      next();
    });
    mockedRequireOrgAdmin.mockImplementation((req: Request, res: Response, next: NextFunction) => {
      next();
    });

    mockedGetRestoreLogs.mockRejectedValue(new Error('DB connection failed'));

    const restoreRouter = require('./restore').default;
    const app = express();
    app.use(express.json());
    app.use('/api/enterprise/employees/:userId', restoreRouter);

    const response = await request(app)
      .get(`/api/enterprise/employees/${EMPLOYEE_USER_ID}/restore/logs`)
      .expect(500);

    expect(response.body).toHaveProperty('error', 'Internal server error');
  });
});