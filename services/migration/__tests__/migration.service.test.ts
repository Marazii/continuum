import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';

// Mock all external dependencies before importing the service
const mockDbQuery = jest.fn();
jest.mock('../../../db/client', () => ({
  db: {
    query: mockDbQuery,
  },
}));

const mockParseConversations = jest.fn();
jest.mock('../../chatgpt/parser.service', () => ({
  parseConversations: mockParseConversations,
}));

const mockExtractLMEFProfile = jest.fn();
jest.mock('../../nlp/extraction.service', () => ({
  extractLMEFProfile: mockExtractLMEFProfile,
}));

const mockCreateProfile = jest.fn();
jest.mock('../../lmef/profile.service', () => ({
  createProfile: mockCreateProfile,
}));

const mockInjectProfile = jest.fn();
jest.mock('../../claude/claude.adapter', () => ({
  injectProfile: mockInjectProfile,
}));

import {
  createMigrationJob,
  runMigrationJob,
  getMigrationJob,
  listMigrationJobs,
  getMigrationStatus,
  MigrationJob,
  MigrationStatus,
  MigrationMetadata,
  CreateMigrationInput,
} from '../migration.service';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeFakeRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'job-uuid-1',
    user_id: 'user-uuid-1',
    source_model: 'chatgpt',
    target_model: 'claude',
    status: 'pending',
    lmef_profile_id: null,
    error_message: null,
    metadata: {},
    created_at: new Date('2024-01-01T00:00:00Z'),
    updated_at: new Date('2024-01-01T00:00:00Z'),
    completed_at: null,
    ...overrides,
  };
}

