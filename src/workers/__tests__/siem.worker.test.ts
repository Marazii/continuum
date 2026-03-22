import { EventEmitter } from 'events';
import { v4 as uuidv4 } from 'uuid';

// ─── Mocks ────────────────────────────────────────────────────────────────────

const mockDb = {
  query: jest.fn(),
};

jest.mock('../../db/client', () => ({ db: mockDb }));

const mockEncrypt = jest.fn((text: string) => `enc:${text}`);
const mockDecrypt = jest.fn((cipher: string) => cipher.replace(/^enc:/, ''));

jest.mock('../../utils/encryption', () => ({
  encrypt: mockEncrypt,
  decrypt: mockDecrypt,
}));

const mockConfig = {
  ENCRYPTION_KEY: 'test-encryption-key-32-bytes-long!',
  SIEM_ENCRYPTION_KEY: 'test-siem-key-32-bytes-long-here!',
  APP_ENV: 'test',
};

jest.mock('../../config', () => ({ config: mockConfig }));

const mockScheduleJob = jest.fn();
jest.mock('../scheduler', () => ({ scheduleJob: mockScheduleJob }));

const mockEventBus = new EventEmitter();
jest.mock('../../events/eventBus', () => ({ eventBus: mockEventBus }));

const mockSplunkSendBatch = jest.fn();
const mockSplunkTestConnection = jest.fn();
const MockSplunkAdapter = jest.fn().mockImplementation(() => ({
  sendBatch: mockSplunkSendBatch,
  testConnection: mockSplunkTestConnection,
}));

jest.mock('../../services/integrations/splunk.adapter', () => ({
  SplunkAdapter: MockSplunkAdapter,
}));

const mockSentinelSendBatch = jest.fn();
const mockSentinelTestConnection = jest.fn();
const MockSentinelAdapter = jest.fn().mockImplementation(() => ({
  sendBatch: mockSentinelSendBatch,
  testConnection: mockSentinelTestConnection,
}));

jest.mock('../../services/integrations/sentinel.adapter', () => ({
  SentinelAdapter: MockSentinelAdapter,
}));

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeSiemConfig(overrides: Record<string, unknown> = {}) {
  return {
    id: uuidv4(),
    org_id: uuidv4(),
    provider: 'splunk',
    enabled: true,
    display_name: 'Test Splunk',
    credentials_enc: 'enc:{"hecToken":"tok-abc"}',
    event_mapping: {},
    endpoint_config: {
      hecUrl: 'https://splunk.example.com:8088/services/collector/event',
      index: 'main',
      sourcetype: 'continuum',
      source: 'continuum-app',
      tlsVerify: true,
    },
    created_by: uuidv4(),
    created_at: new Date(),
    updated_at: new Date(),
    deleted_at: null,
    ...overrides,
  };
}

function makeQueueRow(overrides: Record<string, unknown> = {}) {
  return {
    id: uuidv4(),
    siem_config_id: uuidv4(),
    event_type: 'anomaly_alert',
    payload: { alertId: uuidv4(), severity: 'high' },
    status: 'pending',
    attempts: 0,
    last_error: null,
    created_at: new Date(),
    sent_at: null,
    next_retry_at: new Date(),
    ...overrides,
  };
}

// ─── Import subject under test (after mocks) ──────────────────────────────────

// We import after setting up mocks so the module picks them up.
// The worker module is expected to export: SiemWorker class or init function.
import {
  SiemWorker,
  MAX_ATTEMPTS,
  BATCH_SIZE,
  RETRY_DELAYS_MS,
} from '../siem.worker';

// ─── Test Suite ───────────────────────────────────────────────────────────────

