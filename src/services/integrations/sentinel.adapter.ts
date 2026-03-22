import axios, { AxiosInstance } from 'axios';
import { ClientSecretCredential } from '@azure/identity';
import {
  SentinelEndpointConfig,
  SentinelCredentials,
  SiemEventType,
  EventMappingConfig,
  SiemTestResult,
} from '../../types/siem';

export class SentinelTransportError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
    public readonly responseBody?: string
  ) {
    super(message);
    this.name = 'SentinelTransportError';
  }
}

export class SentinelAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SentinelAuthError';
  }
}

interface TokenCache {
  token: string;
  expiresAt: number; // Unix epoch ms
}

export class SentinelAdapter {
  private config: SentinelEndpointConfig;
  private credentials: SentinelCredentials;
  private tokenCache: TokenCache | null = null;
  private credential: ClientSecretCredential;

  // Azure Monitor DCR Ingestion API scope
  private static readonly INGESTION_SCOPE =
    'https://monitor.azure.com/.default';

  // Token refresh buffer: refresh 5 minutes before actual expiry
  private static readonly TOKEN_REFRESH_BUFFER_MS = 5 * 60 * 1000;

  // Request timeout in ms
  private static readonly REQUEST_TIMEOUT_MS = 15_000;

  constructor(
    config: SentinelEndpointConfig,
    credentials: SentinelCredentials
  ) {
    this.config = config;
    this.credentials = credentials;
    this.credential = new ClientSecretCredential(
      credentials.tenantId,
      credentials.clientId,
      credentials.clientSecret
    );
  }

  /**
   * Retrieve a valid access token, using the cache if possible.
   * Automatically refreshes when within TOKEN_REFRESH_BUFFER_MS of expiry.
   */
  private async getAccessToken(): Promise<string> {
    const now = Date.now();

    if (
      this.tokenCache !== null &&
      this.tokenCache.expiresAt - SentinelAdapter.TOKEN_REFRESH_BUFFER_MS > now
    ) {
      return this.tokenCache.token;
    }

    try {
      const tokenResponse = await this.credential.getToken(
        SentinelAdapter.INGESTION_SCOPE
      );

      if (!tokenResponse || !tokenResponse.token) {
        throw new SentinelAuthError(
          'Failed to acquire Azure access token: empty token response'
        );
      }

      this.tokenCache = {
        token: tokenResponse.token,
        // expiresOnTimestamp is in ms
        expiresAt: tokenResponse.expiresOnTimestamp,
      };

      return this.tokenCache.token;
    } catch (err) {
      if (err instanceof SentinelAuthError) {
        throw err;
      }
      const message =
        err instanceof Error ? err.message : 'Unknown error acquiring token';
      throw new SentinelAuthError(
        `Failed to acquire Azure access token: ${message}`
      );
    }
  }

  /**
   * Build the DCR ingestion endpoint URL.
   * Format: https://<dcrImmutableId>.<region>.ingest.monitor.azure.com/dataCollectionRules/<dcrImmutableId>/streams/<streamName>?api-version=2023-01-01
   */
  private buildIngestionUrl(streamName: string): string {
    const { dcrImmutableId, region } = this.config;
    return (
      `https://${dcrImmutableId}.${region}.ingest.monitor.azure.com` +
      `/dataCollectionRules/${dcrImmutableId}/streams/${encodeURIComponent(streamName)}` +
      `?api-version=2023-01-01`
    );
  }

  /**
   * Resolve the stream name to use for a given event type.
   * Checks event mapping for per-type override, falls back to config default.
   */
  private resolveStreamName(
    eventType: SiemEventType,
    eventMapping: EventMappingConfig
  ): string {
    const mapping = eventMapping[eventType];
    if (mapping?.sentinelStreamName) {
      return mapping.sentinelStreamName;
    }
    return this.config.dcrStreamName;
  }

  /**
   * Apply field mapping transforms from EventMappingEntry.
   * Renames fields if value is a string, drops fields if value is null.
   */
  private applyFieldMap(
    payload: Record<string, unknown>,
    eventType: SiemEventType,
    eventMapping: EventMappingConfig
  ): Record<string, unknown> {
    const mapping = eventMapping[eventType];
    if (!mapping?.fieldMap) {
      return { ...payload };
    }

    const result: Record<string, unknown> = { ...payload };
    const fieldMap = mapping.fieldMap;

    for (const [sourceField, targetField] of Object.entries(fieldMap)) {
      if (!(sourceField in result)) {
        continue;
      }

      if (targetField === null) {
        // Drop the field
        delete result[sourceField];
      } else if (typeof targetField === 'string') {
        // Rename the field
        result[targetField] = result[sourceField];
        delete result[sourceField];
      }
    }

    return result;
  }

  /**
   * Build a Sentinel log entry from internal payload.
   * Adds TimeGenerated (required by Sentinel) and event metadata.
   */
  private buildLogEntry(
    eventType: SiemEventType,
    payload: Record<string, unknown>,
    eventMapping: EventMappingConfig
  ): Record<string, unknown> {
    const transformed = this.applyFieldMap(payload, eventType, eventMapping);

    return {
      TimeGenerated: new Date().toISOString(),
      EventType: eventType,
      WorkspaceId: this.config.workspaceId,
      ...transformed,
    };
  }

