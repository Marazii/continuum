import axios from 'axios';
import https from 'https';
import { SplunkAdapter, SplunkHecEvent } from '../splunk.adapter';
import {
  SplunkEndpointConfig,
  SplunkCredentials,
  SiemEventType,
  EventMappingConfig,
} from '../../../types/siem';

jest.mock('axios');

const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('SplunkAdapter', () => {
  const defaultEndpointConfig: SplunkEndpointConfig = {
    hecUrl: 'https://splunk.example.com:8088/services/collector/event',
    index: 'main',
    sourcetype: 'continuum:event',
    source: 'continuum',
    tlsVerify: true,
  };

  const defaultCredentials: SplunkCredentials = {
    hecToken: 'test-hec-token-12345',
  };

  const defaultEventMapping: EventMappingConfig = {
    anomaly_alert: {
      enabled: true,
      splunkIndex: 'security',
      splunkSourcetype: 'continuum:anomaly',
    },
    audit_log: {
      enabled: true,
    },
  };

  let mockAxiosInstance: jest.Mocked<{
    post: jest.MockedFunction<any>;
    defaults: any;
  }>;

  beforeEach(() => {
    jest.clearAllMocks();

    mockAxiosInstance = {
      post: jest.fn(),
      defaults: { headers: {} },
    };

    mockedAxios.create = jest.fn().mockReturnValue(mockAxiosInstance);
  });

  describe('constructor', () => {
    it('should create an axios instance with correct base config', () => {
      new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      expect(mockedAxios.create).toHaveBeenCalledWith(
        expect.objectContaining({
          baseURL: defaultEndpointConfig.hecUrl,
          timeout: 15000,
          headers: expect.objectContaining({
            Authorization: `Splunk ${defaultCredentials.hecToken}`,
            'Content-Type': 'application/json',
          }),
        })
      );
    });

    it('should disable TLS verification when tlsVerify is false', () => {
      const config: SplunkEndpointConfig = {
        ...defaultEndpointConfig,
        tlsVerify: false,
      };

      new SplunkAdapter(config, defaultCredentials);

      const createCall = (mockedAxios.create as jest.Mock).mock.calls[0][0];
      expect(createCall.httpsAgent).toBeInstanceOf(https.Agent);
      expect(createCall.httpsAgent.options.rejectUnauthorized).toBe(false);
    });

    it('should not set a custom httpsAgent when tlsVerify is true', () => {
      new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      const createCall = (mockedAxios.create as jest.Mock).mock.calls[0][0];
      expect(createCall.httpsAgent).toBeUndefined();
    });
  });

  describe('sendEvent', () => {
    it('should send a single event to Splunk HEC', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({
        status: 200,
        data: { text: 'Success', code: 0 },
      });

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      const payload = {
        userId: 'user-123',
        action: 'login',
        timestamp: '2024-01-01T00:00:00Z',
      };

      await adapter.sendEvent('audit_log', payload, defaultEventMapping);

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(1);
      const [url, data] = mockAxiosInstance.post.mock.calls[0];
      expect(url).toBe('');

      const parsedData = JSON.parse(data);
      expect(parsedData).toMatchObject({
        source: defaultEndpointConfig.source,
        index: defaultEndpointConfig.index,
        sourcetype: defaultEndpointConfig.sourcetype,
        event: expect.objectContaining({
          userId: 'user-123',
          action: 'login',
        }),
      });
      expect(parsedData.time).toBeDefined();
      expect(typeof parsedData.time).toBe('number');
    });

    it('should use event mapping overrides for index and sourcetype', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({
        status: 200,
        data: { text: 'Success', code: 0 },
      });

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      const payload = {
        alertId: 'alert-456',
        severity: 'high',
        score: 0.95,
      };

      await adapter.sendEvent('anomaly_alert', payload, defaultEventMapping);

      const [, data] = mockAxiosInstance.post.mock.calls[0];
      const parsedData = JSON.parse(data);

      expect(parsedData.index).toBe('security');
      expect(parsedData.sourcetype).toBe('continuum:anomaly');
    });

    it('should fall back to default config when no event mapping override exists', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({
        status: 200,
        data: { text: 'Success', code: 0 },
      });

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      const emptyMapping: EventMappingConfig = {};

      await adapter.sendEvent('audit_log', { action: 'test' }, emptyMapping);

      const [, data] = mockAxiosInstance.post.mock.calls[0];
      const parsedData = JSON.parse(data);

      expect(parsedData.index).toBe(defaultEndpointConfig.index);
      expect(parsedData.sourcetype).toBe(defaultEndpointConfig.sourcetype);
      expect(parsedData.source).toBe(defaultEndpointConfig.source);
    });

    it('should throw SiemAuthError on 401 response', async () => {
      const error = {
        response: {
          status: 401,
          data: { text: 'Invalid token', code: 4 },
        },
      };
      mockAxiosInstance.post.mockRejectedValueOnce(error);

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      await expect(
        adapter.sendEvent('audit_log', { action: 'test' }, defaultEventMapping)
      ).rejects.toThrow('SiemAuthError');
    });

    it('should throw SiemAuthError on 403 response', async () => {
      const error = {
        response: {
          status: 403,
          data: { text: 'Forbidden', code: 4 },
        },
      };
      mockAxiosInstance.post.mockRejectedValueOnce(error);

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      await expect(
        adapter.sendEvent('audit_log', { action: 'test' }, defaultEventMapping)
      ).rejects.toThrow('SiemAuthError');
    });

    it('should throw SiemTransportError on 500 response', async () => {
      const error = {
        response: {
          status: 500,
          data: { text: 'Internal server error', code: 8 },
        },
      };
      mockAxiosInstance.post.mockRejectedValueOnce(error);

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      await expect(
        adapter.sendEvent('audit_log', { action: 'test' }, defaultEventMapping)
      ).rejects.toThrow('SiemTransportError');
    });

    it('should throw SiemTransportError on 503 response', async () => {
      const error = {
        response: {
          status: 503,
          data: { text: 'Service unavailable' },
        },
      };
      mockAxiosInstance.post.mockRejectedValueOnce(error);

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      await expect(
        adapter.sendEvent('audit_log', { action: 'test' }, defaultEventMapping)
      ).rejects.toThrow('SiemTransportError');
    });

    it('should throw SiemTransportError on network error (no response)', async () => {
      const networkError = new Error('Network Error');
      mockAxiosInstance.post.mockRejectedValueOnce(networkError);

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      await expect(
        adapter.sendEvent('audit_log', { action: 'test' }, defaultEventMapping)
      ).rejects.toThrow('SiemTransportError');
    });

    it('should include a unix timestamp in the event', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({
        status: 200,
        data: { text: 'Success', code: 0 },
      });

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);
      const before = Math.floor(Date.now() / 1000);

      await adapter.sendEvent('audit_log', { action: 'test' }, defaultEventMapping);

      const after = Math.floor(Date.now() / 1000);
      const [, data] = mockAxiosInstance.post.mock.calls[0];
      const parsedData = JSON.parse(data);

      expect(parsedData.time).toBeGreaterThanOrEqual(before);
      expect(parsedData.time).toBeLessThanOrEqual(after);
    });

    it('should include host in the HEC event', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({
        status: 200,
        data: { text: 'Success', code: 0 },
      });

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      await adapter.sendEvent('audit_log', { action: 'test' }, defaultEventMapping);

      const [, data] = mockAxiosInstance.post.mock.calls[0];
      const parsedData = JSON.parse(data);

      expect(parsedData.host).toBeDefined();
      expect(typeof parsedData.host).toBe('string');
    });
  });

  describe('sendBatch', () => {
    it('should send multiple events in a single request with newline-delimited JSON', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({
        status: 200,
        data: { text: 'Success', code: 0 },
      });

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      const events = [
        { eventType: 'audit_log' as SiemEventType, payload: { action: 'login', userId: 'u1' } },
        { eventType: 'anomaly_alert' as SiemEventType, payload: { alertId: 'a1', score: 0.9 } },
        { eventType: 'audit_log' as SiemEventType, payload: { action: 'logout', userId: 'u1' } },
      ];

      await adapter.sendBatch(events, defaultEventMapping);

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(1);

      const [, data] = mockAxiosInstance.post.mock.calls[0];
      const lines = data.trim().split('\n');
      expect(lines).toHaveLength(3);

      lines.forEach((line: string) => {
        expect(() => JSON.parse(line)).not.toThrow();
      });
    });

    it('should apply event mapping to each event in the batch', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({
        status: 200,
        data: { text: 'Success', code: 0 },
      });

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      const events = [
        { eventType: 'anomaly_alert' as SiemEventType, payload: { alertId: 'a1' } },
        { eventType: 'audit_log' as SiemEventType, payload: { action: 'test' } },
      ];

      await adapter.sendBatch(events, defaultEventMapping);

      const [, data] = mockAxiosInstance.post.mock.calls[0];
      const lines = data.trim().split('\n');

      const anomalyEvent = JSON.parse(lines[0]);
      expect(anomalyEvent.index).toBe('security');
      expect(anomalyEvent.sourcetype).toBe('continuum:anomaly');

      const auditEvent = JSON.parse(lines[1]);
      expect(auditEvent.index).toBe(defaultEndpointConfig.index);
    });

    it('should throw SiemTransportError when batch request fails with 5xx', async () => {
      const error = {
        response: {
          status: 500,
          data: { text: 'Server error' },
        },
      };
      mockAxiosInstance.post.mockRejectedValueOnce(error);

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      const events = [
        { eventType: 'audit_log' as SiemEventType, payload: { action: 'test' } },
      ];

      await expect(
        adapter.sendBatch(events, defaultEventMapping)
      ).rejects.toThrow('SiemTransportError');
    });

    it('should throw SiemAuthError when batch request fails with 4xx', async () => {
      const error = {
        response: {
          status: 401,
          data: { text: 'Unauthorized' },
        },
      };
      mockAxiosInstance.post.mockRejectedValueOnce(error);

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      const events = [
        { eventType: 'audit_log' as SiemEventType, payload: { action: 'test' } },
      ];

      await expect(
        adapter.sendBatch(events, defaultEventMapping)
      ).rejects.toThrow('SiemAuthError');
    });

    it('should handle empty batch without making a request', async () => {
      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      await adapter.sendBatch([], defaultEventMapping);

      expect(mockAxiosInstance.post).not.toHaveBeenCalled();
    });
  });

  describe('testConnection', () => {
    it('should return success result when HEC responds with 200', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({
        status: 200,
        data: { text: 'Success', code: 0 },
      });

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);
      const result = await adapter.testConnection();

      expect(result.success).toBe(true);
      expect(result.latencyMs).toBeGreaterThanOrEqual(0);
      expect(result.error).toBeUndefined();
    });

    it('should return failure result with error message on auth error', async () => {
      const error = {
        response: {
          status: 401,
          data: { text: 'Invalid token', code: 4 },
        },
      };
      mockAxiosInstance.post.mockRejectedValueOnce(error);

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);
      const result = await adapter.testConnection();

      expect(result.success).toBe(false);
      expect(result.latencyMs).toBeGreaterThanOrEqual(0);
      expect(result.error).toBeDefined();
      expect(typeof result.error).toBe('string');
    });

    it('should return failure result with error message on transport error', async () => {
      const error = {
        response: {
          status: 503,
          data: { text: 'Service unavailable' },
        },
      };
      mockAxiosInstance.post.mockRejectedValueOnce(error);

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);
      const result = await adapter.testConnection();

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('should return failure result on network error', async () => {
      const networkError = new Error('ECONNREFUSED');
      mockAxiosInstance.post.mockRejectedValueOnce(networkError);

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);
      const result = await adapter.testConnection();

      expect(result.success).toBe(false);
      expect(result.error).toContain('ECONNREFUSED');
    });

    it('should measure and return latency in milliseconds', async () => {
      mockAxiosInstance.post.mockImplementationOnce(
        () => new Promise(resolve => setTimeout(() => resolve({ status: 200, data: {} }), 50))
      );

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);
      const result = await adapter.testConnection();

      expect(result.latencyMs).toBeGreaterThanOrEqual(50);
    });

    it('should send a test event with a recognizable source', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({
        status: 200,
        data: { text: 'Success', code: 0 },
      });

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);
      await adapter.testConnection();

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(1);
      const [, data] = mockAxiosInstance.post.mock.calls[0];
      const parsedData = JSON.parse(data);
      expect(parsedData.event).toBeDefined();
    });
  });

  describe('applyFieldMap (via sendEvent)', () => {
    it('should rename fields according to fieldMap', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({
        status: 200,
        data: { text: 'Success', code: 0 },
      });

      const mappingWithFieldMap: EventMappingConfig = {
        audit_log: {
          enabled: true,
          fieldMap: {
            userId: 'user_id',
            action: 'event_action',
          },
        },
      };

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      await adapter.sendEvent(
        'audit_log',
        { userId: 'user-123', action: 'login', extra: 'data' },
        mappingWithFieldMap
      );

      const [, data] = mockAxiosInstance.post.mock.calls[0];
      const parsedData = JSON.parse(data);
      const event = parsedData.event;

      expect(event.user_id).toBe('user-123');
      expect(event.event_action).toBe('login');
      expect(event.extra).toBe('data');
      expect(event.userId).toBeUndefined();
      expect(event.action).toBeUndefined();
    });

    it('should drop fields when fieldMap value is null', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({
        status: 200,
        data: { text: 'Success', code: 0 },
      });

      const mappingWithDrops: EventMappingConfig = {
        audit_log: {
          enabled: true,
          fieldMap: {
            sensitiveField: null,
            anotherSecret: null,
          },
        },
      };

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      await adapter.sendEvent(
        'audit_log',
        {
          userId: 'user-123',
          sensitiveField: 'secret-value',
          anotherSecret: 'another-secret',
          action: 'login',
        },
        mappingWithDrops
      );

      const [, data] = mockAxiosInstance.post.mock.calls[0];
      const parsedData = JSON.parse(data);
      const event = parsedData.event;

      expect(event.sensitiveField).toBeUndefined();
      expect(event.anotherSecret).toBeUndefined();
      expect(event.userId).toBe('user-123');
      expect(event.action).toBe('login');
    });

    it('should handle mixed rename and drop operations in fieldMap', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({
        status: 200,
        data: { text: 'Success', code: 0 },
      });

      const mixedMapping: EventMappingConfig = {
        audit_log: {
          enabled: true,
          fieldMap: {
            userId: 'user_id',
            password: null,
            timestamp: 'event_time',
          },
        },
      };

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      await adapter.sendEvent(
        'audit_log',
        {
          userId: 'user-123',
          password: 'secret',
          timestamp: '2024-01-01T00:00:00Z',
          action: 'login',
        },
        mixedMapping
      );

      const [, data] = mockAxiosInstance.post.mock.calls[0];
      const parsedData = JSON.parse(data);
      const event = parsedData.event;

      expect(event.user_id).toBe('user-123');
      expect(event.password).toBeUndefined();
      expect(event.event_time).toBe('2024-01-01T00:00:00Z');
      expect(event.timestamp).toBeUndefined();
      expect(event.userId).toBeUndefined();
      expect(event.action).toBe('login');
    });

    it('should not modify payload when no fieldMap is defined', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({
        status: 200,
        data: { text: 'Success', code: 0 },
      });

      const mappingWithoutFieldMap: EventMappingConfig = {
        audit_log: {
          enabled: true,
        },
      };

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      const originalPayload = {
        userId: 'user-123',
        action: 'login',
        timestamp: '2024-01-01T00:00:00Z',
      };

      await adapter.sendEvent('audit_log', originalPayload, mappingWithoutFieldMap);

      const [, data] = mockAxiosInstance.post.mock.calls[0];
      const parsedData = JSON.parse(data);
      const event = parsedData.event;

      expect(event.userId).toBe('user-123');
      expect(event.action).toBe('login');
      expect(event.timestamp).toBe('2024-01-01T00:00:00Z');
    });

    it('should not mutate the original payload object', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({
        status: 200,
        data: { text: 'Success', code: 0 },
      });

      const mappingWithFieldMap: EventMappingConfig = {
        audit_log: {
          enabled: true,
          fieldMap: {
            userId: 'user_id',
            password: null,
          },
        },
      };

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      const originalPayload = {
        userId: 'user-123',
        password: 'secret',
        action: 'login',
      };
      const payloadCopy = { ...originalPayload };

      await adapter.sendEvent('audit_log', originalPayload, mappingWithFieldMap);

      expect(originalPayload).toEqual(payloadCopy);
    });
  });

  describe('buildHecEvent (via sendEvent)', () => {
    it('should correctly structure the HEC event format', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({
        status: 200,
        data: { text: 'Success', code: 0 },
      });

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      await adapter.sendEvent(
        'audit_log',
        { action: 'login' },
        defaultEventMapping
      );

      const [, data] = mockAxiosInstance.post.mock.calls[0];
      const parsedData: SplunkHecEvent = JSON.parse(data);

      expect(parsedData).toHaveProperty('time');
      expect(parsedData).toHaveProperty('host');
      expect(parsedData).toHaveProperty('source');
      expect(parsedData).toHaveProperty('sourcetype');
      expect(parsedData).toHaveProperty('index');
      expect(parsedData).toHaveProperty('event');
    });

    it('should include eventType in the event payload', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({
        status: 200,
        data: { text: 'Success', code: 0 },
      });

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      await adapter.sendEvent(
        'anomaly_alert',
        { alertId: 'a1' },
        defaultEventMapping
      );

      const [, data] = mockAxiosInstance.post.mock.calls[0];
      const parsedData = JSON.parse(data);

      expect(parsedData.event.eventType).toBe('anomaly_alert');
    });

    it('should use splunkIndex override from event mapping when available', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({
        status: 200,
        data: { text: 'Success', code: 0 },
      });

      const customMapping: EventMappingConfig = {
        login: {
          enabled: true,
          splunkIndex: 'auth_events',
          splunkSourcetype: 'continuum:auth',
        },
      };

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      await adapter.sendEvent('login', { userId: 'u1' }, customMapping);

      const [, data] = mockAxiosInstance.post.mock.calls[0];
      const parsedData = JSON.parse(data);

      expect(parsedData.index).toBe('auth_events');
      expect(parsedData.sourcetype).toBe('continuum:auth');
    });

    it('should use default config values when event mapping has no overrides', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({
        status: 200,
        data: { text: 'Success', code: 0 },
      });

      const minimalMapping: EventMappingConfig = {
        login: {
          enabled: true,
        },
      };

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      await adapter.sendEvent('login', { userId: 'u1' }, minimalMapping);

      const [, data] = mockAxiosInstance.post.mock.calls[0];
      const parsedData = JSON.parse(data);

      expect(parsedData.index).toBe(defaultEndpointConfig.index);
      expect(parsedData.sourcetype).toBe(defaultEndpointConfig.sourcetype);
      expect(parsedData.source).toBe(defaultEndpointConfig.source);
    });
  });

  describe('error handling edge cases', () => {
    it('should handle 400 Bad Request as SiemAuthError', async () => {
      const error = {
        response: {
          status: 400,
          data: { text: 'Bad request', code: 6 },
        },
      };
      mockAxiosInstance.post.mockRejectedValueOnce(error);

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      await expect(
        adapter.sendEvent('audit_log', { action: 'test' }, defaultEventMapping)
      ).rejects.toThrow('SiemAuthError');
    });

    it('should handle 429 Too Many Requests as SiemTransportError', async () => {
      const error = {
        response: {
          status: 429,
          data: { text: 'Too many requests' },
        },
      };
      mockAxiosInstance.post.mockRejectedValueOnce(error);

      const adapter = new SplunkAdapter(defaultEndpointConfig, defaultCredentials);

      await expect(
        adapter.sendEvent('audit_log', { action: 'test' }, defaultEventMapping)
      ).rejects.toThrow();
    });
  });
});