describe('SiemWorker', () => {
  let worker: SiemWorker;

  beforeEach(() => {
    jest.clearAllMocks();
    worker = new SiemWorker();
  });

  afterEach(() => {
    mockEventBus.removeAllListeners();
  });

  // ── Constants ───────────────────────────────────────────────────────────────

  describe('exported constants', () => {
    it('MAX_ATTEMPTS should be a positive integer ≥ 3', () => {
      expect(typeof MAX_ATTEMPTS).toBe('number');
      expect(MAX_ATTEMPTS).toBeGreaterThanOrEqual(3);
      expect(Number.isInteger(MAX_ATTEMPTS)).toBe(true);
    });

    it('BATCH_SIZE should be a positive integer', () => {
      expect(typeof BATCH_SIZE).toBe('number');
      expect(BATCH_SIZE).toBeGreaterThan(0);
      expect(Number.isInteger(BATCH_SIZE)).toBe(true);
    });

    it('RETRY_DELAYS_MS should be an array of increasing delays', () => {
      expect(Array.isArray(RETRY_DELAYS_MS)).toBe(true);
      expect(RETRY_DELAYS_MS.length).toBeGreaterThanOrEqual(MAX_ATTEMPTS - 1);
      for (let i = 1; i < RETRY_DELAYS_MS.length; i++) {
        expect(RETRY_DELAYS_MS[i]).toBeGreaterThanOrEqual(RETRY_DELAYS_MS[i - 1]);
      }
    });
  });

  // ── Initialization ──────────────────────────────────────────────────────────

  describe('init()', () => {
    it('registers a scheduled job via scheduleJob', async () => {
      await worker.init();
      expect(mockScheduleJob).toHaveBeenCalledTimes(1);
      const [name, cron, fn] = mockScheduleJob.mock.calls[0];
      expect(typeof name).toBe('string');
      expect(name.length).toBeGreaterThan(0);
      expect(typeof cron).toBe('string');
      expect(typeof fn).toBe('function');
    });

    it('subscribes to anomaly_alert events on the event bus', async () => {
      await worker.init();
      expect(mockEventBus.listenerCount('anomaly_alert')).toBeGreaterThan(0);
    });

    it('subscribes to audit_log events on the event bus', async () => {
      await worker.init();
      expect(mockEventBus.listenerCount('audit_log')).toBeGreaterThan(0);
    });

    it('calling init() twice does not double-register listeners', async () => {
      await worker.init();
      await worker.init();
      expect(mockEventBus.listenerCount('anomaly_alert')).toBe(1);
      expect(mockEventBus.listenerCount('audit_log')).toBe(1);
    });
  });

  // ── Event ingestion ─────────────────────────────────────────────────────────

  describe('event ingestion via eventBus', () => {
    const orgId = uuidv4();
    const splunkConfig = makeSiemConfig({ org_id: orgId, provider: 'splunk' });
    const sentinelConfig = makeSiemConfig({
      org_id: orgId,
      provider: 'sentinel',
      credentials_enc: 'enc:{"tenantId":"t","clientId":"c","clientSecret":"s"}',
      endpoint_config: {
        workspaceId: 'ws-id',
        dcrImmutableId: 'dcr-id',
        dcrStreamName: 'Custom-ContinuumEvents',
        region: 'eastus',
      },
    });

    beforeEach(async () => {
      // Configs query returns both providers
      mockDb.query
        .mockResolvedValueOnce({ rows: [splunkConfig, sentinelConfig] }) // fetchActiveConfigs
        .mockResolvedValue({ rows: [] }); // enqueue inserts
      await worker.init();
    });

    it('enqueues anomaly_alert events for all active org configs', async () => {
      const alertPayload = {
        orgId,
        alertId: uuidv4(),
        severity: 'critical',
        description: 'Unusual login pattern',
      };

      mockDb.query
        .mockResolvedValueOnce({ rows: [splunkConfig, sentinelConfig] }) // fetchActiveConfigs
        .mockResolvedValue({ rows: [] }); // two INSERTs

      mockEventBus.emit('anomaly_alert', alertPayload);

      // Allow microtasks/promises to settle
      await new Promise(setImmediate);

      // Should have queried for active configs matching orgId
      const insertCalls = mockDb.query.mock.calls.filter((c) =>
        String(c[0]).toUpperCase().includes('INSERT')
      );
      expect(insertCalls.length).toBeGreaterThanOrEqual(2); // one per config
    });

    it('enqueues audit_log events for all active org configs', async () => {
      const auditPayload = {
        orgId,
        action: 'user.login',
        userId: uuidv4(),
        ip: '1.2.3.4',
      };

      mockDb.query
        .mockResolvedValueOnce({ rows: [splunkConfig, sentinelConfig] })
        .mockResolvedValue({ rows: [] });

      mockEventBus.emit('audit_log', auditPayload);
      await new Promise(setImmediate);

      const insertCalls = mockDb.query.mock.calls.filter((c) =>
        String(c[0]).toUpperCase().includes('INSERT')
      );
      expect(insertCalls.length).toBeGreaterThanOrEqual(2);
    });

    it('does not enqueue events when no active configs exist for org', async () => {
      mockDb.query.mockResolvedValueOnce({ rows: [] }); // no configs

      mockEventBus.emit('anomaly_alert', { orgId: uuidv4(), alertId: uuidv4() });
      await new Promise(setImmediate);

      const insertCalls = mockDb.query.mock.calls.filter((c) =>
        String(c[0]).toUpperCase().includes('INSERT')
      );
      expect(insertCalls.length).toBe(0);
    });

    it('does not enqueue when event mapping disables the event type', async () => {
      const configWithDisabledMapping = makeSiemConfig({
        org_id: orgId,
        event_mapping: {
          anomaly_alert: { enabled: false },
        },
      });
      mockDb.query
        .mockResolvedValueOnce({ rows: [configWithDisabledMapping] })
        .mockResolvedValue({ rows: [] });

      mockEventBus.emit('anomaly_alert', { orgId, alertId: uuidv4() });
      await new Promise(setImmediate);

      const insertCalls = mockDb.query.mock.calls.filter((c) =>
        String(c[0]).toUpperCase().includes('INSERT')
      );
      expect(insertCalls.length).toBe(0);
    });

    it('skips disabled siem configs', async () => {
      const disabledConfig = makeSiemConfig({ org_id: orgId, enabled: false });
      mockDb.query
        .mockResolvedValueOnce({ rows: [disabledConfig] })
        .mockResolvedValue({ rows: [] });

      mockEventBus.emit('anomaly_alert', { orgId, alertId: uuidv4() });
      await new Promise(setImmediate);

      const insertCalls = mockDb.query.mock.calls.filter((c) =>
        String(c[0]).toUpperCase().includes('INSERT')
      );
      expect(insertCalls.length).toBe(0);
    });

    it('handles db errors during config fetch without crashing', async () => {
      mockDb.query.mockRejectedValueOnce(new Error('DB connection lost'));

      expect(() => {
        mockEventBus.emit('anomaly_alert', { orgId, alertId: uuidv4() });
      }).not.toThrow();

      await new Promise(setImmediate);
      // Worker should still be running (no unhandled rejection)
    });
  });

  // ── processQueue ─────────────────────────────────────────────────────────────

  describe('processQueue()', () => {
    it('does nothing when queue is empty', async () => {
      mockDb.query.mockResolvedValueOnce({ rows: [] }); // no pending rows

      await worker.processQueue();

      expect(mockSplunkSendBatch).not.toHaveBeenCalled();
      expect(mockSentinelSendBatch).not.toHaveBeenCalled();
    });

    it('processes pending events in batches', async () => {
      const configId = uuidv4();
      const siemConfig = makeSiemConfig({ id: configId });
      const rows = Array.from({ length: 5 }, () =>
        makeQueueRow({ siem_config_id: configId })
      );

      mockDb.query
        .mockResolvedValueOnce({ rows }) // fetch pending
        .mockResolvedValueOnce({ rows: [siemConfig] }) // fetch config for configId
        .mockResolvedValue({ rows: [] }); // status updates

      mockSplunkSendBatch.mockResolvedValueOnce(undefined);

      await worker.processQueue();

      expect(mockSplunkSendBatch).toHaveBeenCalledTimes(1);
      const [events] = mockSplunkSendBatch.mock.calls[0];
      expect(events).toHaveLength(5);
    });

    it('groups events by siem_config_id before sending', async () => {
      const configId1 = uuidv4();
      const configId2 = uuidv4();
      const config1 = makeSiemConfig({ id: configId1 });
      const config2 = makeSiemConfig({ id: configId2, provider: 'sentinel',
        credentials_enc: 'enc:{"tenantId":"t","clientId":"c","clientSecret":"s"}',
        endpoint_config: {
          workspaceId: 'ws-id',
          dcrImmutableId: 'dcr-id',
          dcrStreamName: 'Custom-ContinuumEvents',
          region: 'eastus',
        },
      });

      const rows = [
        makeQueueRow({ siem_config_id: configId1 }),
        makeQueueRow({ siem_config_id: configId2 }),
        makeQueueRow({ siem_config_id: configId1 }),
      ];

      mockDb.query
        .mockResolvedValueOnce({ rows }) // fetch pending
        .mockResolvedValueOnce({ rows: [config1] }) // fetch config1
        .mockResolvedValueOnce({ rows: [] }) // update sent for config1 batch
        .mockResolvedValueOnce({ rows: [config2] }) // fetch config2
        .mockResolvedValue({ rows: [] }); // update sent for config2 batch

      mockSplunkSendBatch.mockResolvedValue(undefined);
      mockSentinelSendBatch.mockResolvedValue(undefined);

      await worker.processQueue();

      expect(mockSplunkSendBatch).toHaveBeenCalledTimes(1);
      expect(mockSentinelSendBatch).toHaveBeenCalledTimes(1);

      const splunkEvents = mockSplunkSendBatch.mock.calls[0][0];
      expect(splunkEvents).toHaveLength(2);

      const sentinelEvents = mockSentinelSendBatch.mock.calls[0][0];
      expect(sentinelEvents).toHaveLength(1);
    });

    it('marks events as "sent" after successful send', async () => {
      const configId = uuidv4();
      const siemConfig = makeSiemConfig({ id: configId });
      const row = makeQueueRow({ siem_config_id: configId, id: uuidv4() });

      mockDb.query
        .mockResolvedValueOnce({ rows: [row] })
        .mockResolvedValueOnce({ rows: [siemConfig] })
        .mockResolvedValue({ rows: [] });

      mockSplunkSendBatch.mockResolvedValueOnce(undefined);

      await worker.processQueue();

      // Find the UPDATE call that sets status to 'sent'
      const updateCalls = mockDb.query.mock.calls.filter(
        (c) =>
          String(c[0]).toUpperCase().includes('UPDATE') &&
          (String(c[0]).includes('sent') || (c[1] && c[1].includes && c[1].includes('sent')))
      );
      expect(updateCalls.length).toBeGreaterThanOrEqual(1);
    });

    it('marks events as "sending" before attempting send', async () => {
      const configId = uuidv4();
      const siemConfig = makeSiemConfig({ id: configId });
      const row = makeQueueRow({ siem_config_id: configId });

      let sendingUpdateSeen = false;

      mockDb.query.mockImplementation(async (sql: string, params?: unknown[]) => {
        const s = String(sql).toUpperCase();
        if (s.includes('UPDATE') && params) {
          const paramStr = JSON.stringify(params);
          if (paramStr.includes('sending')) {
            sendingUpdateSeen = true;
          }
        }
        if (s.includes('SELECT') && s.includes('siem_event_queue') && !sendingUpdateSeen) {
          return { rows: [row] };
        }
        if (s.includes('SELECT') && s.includes('siem_configs')) {
          return { rows: [siemConfig] };
        }
        return { rows: [] };
      });

      mockSplunkSendBatch.mockResolvedValueOnce(undefined);

      await worker.processQueue();

      expect(sendingUpdateSeen).toBe(true);
    });

    it('respects BATCH_SIZE when processing', async () => {
      const configId = uuidv4();
      const siemConfig = makeSiemConfig({ id: configId });
      // Create more than BATCH_SIZE rows
      const rows = Array.from({ length: BATCH_SIZE + 5 }, () =>
        makeQueueRow({ siem_config_id: configId })
      );

      mockDb.query
        .mockResolvedValueOnce({ rows: rows.slice(0, BATCH_SIZE) }) // only BATCH_SIZE returned
        .mockResolvedValueOnce({ rows: [siemConfig] })
        .mockResolvedValue({ rows: [] });

      mockSplunkSendBatch.mockResolvedValueOnce(undefined);

      await worker.processQueue();

      const splunkEvents = mockSplunkSendBatch.mock.calls[0][0];
      expect(splunkEvents.length).toBeLessThanOrEqual(BATCH_SIZE);
    });
  });

  // ── Retry logic ──────────────────────────────────────────────────────────────

  describe('retry logic', () => {
    it('increments attempts and schedules retry on transient failure', async () => {
      const configId = uuidv4();
      const siemConfig = makeSiemConfig({ id: configId });
      const row = makeQueueRow({ siem_config_id: configId, attempts: 0 });

      mockDb.query
        .mockResolvedValueOnce({ rows: [row] })
        .mockResolvedValueOnce({ rows: [siemConfig] })
        .mockResolvedValue({ rows: [] });

      mockSplunkSendBatch.mockRejectedValueOnce(new Error('Connection timeout'));

      await worker.processQueue();

      // Should update status to 'failed' and set next_retry_at
      const updateCalls = mockDb.query.mock.calls.filter((c) =>
        String(c[0]).toUpperCase().includes('UPDATE')
      );
      expect(updateCalls.length).toBeGreaterThanOrEqual(1);

      const failedUpdate = updateCalls.find((c) => {
        const paramStr = JSON.stringify(c[1] || []);
        return paramStr.includes('failed') || paramStr.includes('pending');
      });
      expect(failedUpdate).toBeDefined();
    });

    it('uses exponential-style backoff for retry scheduling', async () => {
      const configId = uuidv4();
      const siemConfig = makeSiemConfig({ id: configId });

      const capturedNextRetryValues: Date[] = [];

      for (let attempt = 0; attempt < MAX_ATTEMPTS - 1; attempt++) {
        jest.clearAllMocks();
        const row = makeQueueRow({ siem_config_id: configId, attempts: attempt });

        mockDb.query.mockImplementation(async (sql: string, params?: unknown[]) => {
          const s = String(sql).toUpperCase();
          if (s.includes('SELECT') && s.includes('siem_event_queue')) {
            return { rows: [row] };
          }
          if (s.includes('SELECT') && s.includes('siem_configs')) {
            return { rows: [siemConfig] };
          }
          if (s.includes('UPDATE') && params) {
            // Capture next_retry_at value (expected to be a Date or ISO string)
            const paramArr = params as unknown[];
            const dateParam = paramArr.find(
              (p) => p instanceof Date || (typeof p === 'string' && /\d{4}-\d{2}-\d{2}/.test(p))
            );
            if (dateParam) {
              capturedNextRetryValues.push(new Date(dateParam as string | Date));
            }
          }
          return { rows: [] };
        });

        mockSplunkSendBatch.mockRejectedValueOnce(new Error('timeout'));

        await worker.processQueue();
      }

      // Verify delays are increasing
      if (capturedNextRetryValues.length >= 2) {
        for (let i = 1; i < capturedNextRetryValues.length; i++) {
          const diff1 =
            capturedNextRetryValues[0].getTime() - Date.now();
          const diff2 =
            capturedNextRetryValues[i].getTime() - Date.now();
          // Later retries should have longer delays
          expect(diff2).toBeGreaterThanOrEqual(diff1 - 1000); // allow 1s variance
        }
      }
    });

    it('moves event to dead-letter after MAX_ATTEMPTS failures', async () => {
      const configId = uuidv4();
      const siemConfig = makeSiemConfig({ id: configId });
      const row = makeQueueRow({
        siem_config_id: configId,
        attempts: MAX_ATTEMPTS - 1, // one more failure = dead
        status: 'failed',
      });

      mockDb.query
        .mockResolvedValueOnce({ rows: [row] })
        .mockResolvedValueOnce({ rows: [siemConfig] })
        .mockResolvedValue({ rows: [] });

      mockSplunkSendBatch.mockRejectedValueOnce(new Error('Persistent failure'));

      await worker.processQueue();

      // Check that 'dead' status was set
      const updateCalls = mockDb.query.mock.calls.filter((c) =>
        String(c[0]).toUpperCase().includes('UPDATE')
      );

      const deadUpdate = updateCalls.find((c) => {
        const paramStr = JSON.stringify(c[1] || []);
        return paramStr.includes('dead');
      });
      expect(deadUpdate).toBeDefined();
    });

    it('stores error message in last_error on failure', async () => {
      const configId = uuidv4();
      const siemConfig = makeSiemConfig({ id: configId });
      const row = makeQueueRow({ siem_config_id: configId, attempts: 0 });
      const errorMessage = 'HEC token invalid - 401 Unauthorized';

      mockDb.query
        .mockResolvedValueOnce({ rows: [row] })
        .mockResolvedValueOnce({ rows: [siemConfig] })
        .mockResolvedValue({ rows: [] });

      mockSplunkSendBatch.mockRejectedValueOnce(new Error(errorMessage));

      await worker.processQueue();

      const updateCalls = mockDb.query.mock.calls.filter((c) =>
        String(c[0]).toUpperCase().includes('UPDATE')
      );

      const errorUpdate = updateCalls.find((c) => {
        const paramStr = JSON.stringify(c[1] || []);
        return paramStr.includes(errorMessage);
      });
      expect(errorUpdate).toBeDefined();
    });

    it('does not retry events already in dead status', async () => {
      const configId = uuidv4();
      // Dead events should not appear in queue query (filtered by status)
      mockDb.query.mockResolvedValueOnce({ rows: [] }); // empty - dead events filtered out

      await worker.processQueue();

      expect(mockSplunkSendBatch).not.toHaveBeenCalled();
    });

    it('sets next_retry_at using RETRY_DELAYS_MS[attempts]', async () => {
      const configId = uuidv4();
      const siemConfig = makeSiemConfig({ id: configId });
      const attemptNum = 1;
      const row = makeQueueRow({
        siem_config_id: configId,
        attempts: attemptNum,
        status: 'failed',
      });

      const beforeCall = Date.now();

      mockDb.query
        .mockResolvedValueOnce({ rows: [row] })
        .mockResolvedValueOnce({ rows: [siemConfig] })
        .mockResolvedValue({ rows: [] });

      mockSplunkSendBatch.mockRejectedValueOnce(new Error('timeout'));

      await worker.processQueue();

      const afterCall = Date.now();
      const expectedDelay = RETRY_DELAYS_MS[attemptNum] ?? RETRY_DELAYS_MS[RETRY_DELAYS_MS.length - 1];

      const updateCalls = mockDb.query.mock.calls.filter((c) =>
        String(c[0]).toUpperCase().includes('UPDATE')
      );

      // Find an update with a future timestamp
      let foundFutureTimestamp = false;
      for (const call of updateCalls) {
        const params = (call[1] || []) as unknown[];
        for (const param of params) {
          if (param instanceof Date || (typeof param === 'string' && /\d{4}-\d{2}-\d{2}T/.test(param as string))) {
            const ts = new Date(param as string | Date).getTime();
            if (ts > beforeCall + expectedDelay - 2000 && ts < afterCall + expectedDelay + 2000) {
              foundFutureTimestamp = true;
            }
          }
        }
      }
      expect(foundFutureTimestamp).toBe(true);
    });
  });

  // ── Dead-letter handling ──────────────────────────────────────────────────────

  describe('dead-letter handling', () => {
    it('getDeadLetterEvents() returns events with status=dead', async () => {
      const deadRows = [
        makeQueueRow({ status: 'dead', attempts: MAX_ATTEMPTS, last_error: 'Persistent error' }),
        makeQueueRow({ status: 'dead', attempts: MAX_ATTEMPTS, last_error: 'Another error' }),
      ];

      mockDb.query.mockResolvedValueOnce({ rows: deadRows });

      const result = await worker.getDeadLetterEvents({ limit: 50, offset: 0 });

      expect(result).toHaveLength(2);
      expect(result[0].status).toBe('dead');
      expect(result[1].status).toBe('dead');

      // Verify query filters by status='dead'
      const queryCall = mockDb.query.mock.calls[0];
      const sql = String(queryCall[0]);
      expect(sql.toLowerCase()).toMatch(/dead/);
    });

    it('getDeadLetterEvents() supports pagination via limit/offset', async () => {
      mockDb.query.mockResolvedValueOnce({ rows: [] });

      await worker.getDeadLetterEvents({ limit: 10, offset: 20 });

      const queryCall = mockDb.query.mock.calls[0];
      const params = queryCall[1] as unknown[];
      expect(params).toContain(10);
      expect(params).toContain(20);
    });

    it('requeueDeadLetter() resets status to pending and clears attempts', async () => {
      const eventId = uuidv4();
      mockDb.query.mockResolvedValueOnce({ rows: [makeQueueRow({ id: eventId, status: 'dead' })] });

      await worker.requeueDeadLetter(eventId);

      const updateCall = mockDb.query.mock.calls.find((c) =>
        String(c[0]).toUpperCase().includes('UPDATE')
      );
      expect(updateCall).toBeDefined();

      const paramStr = JSON.stringify(updateCall![1] || []);
      expect(paramStr).toMatch(/pending/);
      // Attempts should be reset (0 or not present as non-zero)
      expect(paramStr).toMatch(/0/);
    });

    it('requeueDeadLetter() throws if event not found', async () => {
      mockDb.query.mockResolvedValueOnce({ rows: [] }); // event not found

      await expect(worker.requeueDeadLetter(uuidv4())).rejects.toThrow();
    });

    it('requeueDeadLetter() throws if event is not in dead status', async () => {
      const eventId = uuidv4();
      mockDb.query.mockResolvedValueOnce({
        rows: [makeQueueRow({ id: eventId, status: 'pending' })],
      });

      await expect(worker.requeueDeadLetter(eventId)).rejects.toThrow();
    });

    it('purgeDeadLetterEvents() deletes dead events older than given age', async () => {
      mockDb.query.mockResolvedValueOnce({ rows: [], rowCount: 3 });

      const olderThanMs = 7 * 24 * 60 * 60 * 1000; // 7 days
      const result = await worker.purgeDeadLetterEvents(olderThanMs);

      expect(typeof result).toBe('number');

      const deleteCall = mockDb.query.mock.calls.find((c) =>
        String(c[0]).toUpperCase().includes('DELETE') ||
        (String(c[0]).toUpperCase().includes('UPDATE') && String(c[0]).includes('dead'))
      );
      expect(deleteCall).toBeDefined();
    });
  });

  // ── Batch processing ─────────────────────────────────────────────────────────

  describe('batch processing', () => {
    it('sends all events in a single adapter call per config', async () => {
      const configId = uuidv4();
      const siemConfig = makeSiemConfig({ id: configId });
      const rows = [
        makeQueueRow({ siem_config_id: configId, event_type: 'anomaly_alert' }),
        makeQueueRow({ siem_config_id: configId, event_type: 'audit_log' }),
        makeQueueRow({ siem_config_id: configId, event_type: 'login' }),
      ];

      mockDb.query
        .mockResolvedValueOnce({ rows })
        .mockResolvedValueOnce({ rows: [siemConfig] })
        .mockResolvedValue({ rows: [] });

      mockSplunkSendBatch.mockResolvedValueOnce(undefined);

      await worker.processQueue();

      expect(mockSplunkSendBatch).toHaveBeenCalledTimes(1);
      const [sentEvents] = mockSplunkSendBatch.mock.calls[0];
      expect(sentEvents).toHaveLength(3);
    });

    it('passes correct eventMapping from config to adapter', async () => {
      const configId = uuidv4();
      const eventMapping = {
        anomaly_alert: { enabled: true, splunkIndex: 'security', splunkSourcetype: 'alert' },
      };
      const siemConfig = makeSiemConfig({ id: configId, event_mapping: eventMapping });
      const row = makeQueueRow({ siem_config_id: configId, event_type: 'anomaly_alert' });

      mockDb.query
        .mockResolvedValueOnce({ rows: [row] })
        .mockResolvedValueOnce({ rows: [siemConfig] })
        .mockResolvedValue({ rows: [] });

      mockSplunkSendBatch.mockResolvedValueOnce(undefined);

      await worker.processQueue();

      expect(mockSplunkSendBatch).toHaveBeenCalledTimes(1);
      const [, passedMapping] = mockSplunkSendBatch.mock.calls[0];
      expect(passedMapping).toEqual(eventMapping);
    });

    it('decrypts credentials before passing to adapter', async () => {
      const configId = uuidv4();
      const rawCredentials = { hecToken: 'super-secret-token' };
      const encryptedCreds = `enc:${JSON.stringify(rawCredentials)}`;
      const siemConfig = makeSiemConfig({ id: configId, credentials_enc: encryptedCreds });
      const row = makeQueueRow({ siem_config_id: configId });

      mockDb.query
        .mockResolvedValueOnce({ rows: [row] })
        .mockResolvedValueOnce({ rows: [siemConfig] })
        .mockResolvedValue({ rows: [] });

      mockSplunkSendBatch.mockResolvedValueOnce(undefined);

      await worker.processQueue();

      expect(mockDecrypt).toHaveBeenCalledWith(encryptedCreds, expect.any(String));

      // Adapter should be constructed with decrypted credentials
      expect(MockSplunkAdapter).toHaveBeenCalledWith(
        siemConfig.endpoint_config,
        rawCredentials
      );
    });

    it('uses SentinelAdapter for sentinel provider', async () => {
      const configId = uuidv4();
      const rawCredentials = { tenantId: 't', clientId: 'c', clientSecret: 's' };
      const sentinelConfig = makeSiemConfig({
        id: configId,
        provider: 'sentinel',
        credentials_enc: `enc:${JSON.stringify(rawCredentials)}`,
        endpoint_config: {
          workspaceId: 'ws-id',
          dcrImmutableId: 'dcr-id',
          dcrStreamName: 'Custom-ContinuumEvents',
          region: 'eastus',
        },
      });
      const row = makeQueueRow({ siem_config_id: configId });

      mockDb.query
        .mockResolvedValueOnce({ rows: [row] })
        .mockResolvedValueOnce({ rows: [sentinelConfig] })
        .mockResolvedValue({ rows: [] });

      mockSentinelSendBatch.mockResolvedValueOnce(undefined);

      await worker.processQueue();

      expect(MockSentinelAdapter).toHaveBeenCalledWith(
        sentinelConfig.endpoint_config,
        rawCredentials
      );
      expect(mockSentinelSendBatch).toHaveBeenCalledTimes(1);
    });

    it('continues processing other config batches if one fails', async () => {
      const configId1 = uuidv4();
      const configId2 = uuidv4();
      const config1 = makeSiemConfig({ id: configId1 });
      const config2 = makeSiemConfig({ id: configId2 });

      const rows = [
        makeQueueRow({ siem_config_id: configId1 }),
        makeQueueRow({ siem_config_id: configId2 }),
      ];

      mockDb.query
        .mockResolvedValueOnce({ rows })
        .mockResolvedValueOnce({ rows: [config1] })
        .mockResolvedValueOnce({ rows: [] }) // failed update for config1
        .mockResolvedValueOnce({ rows: [config2] })
        .mockResolvedValue({ rows: [] });

      // First batch fails, second succeeds
      mockSplunkSendBatch
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce(undefined);

      await worker.processQueue();

      // Both adapters should have been called
      expect(mockSplunkSendBatch).toHaveBeenCalledTimes(2);
    });

    it('handles JSON parse errors in payload gracefully', async () => {
      const configId = uuidv4();
      const siemConfig = makeSiemConfig({ id: configId });
      // Simulate a row with a non-object payload that might cause issues
      const row = makeQueueRow({
        siem_config_id: configId,
        payload: null, // invalid payload
      });

      mockDb.query
        .mockResolvedValueOnce({ rows: [row] })
        .mockResolvedValueOnce({ rows: [siemConfig] })
        .mockResolvedValue({ rows: [] });

      mockSplunkSendBatch.mockResolvedValueOnce(undefined);

      // Should not throw
      await expect(worker.processQueue()).resolves.not.toThrow();
    });
  });

  // ── Credential decryption ────────────────────────────────────────────────────

  describe('credential decryption', () => {
    it('uses SIEM_ENCRYPTION_KEY when available', async () => {
      const configId = uuidv4();
      const siemConfig = makeSiemConfig({ id: configId });
      const row = makeQueueRow({ siem_config_id: configId });

      mockDb.query
        .mockResolvedValueOnce({ rows: [row] })
        .mockResolvedValueOnce({ rows: [siemConfig] })
        .mockResolvedValue({ rows: [] });

      mockSplunkSendBatch.mockResolvedValueOnce(undefined);

      await worker.processQueue();

      expect(mockDecrypt).toHaveBeenCalledWith(
        siemConfig.credentials_enc,
        mockConfig.SIEM_ENCRYPTION_KEY
      );
    });

    it('falls back to ENCRYPTION_KEY if SIEM_ENCRYPTION_KEY is not set', async () => {
      const originalKey = mockConfig.SIEM_ENCRYPTION_KEY;
      (mockConfig as Record<string, unknown>).SIEM_ENCRYPTION_KEY = undefined;

      const configId = uuidv4();
      const siemConfig = makeSiemConfig({ id: configId });
      const row = makeQueueRow({ siem_config_id: configId });

      mockDb.query
        .mockResolvedValueOnce({ rows: [row] })
        .mockResolvedValueOnce({ rows: [siemConfig] })
        .mockResolvedValue({ rows: [] });

      mockSplunkSendBatch.mockResolvedValueOnce(undefined);
      mockDecrypt.mockReturnValueOnce('{"hecToken":"fallback-tok"}');

      await worker.processQueue();

      expect(mockDecrypt).toHaveBeenCalledWith(
        siemConfig.credentials_enc,
        mockConfig.ENCRYPTION_KEY
      );

      (mockConfig as Record<string, unknown>).SIEM_ENCRYPTION_KEY = originalKey;
    });

    it('moves to dead-letter if credential decryption fails', async () => {
      const configId = uuidv4();
      const siemConfig = makeSiemConfig({ id: configId, credentials_enc: 'corrupted-ciphertext' });
      const row = makeQueueRow({ siem_config_id: configId });

      mockDb.query
        .mockResolvedValueOnce({ rows: [row] })
        .mockResolvedValueOnce({ rows: [siemConfig] })
        .mockResolvedValue({ rows: [] });

      mockDecrypt.mockImplementationOnce(() => {
        throw new Error('Decryption failed: bad key');
      });

      await worker.processQueue();

      // Should mark as dead due to non-retryable error
      const updateCalls = mockDb.query.mock.calls.filter((c) =>
        String(c[0]).toUpperCase().includes('UPDATE')
      );
      const deadOrFailedUpdate = updateCalls.find((c) => {
        const paramStr = JSON.stringify(c[1] || []);
        return paramStr.includes('dead') || paramStr.includes('failed');
      });
      expect(deadOrFailedUpdate).toBeDefined();
    });
  });

  // ── Queue management utilities ───────────────────────────────────────────────

  describe('queue management', () => {
    it('getQueueStats() returns counts by status', async () => {
      mockDb.query.mockResolvedValueOnce({
        rows: [
          { status: 'pending', count: '15' },
          { status: 'sent', count: '200' },
          { status: 'failed', count: '3' },
          { status: 'dead', count: '1' },
        ],
      });

      const stats = await worker.getQueueStats();

      expect(stats).toMatchObject({
        pending: 15,
        sent: 200,
        failed: 3,
        dead: 1,
      });
    });

    it('getQueueStats() returns 0 for missing statuses', async () => {
      mockDb.query.mockResolvedValueOnce({
        rows: [{ status: 'sent', count: '5' }],
      });

      const stats = await worker.getQueueStats();

      expect(stats.pending).toBe(0);
      expect(stats.failed).toBe(0);
      expect(stats.dead).toBe(0);
      expect(stats.sent).toBe(5);
    });

    it('enqueueEvent() inserts a new event row with pending status', async () => {
      const siemConfigId = uuidv4();
      const eventId = uuidv4();

      mockDb.query.mockResolvedValueOnce({
        rows: [{ id: eventId }],
      });

      const result = await worker.enqueueEvent(siemConfigId, 'anomaly_alert', {
        alertId: uuidv4(),
        severity: 'high',
      });

      const insertCall = mockDb.query.mock.calls.find((c) =>
        String(c[0]).toUpperCase().includes('INSERT')
      );
      expect(insertCall).toBeDefined();

      const paramStr = JSON.stringify(insertCall![1] || []);
      expect(paramStr).toContain(siemConfigId);
      expect(paramStr).toMatch(/pending/);

      expect(result).toHaveProperty('id');
    });

    it('fetchActiveConfigs() only returns non-deleted enabled configs', async () => {
      const orgId = uuidv4();
      mockDb.query.mockResolvedValueOnce({
        rows: [makeSiemConfig({ org_id: orgId, enabled: true, deleted_at: null })],
      });

      await worker.fetchActiveConfigs(orgId);

      const queryCall = mockDb.query.mock.calls[0];
      const sql = String(queryCall[0]).toLowerCase();
      // Should filter on enabled and deleted_at
      expect(sql).toMatch(/enabled/);
      expect(sql).toMatch(/deleted_at/);
    });
  });

  // ── Concurrency guard ────────────────────────────────────────────────────────

  describe('concurrency guard', () => {
    it('does not run concurrent processQueue() calls', async () => {
      const configId = uuidv4();
      const siemConfig = makeSiemConfig({ id: configId });
      const row = makeQueueRow({ siem_config_id: configId });

      let resolveFirst: () => void;
      const firstCallPromise = new Promise<void>((res) => {
        resolveFirst = res;
      });

      mockDb.query.mockImplementationOnce(async () => {
        await firstCallPromise;
        return { rows: [row] };
      });

      mockDb.query
        .mockResolvedValueOnce({ rows: [siemConfig] })
        .mockResolvedValue({ rows: [] });

      mockSplunkSendBatch.mockResolvedValue(undefined);

      // Start first call (will be blocked)
      const first = worker.processQueue();

      // Start second call immediately (should be skipped)
      const second = worker.processQueue();

      // Release the first call
      resolveFirst!();

      await Promise.all([first, second]);

      // sendBatch should only have been called once (second call was skipped)
      expect(mockSplunkSendBatch).toHaveBeenCalledTimes(1);
    });
  });

  // ── Adapter selection ─────────────────────────────────────────────────────────

  describe('adapter selection', () => {
    it('creates SplunkAdapter for splunk provider', async () => {
      const configId = uuidv4();
      const siemConfig = makeSiemConfig({ id: configId, provider: 'splunk' });
      const row = makeQueueRow({ siem_config_id: configId });

      mockDb.query
        .mockResolvedValueOnce({ rows: [row] })
        .mockResolvedValueOnce({ rows: [siemConfig] })
        .mockResolvedValue({ rows: [] });

      mockSplunkSendBatch.mockResolvedValueOnce(undefined);

      await worker.processQueue();

      expect(MockSplunkAdapter).toHaveBeenCalled();
      expect(MockSentinelAdapter).not.toHaveBeenCalled();
    });

    it('creates SentinelAdapter for sentinel provider', async () => {
      const configId = uuidv4();
      const sentinelConfig = makeSiemConfig({
        id: configId,
        provider: 'sentinel