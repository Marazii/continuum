import request from 'supertest';
import express, { Express } from 'express';
import { v4 as uuidv4 } from 'uuid';

// ── Mocks must be declared before imports that trigger module resolution ──────

jest.mock('../../middleware/auth', () => ({
  authMiddleware: (req: any, _res: any, next: any) => {
    req.user = { userId: req.headers['x-test-user-id'] ?? 'user-test-123' };
    next();
  },
}));

jest.mock('../../services/contextMutationService', () => ({
  mutateElement: jest.fn(),
}));

// ─────────────────────────────────────────────────────────────────────────────

import { mutateElement } from '../../services/contextMutationService';
import contextEditRoutes from './editRoutes';

const mockedMutateElement = mutateElement as jest.MockedFunction<typeof mutateElement>;

// ── App factory ───────────────────────────────────────────────────────────────

function buildApp(): Express {
  const app = express();
  app.use(express.json());
  app.use('/api/context', contextEditRoutes);
  return app;
}

// ── Shared test data ──────────────────────────────────────────────────────────

const TEST_USER_ID = 'user-test-123';
const ELEMENT_ID = 'factual_profile.name';
const LOG_ID = uuidv4();

const baseMutationResult = (operation: 'edit' | 'delete' | 'redact', overrides: Partial<any> = {}) => ({
  elementId: ELEMENT_ID,
  operation,
  logEntry: {
    logId: LOG_ID,
    timestamp: new Date().toISOString(),
    operation,
    elementId: ELEMENT_ID,
    dimension: 'factual_profile',
    key: 'name',
    previousValue: 'Alice',
    newValue: operation === 'edit' ? 'Bob' : null,
    userId: TEST_USER_ID,
  },
  propagationResults: [
    { connectedModelId: 'model-1', provider: 'claude', success: true },
    { connectedModelId: 'model-2', provider: 'gemini', success: true },
  ],
  ...overrides,
});

// ─────────────────────────────────────────────────────────────────────────────
// PUT /api/context/:elementId  — editContextElement
// ─────────────────────────────────────────────────────────────────────────────