function makeCreateInput(overrides: Partial<CreateMigrationInput> = {}): CreateMigrationInput {
  return {
    userId: 'user-uuid-1',
    conversationsJson: { conversations: [{ id: 'conv-1', messages: [] }] },
    claudeProjectId: 'claude-project-123',
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// describe: createMigrationJob
// ---------------------------------------------------------------------------

describe('createMigrationJob', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('inserts a pending job and returns correct shape', async () => {
    const fakeRow = makeFakeRow();
    mockDbQuery.mockResolvedValueOnce({ rows: [fakeRow], rowCount: 1 });

    const input = makeCreateInput();
    const job = await createMigrationJob(input);

    expect(mockDbQuery).toHaveBeenCalledTimes(1);

    // Verify INSERT was called
    const [queryText, queryParams] = mockDbQuery.mock.calls[0] as [string, unknown[]];
    expect(queryText).toMatch(/INSERT INTO migration_history/i);
    expect(queryParams).toContain('user-uuid-1');

    // Shape assertions
    expect(job).toBeDefined();
    expect(job.id).toBe('job-uuid-1');
    expect(job.userId).toBe('user-uuid-1');
    expect(job.status).toBe('pending');
    expect(job.lmefProfileId).toBeNull();
    expect(job.errorMessage).toBeNull();
    expect(job.createdAt).toBeInstanceOf(Date);
    expect(job.updatedAt).toBeInstanceOf(Date);
    expect(job.completedAt).toBeNull();
    expect(typeof job.metadata).toBe('object');
  });

  it('sets source_model=chatgpt and target_model=claude', async () => {
    const fakeRow = makeFakeRow();
    mockDbQuery.mockResolvedValueOnce({ rows: [fakeRow], rowCount: 1 });

    const input = makeCreateInput();
    const job = await createMigrationJob(input);

    expect(job.sourceModel).toBe('chatgpt');
    expect(job.targetModel).toBe('claude');

    // Also verify the INSERT included these values
    const queryParams = mockDbQuery.mock.calls[0][1] as unknown[];
    expect(queryParams).toContain('chatgpt');
    expect(queryParams).toContain('claude');
  });

  it('does NOT call runMigrationJob internally', async () => {
    const fakeRow = makeFakeRow();
    mockDbQuery.mockResolvedValueOnce({ rows: [fakeRow], rowCount: 1 });

    const input = makeCreateInput();
    await createMigrationJob(input);

    // Only one DB call should have been made (the INSERT)
    expect(mockDbQuery).toHaveBeenCalledTimes(1);
    // Extraction / injection should NOT have been triggered
    expect(mockParseConversations).not.toHaveBeenCalled();
    expect(mockExtractLMEFProfile).not.toHaveBeenCalled();
    expect(mockInjectProfile).not.toHaveBeenCalled();
  });

  it('propagates DB errors', async () => {
    mockDbQuery.mockRejectedValueOnce(new Error('DB connection failed'));

    await expect(createMigrationJob(makeCreateInput())).rejects.toThrow('DB connection failed');
  });
});

// ---------------------------------------------------------------------------
// describe: runMigrationJob — happy path
// ---------------------------------------------------------------------------

describe('runMigrationJob — happy path', () => {
  const jobId = 'job-uuid-1';
  const userId = 'user-uuid-1';

  beforeEach(() => {
    jest.clearAllMocks();

    // DB query mock sequence:
    // 1. SELECT to fetch the job (used at start of runMigrationJob)
    // 2..N. UPDATE calls for each stage transition
    mockDbQuery
      // Fetch job record
      .mockResolvedValueOnce({
        rows: [
          makeFakeRow({
            id: jobId,
            user_id: userId,
            metadata: { conversationFileSize: 1024 },
          }),
        ],
        rowCount: 1,
      })
      // UPDATE → extracting
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      // UPDATE lmef_profile_id
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      // UPDATE → packaging
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      // UPDATE → injecting
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      // UPDATE → completed
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      // Final SELECT to return completed job
      .mockResolvedValueOnce({
        rows: [
          makeFakeRow({
            id: jobId,
            user_id: userId,
            status: 'completed',
            lmef_profile_id: 'profile-uuid-1',
            completed_at: new Date(),
            metadata: {
              messagesProcessed: 42,
              extractionDurationMs: 100,
              injectionDurationMs: 200,
              lmefVersion: '1.0',
              claudeProjectId: 'claude-project-123',
              successRate: 1.0,
              stagesCompleted: ['extracting', 'packaging', 'injecting'],
            },
          }),
        ],
        rowCount: 1,
      });

    // External service mocks
    mockParseConversations.mockResolvedValue([
      { role: 'user', content: 'Hello', timestamp: new Date() },
      { role: 'assistant', content: 'Hi there', timestamp: new Date() },
    ]);

    mockExtractLMEFProfile.mockResolvedValue({
      version: '1.0',
      userId,
      personalityTraits: ['curious', 'analytical'],
      communicationStyle: { tone: 'casual', verbosity: 'medium' },
      topicInterests: ['technology', 'science'],
      behavioralPatterns: [],
    });

    mockCreateProfile.mockResolvedValue('profile-uuid-1');

    mockInjectProfile.mockResolvedValue({
      success: true,
      systemPrompt: 'You are a helpful assistant tailored to this user.',
      projectId: 'claude-project-123',
    });
  });

  it('transitions through all stages and ends in completed', async () => {
    const result = await runMigrationJob(jobId);

    expect(result).toBeDefined();
    expect(result.job).toBeDefined();
    expect(result.job.status).toBe('completed');

    // Verify stage transitions were recorded via DB updates
    const updateCalls = mockDbQuery.mock.calls.filter(
      ([q]) => typeof q === 'string' && /UPDATE migration_history/i.test(q as string),
    );
    const statusesSet = updateCalls
      .map(([_q, params]) => params as unknown[])
      .flatMap((params) => params)
      .filter(
        (p) =>
          p === 'extracting' || p === 'packaging' || p === 'injecting' || p === 'completed',
      );

    expect(statusesSet).toContain('extracting');
    expect(statusesSet).toContain('packaging');
    expect(statusesSet).toContain('injecting');
    expect(statusesSet).toContain('completed');
  });

  it('sets lmef_profile_id after extraction stage', async () => {
    const result = await runMigrationJob(jobId);

    expect(result.job.lmefProfileId).toBe('profile-uuid-1');

    // profileService.createProfile should have been called
    expect(mockCreateProfile).toHaveBeenCalledTimes(1);
    expect(mockCreateProfile).toHaveBeenCalledWith(
      userId,
      expect.objectContaining({ version: '1.0' }),
    );

    // A DB UPDATE setting lmef_profile_id should have occurred
    const updateWithProfileId = mockDbQuery.mock.calls.find(([q, params]) => {
      return (
        typeof q === 'string' &&
        /UPDATE migration_history/i.test(q as string) &&
        Array.isArray(params) &&
        (params as unknown[]).includes('profile-uuid-1')
      );
    });
    expect(updateWithProfileId).toBeDefined();
  });

  it('sets completed_at when done', async () => {
    const result = await runMigrationJob(jobId);

    expect(result.job.completedAt).not.toBeNull();
    expect(result.job.completedAt).toBeInstanceOf(Date);
  });

  it('sets successRate to 1.0 on full completion', async () => {
    const result = await runMigrationJob(jobId);

    expect(result.job.metadata.successRate).toBe(1.0);
  });

  it('creates migration_history row with correct metadata fields', async () => {
    const result = await runMigrationJob(jobId);

    const { metadata } = result.job;

    expect(metadata).toMatchObject({
      messagesProcessed: expect.any(Number),
      extractionDurationMs: expect.any(Number),
      injectionDurationMs: expect.any(Number),
      lmefVersion: '1.0',
      claudeProjectId: 'claude-project-123',
      successRate: 1.0,
      stagesCompleted: expect.arrayContaining(['extracting', 'packaging', 'injecting']),
    });
  });

  it('calls all external service adapters in order', async () => {
    await runMigrationJob(jobId);

    // Order: parseConversations → extractLMEFProfile → createProfile → injectProfile
    const parseOrder = mockParseConversations.mock.invocationCallOrder[0];
    const extractOrder = mockExtractLMEFProfile.mock.invocationCallOrder[0];
    const profileOrder = mockCreateProfile.mock.invocationCallOrder[0];
    const injectOrder = mockInjectProfile.mock.invocationCallOrder[0];

    expect(parseOrder).toBeLessThan(extractOrder);
    expect(extractOrder).toBeLessThan(profileOrder);
    expect(profileOrder).toBeLessThan(injectOrder);
  });

  it('returns lmefProfile and systemPrompt in result', async () => {
    const result = await runMigrationJob(jobId);

    expect(result.lmefProfile).toBeDefined();
    expect(result.systemPrompt).toBeDefined();
    expect(typeof result.systemPrompt).toBe('string');
  });
});

// ---------------------------------------------------------------------------
// describe: runMigrationJob — failure handling
// ---------------------------------------------------------------------------

describe('runMigrationJob — failure handling', () => {
  const jobId = 'job-uuid-2';
  const userId = 'user-uuid-1';

  function setupFetchJobMock(overrides: Record<string, unknown> = {}) {
    mockDbQuery.mockResolvedValueOnce({
      rows: [makeFakeRow({ id: jobId, user_id: userId, ...overrides })],
      rowCount: 1,
    });
  }

  function setupSuccessfulUpdateMocks(count = 10) {
    for (let i = 0; i < count; i++) {
      mockDbQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 });
    }
  }

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('sets status=failed when extraction throws', async () => {
    setupFetchJobMock();
    setupSuccessfulUpdateMocks();

    mockParseConversations.mockRejectedValueOnce(new Error('Parse error: invalid JSON structure'));

    await expect(runMigrationJob(jobId)).rejects.toThrow('Parse error: invalid JSON structure');

    // A DB UPDATE with status='failed' should have been called
    const failedUpdate = mockDbQuery.mock.calls.find(([q, params]) => {
      return (
        typeof q === 'string' &&
        /UPDATE migration_history/i.test(q as string) &&
        Array.isArray(params) &&
        (params as unknown[]).includes('failed')
      );
    });
    expect(failedUpdate).toBeDefined();
  });

  it('sets status=failed when injection throws', async () => {
    setupFetchJobMock();
    setupSuccessfulUpdateMocks();

    mockParseConversations.mockResolvedValue([{ role: 'user', content: 'Hi' }]);
    mockExtractLMEFProfile.mockResolvedValue({
      version: '1.0',
      userId,
      personalityTraits: [],
      communicationStyle: {},
      topicInterests: [],
      behavioralPatterns: [],
    });
    mockCreateProfile.mockResolvedValue('profile-uuid-2');
    mockInjectProfile.mockRejectedValueOnce(new Error('Claude API rate limit exceeded'));

    await expect(runMigrationJob(jobId)).rejects.toThrow('Claude API rate limit exceeded');

    const failedUpdate = mockDbQuery.mock.calls.find(([q, params]) => {
      return (
        typeof q === 'string' &&
        /UPDATE migration_history/i.test(q as string) &&
        Array.isArray(params) &&
        (params as unknown[]).includes('failed')
      );
    });
    expect(failedUpdate).toBeDefined();
  });

  it('records error_message on failure', async () => {
    setupFetchJobMock();
    setupSuccessfulUpdateMocks();

    const errorMsg = 'Extraction failed: model overloaded';
    mockParseConversations.mockRejectedValueOnce(new Error(errorMsg));

    await expect(runMigrationJob(jobId)).rejects.toThrow(errorMsg);

    // The UPDATE call for failure should contain the error message string
    const updateWithError = mockDbQuery.mock.calls.find(([q, params]) => {
      return (
        typeof q === 'string' &&
        /UPDATE migration_history/i.test(q as string) &&
        Array.isArray(params) &&
        (params as unknown[]).some(
          (p) => typeof p === 'string' && p.includes('Extraction failed'),
        )
      );
    });
    expect(updateWithError).toBeDefined();
  });

  it('sets completed_at even on failure', async () => {
    setupFetchJobMock();
    setupSuccessfulUpdateMocks();

    mockParseConversations.mockRejectedValueOnce(new Error('fatal parse error'));

    await expect(runMigrationJob(jobId)).rejects.toThrow();

    // The failed UPDATE should include a Date or ISO string for completed_at
    const failureUpdateCall = mockDbQuery.mock.calls.find(([q, params]) => {
      return (
        typeof q === 'string' &&
        /UPDATE migration_history/i.test(q as string) &&
        Array.isArray(params) &&
        (params as unknown[]).includes('failed')
      );
    });

    expect(failureUpdateCall).toBeDefined();
    const params = failureUpdateCall![1] as unknown[];
    const hasDate = params.some(
      (p) => p instanceof Date || (typeof p === 'string' && !isNaN(Date.parse(p as string))),
    );
    expect(hasDate).toBe(true);
  });

  it('does not call injection if extraction fails', async () => {
    setupFetchJobMock();
    setupSuccessfulUpdateMocks();

    mockParseConversations.mockRejectedValueOnce(new Error('parse failed'));

    await expect(runMigrationJob(jobId)).rejects.toThrow();

    expect(mockInjectProfile).not.toHaveBeenCalled();
  });

  it('does not call injection if packaging/validation fails', async () => {
    setupFetchJobMock();
    setupSuccessfulUpdateMocks();

    mockParseConversations.mockResolvedValue([]);
    mockExtractLMEFProfile.mockResolvedValue(null); // invalid profile
    mockCreateProfile.mockResolvedValue('profile-uuid-x');

    // If the service throws on invalid lmef profile during packaging
    // We just ensure injection is not reached
    await expect(runMigrationJob(jobId)).rejects.toThrow();

    expect(mockInjectProfile).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// describe: getMigrationStatus
// ---------------------------------------------------------------------------

describe('getMigrationStatus', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns current status and metadata', async () => {
    const jobId = 'job-uuid-1';
    const userId = 'user-uuid-1';

    mockDbQuery.mockResolvedValueOnce({
      rows: [
        makeFakeRow({
          id: jobId,
          user_id: userId,
          status: 'injecting',
          metadata: {
            messagesProcessed: 10,
            extractionDurationMs: 150,
            stagesCompleted: ['extracting', 'packaging'],
          },
        }),
      ],
      rowCount: 1,
    });

    const result = await getMigrationStatus(jobId, userId);

    expect(result).toBeDefined();
    expect(result.status).toBe('injecting');
    expect(result.metadata).toMatchObject({
      messagesProcessed: 10,
      extractionDurationMs: 150,
    });
    expect(result.errorMessage).toBeNull();
  });

  it('returns 404-equivalent null for job not owned by user', async () => {
    const jobId = 'job-uuid-1';
    const differentUserId = 'user-uuid-999';

    mockDbQuery.mockResolvedValueOnce({
      rows: [],
      rowCount: 0,
    });

    await expect(getMigrationStatus(jobId, differentUserId)).rejects.toThrow();
  });

  it('includes error_message when job has failed', async () => {
    const jobId = 'job-uuid-1';
    const userId = 'user-uuid-1';

    mockDbQuery.mockResolvedValueOnce({
      rows: [
        makeFakeRow({
          id: jobId,
          user_id: userId,
          status: 'failed',
          error_message: 'Claude API unavailable',
          metadata: { stagesCompleted: ['extracting'] },
        }),
      ],
      rowCount: 1,
    });

    const result = await getMigrationStatus(jobId, userId);

    expect(result.status).toBe('failed');
    expect(result.errorMessage).toBe('Claude API unavailable');
  });

  it('passes userId filter to the database query', async () => {
    const jobId = 'job-uuid-1';
    const userId = 'user-uuid-1';

    mockDbQuery.mockResolvedValueOnce({
      rows: [makeFakeRow({ id: jobId, user_id: userId })],
      rowCount: 1,
    });

    await getMigrationStatus(jobId, userId);

    const [queryText, queryParams] = mockDbQuery.mock.calls[0] as [string, unknown[]];
    expect(queryText).toMatch(/SELECT/i);
    expect(queryParams).toContain(userId);
    expect(queryParams).toContain(jobId);
  });
});

