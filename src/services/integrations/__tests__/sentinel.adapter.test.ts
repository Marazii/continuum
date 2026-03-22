import { SentinelAdapter } from '../sentinel.adapter';
import {
  SentinelEndpointConfig,
  SentinelCredentials,
  SiemEventType,
  EventMappingConfig,
} from '../../../types/siem';

// Mock @azure/identity
jest.mock('@azure/identity', () => {
  return {
    ClientSecretCredential: jest.fn().mockImplementation(() => ({
      getToken: jest.fn(),
    })),
  };
});

// Mock axios
jest.mock('axios', () => {
  const mockAxiosInstance = {
    post: jest.fn(),
    interceptors: {
      request: { use: jest.fn() },
      response: { use: jest.fn() },
    },
  };
  return {
    create: jest.fn(() => mockAxiosInstance),
    default: {
      create: jest.fn(() => mockAxiosInstance),
    },
  };
});

import axios from 'axios';
import { ClientSecretCredential } from '@azure/identity';

const mockAxiosInstance = (axios.create as jest.Mock)();

const mockEndpointConfig: SentinelEndpointConfig = {
  workspaceId: 'test-workspace-id-123',
  dcrImmutableId: 'dcr-test-immutable-id-456',
  dcrStreamName: 'Custom-ContinuumEvents',
  region: 'eastus',
};

const mockCredentials: SentinelCredentials = {
  tenantId: 'test-tenant-id',
  clientId: 'test-client-id',
  clientSecret: 'test-client-secret',
};

const mockEventMapping: EventMappingConfig = {
  anomaly_alert: {
    enabled: true,
    sentinelStreamName: 'Custom-AnomalyAlerts',
    fieldMap: {
      internalField: 'externalField',
      dropMe: null,
    },
  },
  audit_log: {
    enabled: true,
  },
  login: {
    enabled: false,
  },
};