  /**
   * Post log entries to the DCR ingestion endpoint.
   * Throws SentinelAuthError on 401/403, SentinelTransportError on other errors.
   */
  private async postToIngestionEndpoint(
    url: string,
    entries: Record<string, unknown>[]
  ): Promise<void> {
    const token = await this.getAccessToken();

    let responseStatus: number | undefined;
    let responseBody: string | undefined;

    try {
      const response = await axios.post(url, entries, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        timeout: SentinelAdapter.REQUEST_TIMEOUT_MS,
        validateStatus: () => true, // Handle status codes manually
      });

      responseStatus = response.status;
      responseBody =
        typeof response.data === 'string'
          ? response.data
          : JSON.stringify(response.data);

      if (response.status === 204 || response.status === 200) {
        // Success
        return;
      }

      if (response.status === 401 || response.status === 403) {
        // Invalidate token cache on auth failure
        this.tokenCache = null;
        throw new SentinelAuthError(
          `Sentinel authentication failed: HTTP ${response.status} - ${responseBody}`
        );
      }

      if (response.status >= 400 && response.status < 500) {
        throw new SentinelTransportError(
          `Sentinel ingestion client error: HTTP ${response.status}`,
          response.status,
          responseBody
        );
      }

      if (response.status >= 500) {
        throw new SentinelTransportError(
          `Sentinel ingestion server error: HTTP ${response.status}`,
          response.status,
          responseBody
        );
      }

      throw new SentinelTransportError(
        `Sentinel ingestion unexpected status: HTTP ${response.status}`,
        response.status,
        responseBody
      );
    } catch (err) {
      if (
        err instanceof SentinelAuthError ||
        err instanceof SentinelTransportError
      ) {
        throw err;
      }

      // Network/timeout errors
      const message =
        err instanceof Error ? err.message : 'Unknown network error';
      throw new SentinelTransportError(
        `Sentinel ingestion network error: ${message}`,
        responseStatus,
        responseBody
      );
    }
  }

  /**
   * Send a single event to Sentinel via the DCR ingestion API.
   * Throws on failure.
   */
  async sendEvent(
    eventType: SiemEventType,
    payload: Record<string, unknown>,
    eventMapping: EventMappingConfig
  ): Promise<void> {
    const mapping = eventMapping[eventType];
    if (mapping && mapping.enabled === false) {
      // Event type is disabled in mapping; silently skip
      return;
    }

    const streamName = this.resolveStreamName(eventType, eventMapping);
    const url = this.buildIngestionUrl(streamName);
    const logEntry = this.buildLogEntry(eventType, payload, eventMapping);

    await this.postToIngestionEndpoint(url, [logEntry]);
  }

  /**
   * Send a batch of events to Sentinel.
   * Groups events by stream name to minimize HTTP requests.
   * Throws on first failure.
   */
  async sendBatch(
    events: Array<{
      eventType: SiemEventType;
      payload: Record<string, unknown>;
    }>,
    eventMapping: EventMappingConfig
  ): Promise<void> {
    if (events.length === 0) {
      return;
    }

    // Group by stream name
    const streamBatches = new Map<string, Record<string, unknown>[]>();

    for (const { eventType, payload } of events) {
      const mapping = eventMapping[eventType];
      if (mapping && mapping.enabled === false) {
        continue;
      }

      const streamName = this.resolveStreamName(eventType, eventMapping);
      const logEntry = this.buildLogEntry(eventType, payload, eventMapping);

      if (!streamBatches.has(streamName)) {
        streamBatches.set(streamName, []);
      }
      streamBatches.get(streamName)!.push(logEntry);
    }

    // Send each stream batch
    for (const [streamName, entries] of streamBatches) {
      if (entries.length === 0) continue;
      const url = this.buildIngestionUrl(streamName);
      await this.postToIngestionEndpoint(url, entries);
    }
  }

  /**
   * Test connectivity to Sentinel by sending a minimal test event.
   * Returns SiemTestResult with success, latency, and optional error.
   */
  async testConnection(): Promise<SiemTestResult> {
    const start = Date.now();

    try {
      const testPayload: Record<string, unknown> = {
        message: 'EnterpriseShield SIEM connectivity test',
        source: 'continuum',
        testEvent: true,
      };

      const testMapping: EventMappingConfig = {};
      const streamName = this.config.dcrStreamName;
      const url = this.buildIngestionUrl(streamName);
      const logEntry = this.buildLogEntry('audit_log', testPayload, testMapping);

      await this.postToIngestionEndpoint(url, [logEntry]);

      const latencyMs = Date.now() - start;
      return {
        success: true,
        latencyMs,
      };
    } catch (err) {
      const latencyMs = Date.now() - start;
      const error =
        err instanceof Error ? err.message : 'Unknown error during test';
      return {
        success: false,
        latencyMs,
        error,
      };
    }
  }

  /**
   * Invalidate the token cache, forcing a fresh token acquisition on next request.
   * Useful when credentials are rotated.
   */
  invalidateTokenCache(): void {
    this.tokenCache = null;
  }

  /**
   * Check if the current cached token is still valid.
   */
  isTokenCached(): boolean {
    if (this.tokenCache === null) return false;
    const now = Date.now();
    return (
      this.tokenCache.expiresAt - SentinelAdapter.TOKEN_REFRESH_BUFFER_MS > now
    );
  }
}