describe('PUT /api/context/:elementId', () => {
  let app: Express;

  beforeEach(() => {
    app = buildApp();
    jest.clearAllMocks();
  });

  it('200 — successfully edits a context element', async () => {
    const result = baseMutationResult('edit');
    mockedMutateElement.mockResolvedValueOnce(result);

    const res = await request(app)
      .put(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID)
      .send({ value: 'Bob' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: result });
    expect(mockedMutateElement).toHaveBeenCalledTimes(1);
    expect(mockedMutateElement).toHaveBeenCalledWith({
      userId: TEST_USER_ID,
      elementId: ELEMENT_ID,
      operation: 'edit',
      newValue: 'Bob',
    });
  });

  it('200 — edits with a numeric value', async () => {
    const result = baseMutationResult('edit', {
      logEntry: { ...baseMutationResult('edit').logEntry, newValue: 42 },
    });
    mockedMutateElement.mockResolvedValueOnce(result);

    const res = await request(app)
      .put(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID)
      .send({ value: 42 });

    expect(res.status).toBe(200);
    expect(mockedMutateElement).toHaveBeenCalledWith(
      expect.objectContaining({ newValue: 42, operation: 'edit' })
    );
  });

  it('200 — edits with an object value', async () => {
    const newValue = { city: 'Tel Aviv', country: 'IL' };
    const result = baseMutationResult('edit', {
      logEntry: { ...baseMutationResult('edit').logEntry, newValue },
    });
    mockedMutateElement.mockResolvedValueOnce(result);

    const res = await request(app)
      .put(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID)
      .send({ value: newValue });

    expect(res.status).toBe(200);
    expect(mockedMutateElement).toHaveBeenCalledWith(
      expect.objectContaining({ newValue, operation: 'edit' })
    );
  });

  it('200 — propagation partial failures are still returned in 200', async () => {
    const result = baseMutationResult('edit', {
      propagationResults: [
        { connectedModelId: 'model-1', provider: 'claude', success: false, error: 'timeout' },
        { connectedModelId: 'model-2', provider: 'gemini', success: true },
      ],
    });
    mockedMutateElement.mockResolvedValueOnce(result);

    const res = await request(app)
      .put(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID)
      .send({ value: 'Bob' });

    expect(res.status).toBe(200);
    expect(res.body.data.propagationResults[0].success).toBe(false);
  });

  it('400 — missing value in body', async () => {
    const res = await request(app)
      .put(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(mockedMutateElement).not.toHaveBeenCalled();
  });

  it('400 — empty body', async () => {
    const res = await request(app)
      .put(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(mockedMutateElement).not.toHaveBeenCalled();
  });

  it('400 — value explicitly set to undefined (key missing)', async () => {
    const res = await request(app)
      .put(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID)
      .send({ other: 'irrelevant' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('404 — element not found', async () => {
    const err: any = new Error('Element not found');
    err.statusCode = 404;
    err.code = 'NOT_FOUND';
    mockedMutateElement.mockRejectedValueOnce(err);

    const res = await request(app)
      .put(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID)
      .send({ value: 'Bob' });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('500 — service throws unexpected error', async () => {
    mockedMutateElement.mockRejectedValueOnce(new Error('DB connection failed'));

    const res = await request(app)
      .put(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID)
      .send({ value: 'Bob' });

    expect(res.status).toBe(500);
    expect(res.body).toHaveProperty('error');
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
  });

  it('uses userId from auth middleware', async () => {
    const differentUser = 'different-user-456';
    const result = baseMutationResult('edit');
    mockedMutateElement.mockResolvedValueOnce(result);

    await request(app)
      .put(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', differentUser)
      .send({ value: 'Bob' });

    expect(mockedMutateElement).toHaveBeenCalledWith(
      expect.objectContaining({ userId: differentUser })
    );
  });

  it('passes elementId from route params (URL decoded)', async () => {
    const nestedId = 'factual_profile.location.city';
    const result = baseMutationResult('edit');
    mockedMutateElement.mockResolvedValueOnce(result);

    await request(app)
      .put(`/api/context/${encodeURIComponent(nestedId)}`)
      .set('x-test-user-id', TEST_USER_ID)
      .send({ value: 'New York' });

    expect(mockedMutateElement).toHaveBeenCalledWith(
      expect.objectContaining({ elementId: nestedId })
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /api/context/:elementId — deleteContextElement
// ─────────────────────────────────────────────────────────────────────────────

describe('DELETE /api/context/:elementId', () => {
  let app: Express;

  beforeEach(() => {
    app = buildApp();
    jest.clearAllMocks();
  });

  it('200 — successfully deletes a context element', async () => {
    const result = baseMutationResult('delete');
    mockedMutateElement.mockResolvedValueOnce(result);

    const res = await request(app)
      .delete(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: result });
    expect(mockedMutateElement).toHaveBeenCalledTimes(1);
    expect(mockedMutateElement).toHaveBeenCalledWith({
      userId: TEST_USER_ID,
      elementId: ELEMENT_ID,
      operation: 'delete',
    });
  });

  it('200 — delete with no propagation models returns empty array', async () => {
    const result = baseMutationResult('delete', { propagationResults: [] });
    mockedMutateElement.mockResolvedValueOnce(result);

    const res = await request(app)
      .delete(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID);

    expect(res.status).toBe(200);
    expect(res.body.data.propagationResults).toEqual([]);
  });

  it('200 — response contains logEntry with operation=delete', async () => {
    const result = baseMutationResult('delete');
    mockedMutateElement.mockResolvedValueOnce(result);

    const res = await request(app)
      .delete(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID);

    expect(res.status).toBe(200);
    expect(res.body.data.logEntry.operation).toBe('delete');
    expect(res.body.data.logEntry.newValue).toBeNull();
  });

  it('200 — ignores any body sent with delete request', async () => {
    const result = baseMutationResult('delete');
    mockedMutateElement.mockResolvedValueOnce(result);

    const res = await request(app)
      .delete(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID)
      .send({ value: 'should be ignored' });

    expect(res.status).toBe(200);
    // Service should NOT receive newValue
    expect(mockedMutateElement).toHaveBeenCalledWith({
      userId: TEST_USER_ID,
      elementId: ELEMENT_ID,
      operation: 'delete',
    });
  });

  it('404 — element does not exist', async () => {
    const err: any = new Error('Element not found');
    err.statusCode = 404;
    err.code = 'NOT_FOUND';
    mockedMutateElement.mockRejectedValueOnce(err);

    const res = await request(app)
      .delete(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('500 — service throws unexpected error', async () => {
    mockedMutateElement.mockRejectedValueOnce(new Error('Unexpected failure'));

    const res = await request(app)
      .delete(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID);

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
  });

  it('uses userId from auth middleware for delete', async () => {
    const differentUser = 'owner-789';
    const result = baseMutationResult('delete');
    mockedMutateElement.mockResolvedValueOnce(result);

    await request(app)
      .delete(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', differentUser);

    expect(mockedMutateElement).toHaveBeenCalledWith(
      expect.objectContaining({ userId: differentUser })
    );
  });

  it('passes nested elementId for delete', async () => {
    const nestedId = 'knowledge_graph.skills.typescript';
    const result = baseMutationResult('delete');
    mockedMutateElement.mockResolvedValueOnce(result);

    await request(app)
      .delete(`/api/context/${encodeURIComponent(nestedId)}`)
      .set('x-test-user-id', TEST_USER_ID);

    expect(mockedMutateElement).toHaveBeenCalledWith(
      expect.objectContaining({ elementId: nestedId })
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/context/:elementId/redact — redactContextElement
// ─────────────────────────────────────────────────────────────────────────────

describe('POST /api/context/:elementId/redact', () => {
  let app: Express;

  beforeEach(() => {
    app = buildApp();
    jest.clearAllMocks();
  });

  it('200 — successfully redacts a context element', async () => {
    const result = baseMutationResult('redact');
    mockedMutateElement.mockResolvedValueOnce(result);

    const res = await request(app)
      .post(`/api/context/${encodeURIComponent(ELEMENT_ID)}/redact`)
      .set('x-test-user-id', TEST_USER_ID);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: result });
    expect(mockedMutateElement).toHaveBeenCalledTimes(1);
    expect(mockedMutateElement).toHaveBeenCalledWith({
      userId: TEST_USER_ID,
      elementId: ELEMENT_ID,
      operation: 'redact',
    });
  });

  it('200 — redact sets value to null in log entry', async () => {
    const result = baseMutationResult('redact');
    mockedMutateElement.mockResolvedValueOnce(result);

    const res = await request(app)
      .post(`/api/context/${encodeURIComponent(ELEMENT_ID)}/redact`)
      .set('x-test-user-id', TEST_USER_ID);

    expect(res.status).toBe(200);
    expect(res.body.data.logEntry.operation).toBe('redact');
    expect(res.body.data.logEntry.newValue).toBeNull();
  });

  it('200 — ignores body sent with redact request', async () => {
    const result = baseMutationResult('redact');
    mockedMutateElement.mockResolvedValueOnce(result);

    const res = await request(app)
      .post(`/api/context/${encodeURIComponent(ELEMENT_ID)}/redact`)
      .set('x-test-user-id', TEST_USER_ID)
      .send({ value: 'should be ignored' });

    expect(res.status).toBe(200);
    expect(mockedMutateElement).toHaveBeenCalledWith({
      userId: TEST_USER_ID,
      elementId: ELEMENT_ID,
      operation: 'redact',
    });
  });

  it('200 — propagation failures do not affect HTTP status for redact', async () => {
    const result = baseMutationResult('redact', {
      propagationResults: [
        { connectedModelId: 'model-1', provider: 'claude', success: false, error: 'network error' },
      ],
    });
    mockedMutateElement.mockResolvedValueOnce(result);

    const res = await request(app)
      .post(`/api/context/${encodeURIComponent(ELEMENT_ID)}/redact`)
      .set('x-test-user-id', TEST_USER_ID);

    expect(res.status).toBe(200);
    expect(res.body.data.propagationResults[0].success).toBe(false);
  });

  it('404 — element does not exist for redact', async () => {
    const err: any = new Error('Element not found');
    err.statusCode = 404;
    err.code = 'NOT_FOUND';
    mockedMutateElement.mockRejectedValueOnce(err);

    const res = await request(app)
      .post(`/api/context/${encodeURIComponent(ELEMENT_ID)}/redact`)
      .set('x-test-user-id', TEST_USER_ID);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('500 — service throws unexpected error for redact', async () => {
    mockedMutateElement.mockRejectedValueOnce(new Error('Unexpected failure'));

    const res = await request(app)
      .post(`/api/context/${encodeURIComponent(ELEMENT_ID)}/redact`)
      .set('x-test-user-id', TEST_USER_ID);

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
  });

  it('uses userId from auth middleware for redact', async () => {
    const differentUser = 'redact-user-321';
    const result = baseMutationResult('redact');
    mockedMutateElement.mockResolvedValueOnce(result);

    await request(app)
      .post(`/api/context/${encodeURIComponent(ELEMENT_ID)}/redact`)
      .set('x-test-user-id', differentUser);

    expect(mockedMutateElement).toHaveBeenCalledWith(
      expect.objectContaining({ userId: differentUser })
    );
  });

  it('passes nested elementId for redact', async () => {
    const nestedId = 'emotional_fingerprint.triggers.work_stress';
    const result = baseMutationResult('redact');
    mockedMutateElement.mockResolvedValueOnce(result);

    await request(app)
      .post(`/api/context/${encodeURIComponent(nestedId)}/redact`)
      .set('x-test-user-id', TEST_USER_ID);

    expect(mockedMutateElement).toHaveBeenCalledWith(
      expect.objectContaining({ elementId: nestedId })
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Cross-cutting concerns
// ─────────────────────────────────────────────────────────────────────────────

describe('Authentication & shared behaviour', () => {
  let app: Express;

  beforeEach(() => {
    app = buildApp();
    jest.clearAllMocks();
  });

  it('returns structured error shape for 404', async () => {
    const err: any = new Error('Not found');
    err.statusCode = 404;
    err.code = 'NOT_FOUND';
    mockedMutateElement.mockRejectedValueOnce(err);

    const res = await request(app)
      .delete(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID);

    expect(res.body).toMatchObject({
      error: {
        code: 'NOT_FOUND',
        message: expect.any(String),
      },
    });
  });

  it('returns structured error shape for 500', async () => {
    mockedMutateElement.mockRejectedValueOnce(new Error('boom'));

    const res = await request(app)
      .delete(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID);

    expect(res.body).toMatchObject({
      error: {
        code: 'INTERNAL_ERROR',
        message: expect.any(String),
      },
    });
  });

  it('each endpoint only calls mutateElement once per request', async () => {
    const editResult = baseMutationResult('edit');
    const deleteResult = baseMutationResult('delete');
    const redactResult = baseMutationResult('redact');

    mockedMutateElement
      .mockResolvedValueOnce(editResult)
      .mockResolvedValueOnce(deleteResult)
      .mockResolvedValueOnce(redactResult);

    await request(app)
      .put(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID)
      .send({ value: 'Bob' });

    await request(app)
      .delete(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID);

    await request(app)
      .post(`/api/context/${encodeURIComponent(ELEMENT_ID)}/redact`)
      .set('x-test-user-id', TEST_USER_ID);

    expect(mockedMutateElement).toHaveBeenCalledTimes(3);
    expect(mockedMutateElement).toHaveBeenNthCalledWith(1, expect.objectContaining({ operation: 'edit' }));
    expect(mockedMutateElement).toHaveBeenNthCalledWith(2, expect.objectContaining({ operation: 'delete' }));
    expect(mockedMutateElement).toHaveBeenNthCalledWith(3, expect.objectContaining({ operation: 'redact' }));
  });

  it('response data includes elementId, operation, logEntry, propagationResults', async () => {
    const result = baseMutationResult('edit');
    mockedMutateElement.mockResolvedValueOnce(result);

    const res = await request(app)
      .put(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID)
      .send({ value: 'Bob' });

    expect(res.body.data).toHaveProperty('elementId');
    expect(res.body.data).toHaveProperty('operation');
    expect(res.body.data).toHaveProperty('logEntry');
    expect(res.body.data).toHaveProperty('propagationResults');
  });

  it('null value is valid for edit (explicit nullification)', async () => {
    const result = baseMutationResult('edit', {
      logEntry: { ...baseMutationResult('edit').logEntry, newValue: null },
    });
    mockedMutateElement.mockResolvedValueOnce(result);

    const res = await request(app)
      .put(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID)
      .send({ value: null });

    // null is a valid JSON value and should be accepted
    expect(res.status).toBe(200);
    expect(mockedMutateElement).toHaveBeenCalledWith(
      expect.objectContaining({ newValue: null, operation: 'edit' })
    );
  });

  it('false boolean value is valid for edit', async () => {
    const result = baseMutationResult('edit');
    mockedMutateElement.mockResolvedValueOnce(result);

    const res = await request(app)
      .put(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID)
      .send({ value: false });

    expect(res.status).toBe(200);
    expect(mockedMutateElement).toHaveBeenCalledWith(
      expect.objectContaining({ newValue: false })
    );
  });

  it('zero numeric value is valid for edit', async () => {
    const result = baseMutationResult('edit');
    mockedMutateElement.mockResolvedValueOnce(result);

    const res = await request(app)
      .put(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID)
      .send({ value: 0 });

    expect(res.status).toBe(200);
    expect(mockedMutateElement).toHaveBeenCalledWith(
      expect.objectContaining({ newValue: 0 })
    );
  });

  it('empty string value is valid for edit', async () => {
    const result = baseMutationResult('edit');
    mockedMutateElement.mockResolvedValueOnce(result);

    const res = await request(app)
      .put(`/api/context/${encodeURIComponent(ELEMENT_ID)}`)
      .set('x-test-user-id', TEST_USER_ID)
      .send({ value: '' });

    expect(res.status).toBe(200);
    expect(mockedMutateElement).toHaveBeenCalledWith(
      expect.objectContaining({ newValue: '' })
    );
  });
});