// ---------------------------------------------------------------------------
// describe: getMigrationJob
// ---------------------------------------------------------------------------

describe('getMigrationJob', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns the job when found and owned by the user', async () => {
    const jobId = 'job-uuid-1';
    const userId = 'user-uuid-1';

    mockDbQuery.mockResolvedValueOnce({
      rows: [makeFakeRow({ id: jobId, user_id: userId, status: 'completed' })],
      rowCount: 1,
    });

    const job = await getMigrationJob(jobId, userId);

    expect(job).not.toBeNull();
    expect(job!.id).toBe(jobId);
    expect(job!.userId).toBe(userId);
    expect(job!.status).toBe('completed');
  });

  it('returns null when job does not exist', async () => {
    mockDbQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 });

    const job = await getMigrationJob('nonexistent-uuid', 'user-uuid-1');

    expect(job).toBeNull();
  });

  it('returns null when job exists but belongs to different user', async () => {
    mockDbQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 });

    const job = await getMigrationJob('job-uuid-1', 'wrong-user-uuid');

    expect(job).toBeNull();
  });

  it('maps DB row fields correctly to MigrationJob interface', async () => {
    const now = new Date('2024-06-01T12:00:00Z');
    const completedAt = new Date('2024-06-01T12:05:00Z');

    mockDbQuery.mockResolvedValueOnce({
      rows: [
        makeFakeRow({
          id: 'job-abc',
          user_id: 'user-abc',
          source_model: 'chatgpt',
          target_model: 'claude',
          status: 'completed',
          lmef_profile_id: 'profile-abc',
          error_message: null,
          metadata: { successRate: 1.0 },
          created_at: now,
          updated_at: now,
          completed_at: completedAt,
        }),
      ],
      rowCount: 1,
    });

    const job = await getMigrationJob('job-abc', 'user-abc');

    expect(job).toMatchObject({
      id: 'job-abc',
      userId: 'user-abc',
      sourceModel: 'chatgpt',
      targetModel: 'claude',
      status: 'completed',
      lmefProfileId: 'profile-abc',
      errorMessage: null,
      metadata: { successRate: 1.0 },
      createdAt: now,
      updatedAt: now,
      completedAt: completedAt,
    });
  });
});

