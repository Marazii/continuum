import { buildTimeline } from '../services/timelineService';
import { TimelineEntry, MigrationRow, EditLogRow, LmefConsent } from '../types/timeline';

// Mock the db module
jest.mock('../db', () => ({
  query: jest.fn(),
}));

import { query } from '../db';

const mockQuery = query as jest.MockedFunction<typeof query>;

// Helper to create a migration row
function makeMigration(overrides: Partial<MigrationRow> = {}): MigrationRow {
  return {
    id: 'mig-uuid-001',
    source_model: 'GPT-4',
    target_model: 'Claude-3',
    status: 'pending',
    created_at: '2024-01-01T10:00:00.000Z',
    updated_at: '2024-01-01T10:00:00.000Z',
    persona_id: null,
    ...overrides,
  };
}

// Helper to create an edit log row
function makeEdit(overrides: Partial<EditLogRow> = {}): EditLogRow {
  return {
    action: 'edit',
    element_path: 'profile.name',
    element_id: 'elem-001',
    old_value: 'Old Name',
    new_value: 'New Name',
    timestamp: '2024-01-02T10:00:00.000Z',
    model_context: 'GPT-4',
    ...overrides,
  };
}

// Helper to create a consent block
function makeConsent(overrides: Partial<LmefConsent> = {}): LmefConsent {
  return {
    given_at: '2024-01-01T08:00:00.000Z',
    scope: ['read', 'write'],
    version: '1.0',
    ...overrides,
  };
}

// Helper to set up mock query responses
function setupMocks(
  migrations: MigrationRow[],
  privacyBlock: { user_edits_log?: EditLogRow[]; consent?: LmefConsent | null } | null
): void {
  mockQuery
    .mockResolvedValueOnce({ rows: migrations, rowCount: migrations.length } as any)
    .mockResolvedValueOnce({
      rows: privacyBlock !== null ? [{ privacy_block: privacyBlock }] : [],
      rowCount: privacyBlock !== null ? 1 : 0,
    } as any);
}

beforeEach(() => {
  jest.clearAllMocks();
});

// ─────────────────────────────────────────────────────────────────────────────
// describe('buildTimeline')
// ─────────────────────────────────────────────────────────────────────────────