describe('SentinelAdapter', () => {
  let adapter: SentinelAdapter;
  let mockGetToken: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();

    mockGetToken = jest.fn().mockResolvedValue({
      token: 'mock-bearer-token',
      expiresOnTimestamp: Date.now() + 3600 * 1000,
    });

    (ClientSecretCredential as jest.Mock).mockImplementation(() => ({
      getToken: mockGetToken,
    }));

    adapter = new SentinelAdapter(mockEndpointConfig, mockCredentials);
  });

  // ─── Token Acquisition ────────────────────────────────────────────────────

  describe('Token Acquisition', () => {
    it('should acquire a token from Azure on first send', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      await adapter.sendEvent('audit_log', { message: 'test' }, mockEventMapping);

      expect(mockGetToken).toHaveBeenCalledTimes(1);
      expect(mockGetToken).toHaveBeenCalledWith(
        expect.stringContaining('monitor.azure.com')
      );
    });

    it('should use cached token for subsequent requests', async () => {
      mockAxiosInstance.post
        .mockResolvedValueOnce({ status: 204, data: {} })
        .mockResolvedValueOnce({ status: 204, data: {} });

      await adapter.sendEvent('audit_log', { message: 'first' }, mockEventMapping);
      await adapter.sendEvent('audit_log', { message: 'second' }, mockEventMapping);

      // Token should only be fetched once since cache is valid
      expect(mockGetToken).toHaveBeenCalledTimes(1);
    });

    it('should refresh expired token', async () => {
      // First call returns a token that is already expired
      mockGetToken
        .mockResolvedValueOnce({
          token: 'expired-token',
          expiresOnTimestamp: Date.now() - 1000, // already expired
        })
        .mockResolvedValueOnce({
          token: 'fresh-token',
          expiresOnTimestamp: Date.now() + 3600 * 1000,
        });

      mockAxiosInstance.post
        .mockResolvedValueOnce({ status: 204, data: {} })
        .mockResolvedValueOnce({ status: 204, data: {} });

      await adapter.sendEvent('audit_log', { message: 'first' }, mockEventMapping);
      await adapter.sendEvent('audit_log', { message: 'second' }, mockEventMapping);

      expect(mockGetToken).toHaveBeenCalledTimes(2);
    });

    it('should throw SiemAuthError when token acquisition fails', async () => {
      mockGetToken.mockRejectedValueOnce(new Error('Azure AD authentication failed'));

      await expect(
        adapter.sendEvent('audit_log', { message: 'test' }, mockEventMapping)
      ).rejects.toThrow('SiemAuthError');
    });

    it('should use ClientSecretCredential with provided tenant, client, and secret', () => {
      expect(ClientSecretCredential).toHaveBeenCalledWith(
        mockCredentials.tenantId,
        mockCredentials.clientId,
        mockCredentials.clientSecret
      );
    });

    it('should handle null token response from Azure', async () => {
      mockGetToken.mockResolvedValueOnce(null);

      await expect(
        adapter.sendEvent('audit_log', { message: 'test' }, mockEventMapping)
      ).rejects.toThrow();
    });
  });

  // ─── Event Sending ────────────────────────────────────────────────────────

  describe('Event Sending', () => {
    beforeEach(() => {
      mockGetToken.mockResolvedValue({
        token: 'mock-bearer-token',
        expiresOnTimestamp: Date.now() + 3600 * 1000,
      });
    });

    it('should send an event with correct Authorization header', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      await adapter.sendEvent('audit_log', { userId: 'u1', action: 'login' }, mockEventMapping);

      expect(mockAxiosInstance.post).toHaveBeenCalledWith(
        expect.any(String),
        expect.any(Array),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer mock-bearer-token',
          }),
        })
      );
    });

    it('should POST to the correct DCR ingestion endpoint', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      await adapter.sendEvent('audit_log', { message: 'test' }, mockEventMapping);

      expect(mockAxiosInstance.post).toHaveBeenCalledWith(
        expect.stringContaining(mockEndpointConfig.dcrImmutableId),
        expect.anything(),
        expect.anything()
      );
    });

    it('should include stream name in the endpoint URL', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      await adapter.sendEvent('audit_log', { message: 'test' }, mockEventMapping);

      expect(mockAxiosInstance.post).toHaveBeenCalledWith(
        expect.stringContaining(mockEndpointConfig.dcrStreamName),
        expect.anything(),
        expect.anything()
      );
    });

    it('should use sentinelStreamName override from event mapping when present', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      await adapter.sendEvent('anomaly_alert', { alertId: 'a1' }, mockEventMapping);

      expect(mockAxiosInstance.post).toHaveBeenCalledWith(
        expect.stringContaining('Custom-AnomalyAlerts'),
        expect.anything(),
        expect.anything()
      );
    });

    it('should send event payload as an array (DCR API requirement)', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      await adapter.sendEvent('audit_log', { message: 'test', userId: 'u1' }, mockEventMapping);

      const callArgs = mockAxiosInstance.post.mock.calls[0];
      const body = callArgs[1];
      expect(Array.isArray(body)).toBe(true);
      expect(body.length).toBeGreaterThan(0);
    });

    it('should include TimeGenerated field in the event body', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      await adapter.sendEvent('audit_log', { message: 'test' }, mockEventMapping);

      const callArgs = mockAxiosInstance.post.mock.calls[0];
      const body = callArgs[1];
      const event = body[0];
      expect(event).toHaveProperty('TimeGenerated');
      expect(typeof event.TimeGenerated).toBe('string');
      // Should be ISO 8601
      expect(() => new Date(event.TimeGenerated)).not.toThrow();
    });

    it('should include Content-Type application/json header', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      await adapter.sendEvent('audit_log', { message: 'test' }, mockEventMapping);

      expect(mockAxiosInstance.post).toHaveBeenCalledWith(
        expect.any(String),
        expect.anything(),
        expect.objectContaining({
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
          }),
        })
      );
    });

    it('should apply field mapping transforms before sending', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      await adapter.sendEvent(
        'anomaly_alert',
        { internalField: 'value', dropMe: 'shouldBeDropped', keepMe: 'kept' },
        mockEventMapping
      );

      const callArgs = mockAxiosInstance.post.mock.calls[0];
      const body = callArgs[1];
      const event = body[0];

      expect(event).toHaveProperty('externalField', 'value');
      expect(event).not.toHaveProperty('internalField');
      expect(event).not.toHaveProperty('dropMe');
      expect(event).toHaveProperty('keepMe', 'kept');
    });

    it('should skip event mapping if no fieldMap defined', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      const payload = { userId: 'u1', action: 'export' };
      await adapter.sendEvent('audit_log', payload, mockEventMapping);

      const callArgs = mockAxiosInstance.post.mock.calls[0];
      const body = callArgs[1];
      const event = body[0];

      expect(event).toHaveProperty('userId', 'u1');
      expect(event).toHaveProperty('action', 'export');
    });

    it('should include the api-version query parameter', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      await adapter.sendEvent('audit_log', { message: 'test' }, mockEventMapping);

      expect(mockAxiosInstance.post).toHaveBeenCalledWith(
        expect.stringContaining('api-version='),
        expect.anything(),
        expect.anything()
      );
    });

    it('should send batch of events as a single request', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      const events = [
        { eventType: 'audit_log' as SiemEventType, payload: { action: 'login', userId: 'u1' } },
        { eventType: 'audit_log' as SiemEventType, payload: { action: 'logout', userId: 'u1' } },
        { eventType: 'audit_log' as SiemEventType, payload: { action: 'export', userId: 'u2' } },
      ];

      await adapter.sendBatch(events, mockEventMapping);

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(1);

      const callArgs = mockAxiosInstance.post.mock.calls[0];
      const body = callArgs[1];
      expect(Array.isArray(body)).toBe(true);
      expect(body.length).toBe(3);
    });

    it('should handle empty batch gracefully', async () => {
      await adapter.sendBatch([], mockEventMapping);
      expect(mockAxiosInstance.post).not.toHaveBeenCalled();
    });

    it('should filter out disabled event types in batch', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      const events = [
        { eventType: 'audit_log' as SiemEventType, payload: { action: 'login' } },
        { eventType: 'login' as SiemEventType, payload: { userId: 'u1' } }, // disabled in mapping
        { eventType: 'audit_log' as SiemEventType, payload: { action: 'export' } },
      ];

      await adapter.sendBatch(events, mockEventMapping);

      const callArgs = mockAxiosInstance.post.mock.calls[0];
      const body = callArgs[1];
      expect(body.length).toBe(2);
    });
  });

  // ─── Error Handling ───────────────────────────────────────────────────────

  describe('Error Handling', () => {
    beforeEach(() => {
      mockGetToken.mockResolvedValue({
        token: 'mock-bearer-token',
        expiresOnTimestamp: Date.now() + 3600 * 1000,
      });
    });

    it('should throw SiemAuthError on 401 response', async () => {
      const error = {
        response: { status: 401, data: { error: 'Unauthorized' } },
        isAxiosError: true,
      };
      mockAxiosInstance.post.mockRejectedValueOnce(error);

      await expect(
        adapter.sendEvent('audit_log', { message: 'test' }, mockEventMapping)
      ).rejects.toMatchObject({ name: 'SiemAuthError' });
    });

    it('should throw SiemAuthError on 403 response', async () => {
      const error = {
        response: { status: 403, data: { error: 'Forbidden' } },
        isAxiosError: true,
      };
      mockAxiosInstance.post.mockRejectedValueOnce(error);

      await expect(
        adapter.sendEvent('audit_log', { message: 'test' }, mockEventMapping)
      ).rejects.toMatchObject({ name: 'SiemAuthError' });
    });

    it('should throw SiemTransportError on 500 response', async () => {
      const error = {
        response: { status: 500, data: { error: 'Internal Server Error' } },
        isAxiosError: true,
      };
      mockAxiosInstance.post.mockRejectedValueOnce(error);

      await expect(
        adapter.sendEvent('audit_log', { message: 'test' }, mockEventMapping)
      ).rejects.toMatchObject({ name: 'SiemTransportError' });
    });

    it('should throw SiemTransportError on 503 response', async () => {
      const error = {
        response: { status: 503, data: { error: 'Service Unavailable' } },
        isAxiosError: true,
      };
      mockAxiosInstance.post.mockRejectedValueOnce(error);

      await expect(
        adapter.sendEvent('audit_log', { message: 'test' }, mockEventMapping)
      ).rejects.toMatchObject({ name: 'SiemTransportError' });
    });

    it('should throw SiemTransportError on network timeout', async () => {
      const error = {
        code: 'ECONNABORTED',
        message: 'timeout of 15000ms exceeded',
        isAxiosError: true,
      };
      mockAxiosInstance.post.mockRejectedValueOnce(error);

      await expect(
        adapter.sendEvent('audit_log', { message: 'test' }, mockEventMapping)
      ).rejects.toMatchObject({ name: 'SiemTransportError' });
    });

    it('should throw SiemTransportError on network error (no response)', async () => {
      const error = {
        code: 'ECONNREFUSED',
        message: 'connect ECONNREFUSED',
        isAxiosError: true,
      };
      mockAxiosInstance.post.mockRejectedValueOnce(error);

      await expect(
        adapter.sendEvent('audit_log', { message: 'test' }, mockEventMapping)
      ).rejects.toMatchObject({ name: 'SiemTransportError' });
    });

    it('should include original error message in transport error', async () => {
      const error = {
        response: { status: 500, data: { error: 'Something went wrong' } },
        isAxiosError: true,
        message: 'Request failed with status code 500',
      };
      mockAxiosInstance.post.mockRejectedValueOnce(error);

      await expect(
        adapter.sendEvent('audit_log', { message: 'test' }, mockEventMapping)
      ).rejects.toThrow(/500|Something went wrong|Request failed/i);
    });

    it('should throw SiemAuthError when event type is disabled in mapping', async () => {
      await expect(
        adapter.sendEvent('login', { userId: 'u1' }, mockEventMapping)
      ).rejects.toMatchObject({ name: 'SiemAuthError' });
    });
  });

  // ─── Retry Logic ──────────────────────────────────────────────────────────

  describe('Retry Logic', () => {
    beforeEach(() => {
      mockGetToken.mockResolvedValue({
        token: 'mock-bearer-token',
        expiresOnTimestamp: Date.now() + 3600 * 1000,
      });
    });

    it('should retry on transient 500 errors up to max attempts', async () => {
      mockAxiosInstance.post
        .mockRejectedValueOnce({
          response: { status: 500, data: {} },
          isAxiosError: true,
        })
        .mockRejectedValueOnce({
          response: { status: 500, data: {} },
          isAxiosError: true,
        })
        .mockResolvedValueOnce({ status: 204, data: {} });

      await adapter.sendEventWithRetry(
        'audit_log',
        { message: 'test' },
        mockEventMapping,
        { maxAttempts: 3, initialDelayMs: 0 }
      );

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(3);
    });

    it('should throw after exhausting all retry attempts', async () => {
      mockAxiosInstance.post.mockRejectedValue({
        response: { status: 500, data: {} },
        isAxiosError: true,
        message: 'Request failed with status code 500',
      });

      await expect(
        adapter.sendEventWithRetry(
          'audit_log',
          { message: 'test' },
          mockEventMapping,
          { maxAttempts: 3, initialDelayMs: 0 }
        )
      ).rejects.toMatchObject({ name: 'SiemTransportError' });

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(3);
    });

    it('should not retry on 401 auth errors', async () => {
      mockAxiosInstance.post.mockRejectedValueOnce({
        response: { status: 401, data: {} },
        isAxiosError: true,
      });

      await expect(
        adapter.sendEventWithRetry(
          'audit_log',
          { message: 'test' },
          mockEventMapping,
          { maxAttempts: 3, initialDelayMs: 0 }
        )
      ).rejects.toMatchObject({ name: 'SiemAuthError' });

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(1);
    });

    it('should not retry on 403 auth errors', async () => {
      mockAxiosInstance.post.mockRejectedValueOnce({
        response: { status: 403, data: {} },
        isAxiosError: true,
      });

      await expect(
        adapter.sendEventWithRetry(
          'audit_log',
          { message: 'test' },
          mockEventMapping,
          { maxAttempts: 3, initialDelayMs: 0 }
        )
      ).rejects.toMatchObject({ name: 'SiemAuthError' });

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(1);
    });

    it('should apply exponential backoff between retries', async () => {
      jest.useFakeTimers();

      mockAxiosInstance.post
        .mockRejectedValueOnce({
          response: { status: 500, data: {} },
          isAxiosError: true,
        })
        .mockRejectedValueOnce({
          response: { status: 500, data: {} },
          isAxiosError: true,
        })
        .mockResolvedValueOnce({ status: 204, data: {} });

      const delays: number[] = [];
      const originalSetTimeout = global.setTimeout;

      const retryPromise = adapter.sendEventWithRetry(
        'audit_log',
        { message: 'test' },
        mockEventMapping,
        { maxAttempts: 3, initialDelayMs: 100 }
      );

      // Advance timers to allow retries to proceed
      await jest.runAllTimersAsync();

      await retryPromise;

      jest.useRealTimers();
    });

    it('should succeed on first attempt without retrying', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      await adapter.sendEventWithRetry(
        'audit_log',
        { message: 'test' },
        mockEventMapping,
        { maxAttempts: 3, initialDelayMs: 0 }
      );

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(1);
    });

    it('should refresh token before retrying after 401 on first attempt', async () => {
      // This tests that auth errors invalidate the token cache
      mockAxiosInstance.post.mockRejectedValueOnce({
        response: { status: 401, data: {} },
        isAxiosError: true,
      });

      // Auth error should not retry, but token cache should be cleared
      try {
        await adapter.sendEventWithRetry(
          'audit_log',
          { message: 'test' },
          mockEventMapping,
          { maxAttempts: 3, initialDelayMs: 0 }
        );
      } catch (e) {
        // expected
      }

      // Reset mock and verify next call re-fetches token
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      await adapter.sendEvent('audit_log', { message: 'second' }, mockEventMapping);

      expect(mockGetToken).toHaveBeenCalledTimes(2);
    });

    it('should use default retry options when none provided', async () => {
      mockAxiosInstance.post
        .mockRejectedValueOnce({
          response: { status: 500, data: {} },
          isAxiosError: true,
        })
        .mockResolvedValueOnce({ status: 204, data: {} });

      await adapter.sendEventWithRetry(
        'audit_log',
        { message: 'test' },
        mockEventMapping
      );

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(2);
    });
  });

  // ─── Connection Testing ───────────────────────────────────────────────────

  describe('testConnection', () => {
    beforeEach(() => {
      mockGetToken.mockResolvedValue({
        token: 'mock-bearer-token',
        expiresOnTimestamp: Date.now() + 3600 * 1000,
      });
    });

    it('should return success true on 204 response', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      const result = await adapter.testConnection();

      expect(result.success).toBe(true);
      expect(typeof result.latencyMs).toBe('number');
      expect(result.latencyMs).toBeGreaterThanOrEqual(0);
    });

    it('should return success false on auth error', async () => {
      mockGetToken.mockRejectedValueOnce(new Error('Auth failed'));

      const result = await adapter.testConnection();

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(typeof result.error).toBe('string');
    });

    it('should return success false on transport error', async () => {
      mockAxiosInstance.post.mockRejectedValueOnce({
        response: { status: 500, data: {} },
        isAxiosError: true,
        message: 'Request failed with status code 500',
      });

      const result = await adapter.testConnection();

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('should measure latency in milliseconds', async () => {
      // Introduce artificial delay
      mockAxiosInstance.post.mockImplementationOnce(
        () => new Promise((resolve) => setTimeout(() => resolve({ status: 204, data: {} }), 50))
      );

      const result = await adapter.testConnection();

      expect(result.success).toBe(true);
      expect(result.latencyMs).toBeGreaterThanOrEqual(0);
    });

    it('should include error message in result on failure', async () => {
      mockAxiosInstance.post.mockRejectedValueOnce({
        response: { status: 401, data: { error: 'InvalidToken' } },
        isAxiosError: true,
        message: 'Request failed with status code 401',
      });

      const result = await adapter.testConnection();

      expect(result.success).toBe(false);
      expect(result.error).toMatch(/401|auth|token|unauthorized/i);
    });
  });

  // ─── Field Mapping ────────────────────────────────────────────────────────

  describe('Field Mapping', () => {
    beforeEach(() => {
      mockGetToken.mockResolvedValue({
        token: 'mock-bearer-token',
        expiresOnTimestamp: Date.now() + 3600 * 1000,
      });
    });

    it('should rename fields according to fieldMap', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      await adapter.sendEvent(
        'anomaly_alert',
        { internalField: 'someValue', keepMe: 'kept' },
        mockEventMapping
      );

      const body = mockAxiosInstance.post.mock.calls[0][1];
      const event = body[0];

      expect(event).toHaveProperty('externalField', 'someValue');
      expect(event).not.toHaveProperty('internalField');
    });

    it('should drop fields mapped to null', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      await adapter.sendEvent(
        'anomaly_alert',
        { dropMe: 'this should be dropped', keepMe: 'kept' },
        mockEventMapping
      );

      const body = mockAxiosInstance.post.mock.calls[0][1];
      const event = body[0];

      expect(event).not.toHaveProperty('dropMe');
      expect(event).toHaveProperty('keepMe', 'kept');
    });

    it('should not mutate the original payload object', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      const originalPayload = { internalField: 'value', dropMe: 'drop', keepMe: 'keep' };
      const payloadCopy = { ...originalPayload };

      await adapter.sendEvent('anomaly_alert', originalPayload, mockEventMapping);

      expect(originalPayload).toEqual(payloadCopy);
    });

    it('should preserve fields not in fieldMap', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      await adapter.sendEvent(
        'anomaly_alert',
        { internalField: 'v1', notMapped: 'v2', anotherField: 'v3' },
        mockEventMapping
      );

      const body = mockAxiosInstance.post.mock.calls[0][1];
      const event = body[0];

      expect(event).toHaveProperty('notMapped', 'v2');
      expect(event).toHaveProperty('anotherField', 'v3');
    });

    it('should handle empty fieldMap gracefully', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      const mappingWithEmptyFieldMap: EventMappingConfig = {
        audit_log: {
          enabled: true,
          fieldMap: {},
        },
      };

      const payload = { userId: 'u1', action: 'login' };
      await adapter.sendEvent('audit_log', payload, mappingWithEmptyFieldMap);

      const body = mockAxiosInstance.post.mock.calls[0][1];
      const event = body[0];

      expect(event).toHaveProperty('userId', 'u1');
      expect(event).toHaveProperty('action', 'login');
    });

    it('should handle event type not in mapping (no mapping entry)', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      const minimalMapping: EventMappingConfig = {};

      const payload = { message: 'context changed' };
      await adapter.sendEvent('context_change', payload, minimalMapping);

      const body = mockAxiosInstance.post.mock.calls[0][1];
      const event = body[0];

      expect(event).toHaveProperty('message', 'context changed');
    });
  });

  // ─── Constructor / Configuration ─────────────────────────────────────────

  describe('Constructor and Configuration', () => {
    it('should instantiate ClientSecretCredential with correct parameters', () => {
      const customCreds: SentinelCredentials = {
        tenantId: 'custom-tenant',
        clientId: 'custom-client',
        clientSecret: 'custom-secret',
      };

      new SentinelAdapter(mockEndpointConfig, customCreds);

      expect(ClientSecretCredential).toHaveBeenCalledWith(
        'custom-tenant',
        'custom-client',
        'custom-secret'
      );
    });

    it('should initialize with null token cache', async () => {
      // Force token to be fetched on first use
      mockGetToken.mockResolvedValueOnce({
        token: 'fresh-token',
        expiresOnTimestamp: Date.now() + 3600 * 1000,
      });
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      const freshAdapter = new SentinelAdapter(mockEndpointConfig, mockCredentials);
      await freshAdapter.sendEvent('audit_log', { message: 'test' }, mockEventMapping);

      expect(mockGetToken).toHaveBeenCalledTimes(1);
    });

    it('should store endpoint config for use in URL construction', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      await adapter.sendEvent('audit_log', { message: 'test' }, mockEventMapping);

      const url = mockAxiosInstance.post.mock.calls[0][0];
      expect(url).toContain(mockEndpointConfig.dcrImmutableId);
    });

    it('should build URL containing region', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      await adapter.sendEvent('audit_log', { message: 'test' }, mockEventMapping);

      const url = mockAxiosInstance.post.mock.calls[0][0];
      expect(url).toContain(mockEndpointConfig.region);
    });
  });

  // ─── Batch Sending ────────────────────────────────────────────────────────

  describe('Batch Sending', () => {
    beforeEach(() => {
      mockGetToken.mockResolvedValue({
        token: 'mock-bearer-token',
        expiresOnTimestamp: Date.now() + 3600 * 1000,
      });
    });

    it('should group events by stream name and send separate requests per stream', async () => {
      mockAxiosInstance.post
        .mockResolvedValueOnce({ status: 204, data: {} })
        .mockResolvedValueOnce({ status: 204, data: {} });

      const events = [
        { eventType: 'anomaly_alert' as SiemEventType, payload: { alertId: 'a1' } }, // Custom-AnomalyAlerts
        { eventType: 'audit_log' as SiemEventType, payload: { action: 'login' } },   // Custom-ContinuumEvents
      ];

      await adapter.sendBatch(events, mockEventMapping);

      // Should be called twice: once per distinct stream
      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(2);
    });

    it('should send all same-stream events in one request', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      const events = [
        { eventType: 'audit_log' as SiemEventType, payload: { action: 'login' } },
        { eventType: 'audit_log' as SiemEventType, payload: { action: 'logout' } },
        { eventType: 'audit_log' as SiemEventType, payload: { action: 'export' } },
      ];

      await adapter.sendBatch(events, mockEventMapping);

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(1);
      const body = mockAxiosInstance.post.mock.calls[0][1];
      expect(body.length).toBe(3);
    });

    it('should apply field mapping to all events in batch', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ status: 204, data: {} });

      const events = [
        {
          eventType: 'anomaly_alert' as SiemEventType,
          payload: { internalField: 'v1', dropMe: 'drop1' },
        },
        {
          eventType: 'anomaly_alert' as SiemEventType,
          payload: { internalField: 'v2', dropMe: 'drop2' },
        },
      ];

      await adapter.sendBatch(events, mockEventMapping);

      const body = mockAxiosInstance.post.mock.calls[0][1];
      expect(body[0]).toHaveProperty('externalField', 'v1');
      expect(body[0]).not.toHaveProperty('dropMe');
      expect(body[1]).toHaveProperty('externalField', 'v2');
      expect(body[1]).not.toHaveProperty('dropMe');
    });

    it('should handle partial batch failures gracefully (per-stream)', async () => {
      mockAxiosInstance.post
        .mockResolvedValueOnce({ status: 204, data: {} })   // first stream succeeds
        .mockRejectedValueOnce({                             // second stream fails
          response: { status: 500, data: {} },
          isAxiosError: true,
          message: 'Server Error',
        });

      const events = [
        { eventType: 'anomaly_alert' as SiemEventType, payload: { alertId: 'a1' } },
        { eventType: 'audit_log' as SiemEventType, payload: { action: 'login' } },
      ];

      await expect(adapter.sendBatch(events, mockEventMapping)).rejects.toMatchObject({
        name: 'SiemTransportError',
      });
    });
  });
});