// ---------------------------------------------------------------------------
// describe: listMigrationJobs
// ---------------------------------------------------------------------------

describe('listMigrationJobs', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns only jobs belonging to requesting user', async () => {
    const userId = 'user-uuid-1';

    const rows = [
      makeFakeRow({ id: 'job-1', user_id: userId, status: 'completed' }),
      makeFakeRow({ id: 'job-2', user_id: userId, status: 'pending' }),
    ];

    // First call: SELECT jobs; Second call: COUNT
    mockDbQuery
      .mockResolvedValueOnce({ rows, rowCount: 2 })
      .mockResolvedValueOnce({ rows: [{ count: '2' }], rowCount: 1 });

    const result = await listMigrationJobs(userId);

    expect(result.jobs).toHaveLength(2);
    expect(result.total).toBe(2);
    result.jobs.forEach((job) => {
      expect(job.userId).toBe(userId);
    });

    // Verify userId was passed to DB
    const [queryText, queryParams] = mockDbQuery.mock.calls[0] as [string, unknown[]];
    expect(queryParams).toContain(userId);
  });

  it('respects limit and offset', async () => {
    const userId = 'user-uuid-1';
    const limit = 5;
    const offset = 10;

    mockDbQuery
      .mockResolvedValueOnce({
        rows: [makeFakeRow({ id: 'job-5', user_id: userId })],
        rowCount: 1,
      })
      .mockResolvedValueOnce({ rows: [{ count: '50' }], rowCount: 1 });

    const result = await listMigrationJobs(userId, limit, offset);

    expect(result.jobs).toHaveLength(1);
    expect(result.total).toBe(50);

    // Verify limit/offset were passed to query
    const [queryText, queryParams] = mockDbQuery.mock.calls[0] as [string, unknown[]];
    expect(queryParams).toContain(limit);
    expect(queryParams).toContain(offset);
  });

  it('returns empty array when user has no jobs', async () => {
    const userId = 'user-with-no-jobs';

    mockDbQuery
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({ rows: [{ count: '0' }], rowCount: 1 });

    const result = await listMigrationJobs(userId);

    expect(result.jobs).toEqual([]);
    expect(result.total).toBe(0);
  });

  it('uses default limit=20 and offset=0 when not provided', async () => {
    const userId = 'user-uuid-1';

    mockDbQuery
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({ rows: [{ count: '0' }], rowCount: 1 });

    await listMigrationJobs(userId);

    const [_queryText, queryParams] = mockDbQuery.mock.calls[0] as [string, unknown[]];
    expect(queryParams).toContain(20); // default limit
    expect(queryParams).toContain(0);  // default offset
  });

  it('returns jobs sorted by created_at descending', async () => {
    const userId = 'user-uuid-1';

    mockDbQuery
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({ rows: [{ count: '0' }], rowCount: 1 });

    await listMigrationJobs(userId);

    const [queryText] = mockDbQuery.mock.calls[0] as [string, unknown[]];
    expect(queryText).toMatch(/ORDER BY/i);
    expect(queryText).toMatch(/created_at/i);
  });

  it('maps all returned rows to MigrationJob shape', async () => {
    const userId = 'user-uuid-1';

    const rows = [
      makeFakeRow({
        id: 'job-a',
        user_id: userId,
        status: 'completed',
        lmef_profile_id: 'prof-a',
        metadata: { successRate: 1.0 },
        completed_at: new Date('2024-05-01T10:00:00Z'),
      }),
      makeFakeRow({
        id: 'job-b',
        user_id: userId,
        status: 'failed',
        error_message: 'timeout',
        metadata: { stagesCompleted: ['extracting'] },
      }),
    ];

    mockDbQuery
      .mockResolvedValueOnce({ rows, rowCount: 2 })
      .mockResolvedValueOnce({ rows: [{ count: '2' }], rowCount: 1 });

    const result = await listMigrationJobs(userId);

    expect(result.jobs[0]).toMatchObject({
      id: 'job-a',
      userId,
      status: 'completed',
      lmefProfileId: 'prof-a',
      metadata: { successRate: 1.0 },
    });

    expect(result.jobs[1]).toMatchObject({
      id: 'job-b',
      userId,
      status: 'failed',
      errorMessage: 'timeout',
    });
  });
});