describe('buildTimeline', () => {
  it('returns empty array for user with no migrations and no LMEF profile', async () => {
    setupMocks([], null);

    const result = await buildTimeline('user-001');

    expect(result).toEqual([]);
    expect(Array.isArray(result)).toBe(true);
  });

  it('returns migration_started entry for a pending migration', async () => {
    const migration = makeMigration({ status: 'pending' });
    setupMocks([migration], null);

    const result = await buildTimeline('user-001');

    expect(result).toHaveLength(1);
    const entry = result[0];
    expect(entry.action).toBe('migration_started');
    expect(entry.model).toBe('GPT-4 → Claude-3');
    expect(entry.element).toBeNull();
    expect(entry.timestamp).toBe('2024-01-01T10:00:00.000Z');
    expect(entry.id).toBe('migration_mig-uuid-001');
    expect(entry.metadata.source).toBe('migration_history');
    expect(entry.metadata.migration_id).toBe('mig-uuid-001');
    expect(entry.metadata.source_model).toBe('GPT-4');
    expect(entry.metadata.target_model).toBe('Claude-3');
  });

  it('returns both migration_started and migration_completed for a completed migration', async () => {
    const migration = makeMigration({
      status: 'completed',
      created_at: '2024-01-01T10:00:00.000Z',
      updated_at: '2024-01-01T11:00:00.000Z',
    });
    setupMocks([migration], null);

    const result = await buildTimeline('user-001');

    expect(result).toHaveLength(2);

    const startedEntry = result.find((e) => e.action === 'migration_started');
    expect(startedEntry).toBeDefined();
    expect(startedEntry!.timestamp).toBe('2024-01-01T10:00:00.000Z');
    expect(startedEntry!.id).toBe('migration_mig-uuid-001');

    const completedEntry = result.find((e) => e.action === 'migration_completed');
    expect(completedEntry).toBeDefined();
    expect(completedEntry!.timestamp).toBe('2024-01-01T11:00:00.000Z');
    expect(completedEntry!.id).toBe('migration_completed_mig-uuid-001');
    expect(completedEntry!.model).toBe('GPT-4 → Claude-3');
    expect(completedEntry!.element).toBeNull();
    expect(completedEntry!.metadata.status).toBe('completed');
  });

  it('returns only migration_started when status is failed but updated_at equals created_at', async () => {
    const migration = makeMigration({
      status: 'failed',
      created_at: '2024-01-01T10:00:00.000Z',
      updated_at: '2024-01-01T10:00:00.000Z',
    });
    setupMocks([migration], null);

    const result = await buildTimeline('user-001');

    expect(result).toHaveLength(1);
    expect(result[0].action).toBe('migration_started');
  });

  it('returns migration_failed entry when status is failed and updated_at differs', async () => {
    const migration = makeMigration({
      status: 'failed',
      created_at: '2024-01-01T10:00:00.000Z',
      updated_at: '2024-01-01T10:30:00.000Z',
    });
    setupMocks([migration], null);

    const result = await buildTimeline('user-001');

    expect(result).toHaveLength(2);

    const failedEntry = result.find((e) => e.action === 'migration_failed');
    expect(failedEntry).toBeDefined();
    expect(failedEntry!.timestamp).toBe('2024-01-01T10:30:00.000Z');
    expect(failedEntry!.id).toBe('migration_failed_mig-uuid-001');
  });

  it('returns context_edited entry from user_edits_log', async () => {
    const edit = makeEdit({ action: 'edit', timestamp: '2024-01-02T10:00:00.000Z' });
    setupMocks([], { user_edits_log: [edit], consent: null });

    const result = await buildTimeline('user-001');

    expect(result).toHaveLength(1);
    const entry = result[0];
    expect(entry.action).toBe('context_edited');
    expect(entry.model).toBe('GPT-4');
    expect(entry.element).toBe('profile.name');
    expect(entry.timestamp).toBe('2024-01-02T10:00:00.000Z');
    expect(entry.metadata.source).toBe('user_edits_log');
    expect(entry.metadata.element_path).toBe('profile.name');
  });

  it('returns context_deleted entry mapped from delete action', async () => {
    const edit = makeEdit({ action: 'delete', timestamp: '2024-01-02T12:00:00.000Z' });
    setupMocks([], { user_edits_log: [edit], consent: null });

    const result = await buildTimeline('user-001');

    expect(result).toHaveLength(1);
    expect(result[0].action).toBe('context_deleted');
  });

  it('returns context_redacted entry mapped from redact action', async () => {
    const edit = makeEdit({ action: 'redact', timestamp: '2024-01-02T13:00:00.000Z' });
    setupMocks([], { user_edits_log: [edit], consent: null });

    const result = await buildTimeline('user-001');

    expect(result).toHaveLength(1);
    expect(result[0].action).toBe('context_redacted');
  });

  it('falls back to context_edited for unknown edit action', async () => {
    const edit = makeEdit({ action: 'unknown_action', timestamp: '2024-01-02T14:00:00.000Z' });
    setupMocks([], { user_edits_log: [edit], consent: null });

    const result = await buildTimeline('user-001');

    expect(result).toHaveLength(1);
    expect(result[0].action).toBe('context_edited');
  });

  it('uses element_id when element_path is missing', async () => {
    const edit = makeEdit({
      action: 'edit',
      element_path: undefined,
      element_id: 'elem-999',
      timestamp: '2024-01-02T15:00:00.000Z',
    });
    setupMocks([], { user_edits_log: [edit], consent: null });

    const result = await buildTimeline('user-001');

    expect(result).toHaveLength(1);
    expect(result[0].element).toBe('elem-999');
  });

  it('uses "unknown" model when model_context is missing', async () => {
    const edit = makeEdit({
      action: 'edit',
      model_context: undefined,
      timestamp: '2024-01-02T16:00:00.000Z',
    });
    setupMocks([], { user_edits_log: [edit], consent: null });

    const result = await buildTimeline('user-001');

    expect(result).toHaveLength(1);
    expect(result[0].model).toBe('unknown');
  });

  it('returns consent_given entry when consent block present', async () => {
    const consent = makeConsent({ given_at: '2024-01-01T08:00:00.000Z' });
    setupMocks([], { user_edits_log: [], consent });

    const result = await buildTimeline('user-001');

    expect(result).toHaveLength(1);
    const entry = result[0];
    expect(entry.action).toBe('consent_given');
    expect(entry.timestamp).toBe('2024-01-01T08:00:00.000Z');
    expect(entry.model).toBe('system');
    expect(entry.element).toBeNull();
    expect(entry.consent_status).toBe('consented');
    expect(entry.id).toBe('consent_0');
    expect(entry.metadata.source).toBe('consent');
  });

  it('does not return consent_given entry when consent has no given_at', async () => {
    setupMocks([], { user_edits_log: [], consent: { scope: ['read'], version: '1.0' } as any });

    const result = await buildTimeline('user-001');

    expect(result).toHaveLength(0);
  });

  it('entries are sorted chronologically (oldest first)', async () => {
    const migration = makeMigration({
      status: 'completed',
      created_at: '2024-01-03T10:00:00.000Z',
      updated_at: '2024-01-03T11:00:00.000Z',
    });
    const consent = makeConsent({ given_at: '2024-01-01T08:00:00.000Z' });
    const edit = makeEdit({ action: 'edit', timestamp: '2024-01-02T09:00:00.000Z' });

    setupMocks([migration], { user_edits_log: [edit], consent });

    const result = await buildTimeline('user-001');

    // Expected order: consent_given (Jan 1), edit (Jan 2), migration_started (Jan 3 10:00), migration_completed (Jan 3 11:00)
    expect(result).toHaveLength(4);
    expect(result[0].action).toBe('consent_given');
    expect(result[1].action).toBe('context_edited');
    expect(result[2].action).toBe('migration_started');
    expect(result[3].action).toBe('migration_completed');

    // Verify timestamps are in ascending order
    for (let i = 0; i < result.length - 1; i++) {
      expect(result[i].timestamp <= result[i + 1].timestamp).toBe(true);
    }
  });

  it('consent_status is "consented" for events after consent.given_at', async () => {
    const consent = makeConsent({ given_at: '2024-01-01T08:00:00.000Z' });
    const migration = makeMigration({
      status: 'pending',
      created_at: '2024-01-02T10:00:00.000Z',
      updated_at: '2024-01-02T10:00:00.000Z',
    });
    setupMocks([migration], { user_edits_log: [], consent });

    const result = await buildTimeline('user-001');

    const migEntry = result.find((e) => e.action === 'migration_started');
    expect(migEntry).toBeDefined();
    expect(migEntry!.consent_status).toBe('consented');
  });

  it('consent_status is "pending" for events before consent.given_at', async () => {
    const consent = makeConsent({ given_at: '2024-02-01T08:00:00.000Z' });
    const migration = makeMigration({
      status: 'pending',
      created_at: '2024-01-01T10:00:00.000Z',
      updated_at: '2024-01-01T10:00:00.000Z',
    });
    setupMocks([migration], { user_edits_log: [], consent });

    const result = await buildTimeline('user-001');

    const migEntry = result.find((e) => e.action === 'migration_started');
    expect(migEntry).toBeDefined();
    expect(migEntry!.consent_status).toBe('pending');
  });

  it('consent_status is "unknown" when no consent block', async () => {
    const migration = makeMigration({
      status: 'pending',
      created_at: '2024-01-01T10:00:00.000Z',
      updated_at: '2024-01-01T10:00:00.000Z',
    });
    setupMocks([migration], { user_edits_log: [], consent: null });

    const result = await buildTimeline('user-001');

    const migEntry = result.find((e) => e.action === 'migration_started');
    expect(migEntry).toBeDefined();
    expect(migEntry!.consent_status).toBe('unknown');
  });

  it('consent_status is "withdrawn" for events after consent.withdrawn_at', async () => {
    const consent = makeConsent({
      given_at: '2024-01-01T08:00:00.000Z',
      withdrawn_at: '2024-01-05T00:00:00.000Z',
    });
    const migration = makeMigration({
      status: 'pending',
      created_at: '2024-01-06T10:00:00.000Z',
      updated_at: '2024-01-06T10:00:00.000Z',
    });
    setupMocks([migration], { user_edits_log: [], consent });

    const result = await buildTimeline('user-001');

    const migEntry = result.find((e) => e.action === 'migration_started');
    expect(migEntry).toBeDefined();
    expect(migEntry!.consent_status).toBe('withdrawn');
  });

  it('handles multiple migrations correctly', async () => {
    const migrations = [
      makeMigration({
        id: 'mig-001',
        status: 'completed',
        created_at: '2024-01-01T10:00:00.000Z',
        updated_at: '2024-01-01T11:00:00.000Z',
      }),
      makeMigration({
        id: 'mig-002',
        status: 'failed',
        created_at: '2024-01-02T10:00:00.000Z',
        updated_at: '2024-01-02T10:30:00.000Z',
      }),
    ];
    setupMocks(migrations, null);

    const result = await buildTimeline('user-001');

    // 2 entries per migration (start + end)
    expect(result).toHaveLength(4);

    const actions = result.map((e) => e.action);
    expect(actions).toContain('migration_started');
    expect(actions).toContain('migration_completed');
    expect(actions).toContain('migration_failed');
  });

  it('handles empty user_edits_log array gracefully', async () => {
    setupMocks([], { user_edits_log: [], consent: null });

    const result = await buildTimeline('user-001');

    expect(result).toEqual([]);
  });

  it('generates deterministic IDs for edit entries', async () => {
    const timestamp = '2024-01-02T10:00:00.000Z';
    const edit = makeEdit({ action: 'edit', timestamp });
    setupMocks([], { user_edits_log: [edit], consent: null });

    const result = await buildTimeline('user-001');

    expect(result).toHaveLength(1);
    const expectedMs = new Date(timestamp).getTime();
    expect(result[0].id).toBe(`edit_0_${expectedMs}`);
  });

  it('includes persona_id in migration entry metadata', async () => {
    const migration = makeMigration({ persona_id: 'persona-xyz' });
    setupMocks([migration], null);

    const result = await buildTimeline('user-001');

    expect(result[0].metadata.persona_id).toBe('persona-xyz');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// describe('GET /api/privacy/timeline')
// ─────────────────────────────────────────────────────────────────────────────

describe('GET /api/privacy/timeline', () => {
  let app: import('express').Express;
  let mockBuildTimeline: jest.SpyInstance;

  beforeAll(async () => {
    // Mock buildTimeline before importing the app so the route uses the mock
    jest.mock('../services/timelineService', () => ({
      buildTimeline: jest.fn(),
    }));

    // Dynamically import after mocks are set up
    const { default: expressApp } = await import('../app');
    app = expressApp;

    const timelineService = await import('../services/timelineService');
    mockBuildTimeline = timelineService.buildTimeline as jest.MockedFunction<
      typeof timelineService.buildTimeline
    >;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns 401 without auth token', async () => {
    const supertest = (await import('supertest')).default;
    const res = await supertest(app).get('/api/privacy/timeline');
    expect(res.status).toBe(401);
  });

  it('returns 200 with empty entries array for new user', async () => {
    const supertest = (await import('supertest')).default;
    const jwt = (await import('jsonwebtoken')).default;

    (mockBuildTimeline as jest.MockedFunction<any>).mockResolvedValueOnce([]);

    const token = jwt.sign(
      { id: 'user-new', email: 'new@test.com' },
      process.env.JWT_SECRET || 'test-secret',
      { expiresIn: '1h' }
    );

    const res = await supertest(app)
      .get('/api/privacy/timeline')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      entries: [],
      total: 0,
      user_id: 'user-new',
    });
  });

  it('returns 200 with correct structure {entries, total, user_id}', async () => {
    const supertest = (await import('supertest')).default;
    const jwt = (await import('jsonwebtoken')).default;

    const mockEntries: TimelineEntry[] = [
      {
        id: 'migration_mig-001',
        action: 'migration_started',
        model: 'GPT-4 → Claude-3',
        element: null,
        timestamp: '2024-01-01T10:00:00.000Z',
        consent_status: 'consented',
        metadata: {
          source: 'migration_history',
          migration_id: 'mig-001',
          source_model: 'GPT-4',
          target_model: 'Claude-3',
          status: 'pending',
          persona_id: null,
        },
      },
      {
        id: 'edit_0_1704189600000',
        action: 'context_edited',
        model: 'GPT-4',
        element: 'profile.name',
        timestamp: '2024-01-02T10:00:00.000Z',
        consent_status: 'consented',
        metadata: {
          source: 'user_edits_log',
          element_path: 'profile.name',
        },
      },
    ];

    (mockBuildTimeline as jest.MockedFunction<any>).mockResolvedValueOnce(mockEntries);

    const token = jwt.sign(
      { id: 'user-123', email: 'test@test.com' },
      process.env.JWT_SECRET || 'test-secret',
      { expiresIn: '1h' }
    );

    const res = await supertest(app)
      .get('/api/privacy/timeline')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      entries: mockEntries,
      total: 2,
      user_id: 'user-123',
    });
    expect(res.body.entries).toHaveLength(2);
  });

  it('returns 500 when buildTimeline throws an error', async () => {
    const supertest = (await import('supertest')).default;
    const jwt = (await import('jsonwebtoken')).default;

    (mockBuildTimeline as jest.MockedFunction<any>).mockRejectedValueOnce(
      new Error('Database connection failed')
    );

    const token = jwt.sign(
      { id: 'user-err', email: 'error@test.com' },
      process.env.JWT_SECRET || 'test-secret',
      { expiresIn: '1h' }
    );

    const res = await supertest(app)
      .get('/api/privacy/timeline')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({
      error: 'Failed to retrieve privacy timeline',
    });
  });

  it('calls buildTimeline with the authenticated user id', async () => {
    const supertest = (await import('supertest')).default;
    const jwt = (await import('jsonwebtoken')).default;

    (mockBuildTimeline as jest.MockedFunction<any>).mockResolvedValueOnce([]);

    const token = jwt.sign(
      { id: 'user-specific-id', email: 'specific@test.com' },
      process.env.JWT_SECRET || 'test-secret',
      { expiresIn: '1h' }
    );

    await supertest(app)
      .get('/api/privacy/timeline')
      .set('Authorization', `Bearer ${token}`);

    expect(mockBuildTimeline).toHaveBeenCalledWith('user-specific-id');
    expect(mockBuildTimeline).toHaveBeenCalledTimes(1);
  });
});