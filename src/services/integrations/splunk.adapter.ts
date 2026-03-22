import axios, { AxiosInstance } from 'axios';
import https from 'https';
import {
  SplunkEndpointConfig,
  SplunkCredentials,
  SiemEventType,
  EventMappingConfig,
  SiemTestResult,
} from '../../types/siem';

export interface SplunkHecEvent {
  time: number;
  host: string;
  source: string;
  sourcetype: string;
  index: string;
  event: Record<string, unknown>;
}

export class SiemAuthError extends Error {
  public readonly statusCode: number;
  public readonly responseBody: unknown;

  constructor(message: string, statusCode: number, responseBody?: unknown) {
    super(message);
    this.name = 'SiemAuthError';
    this.statusCode = statusCode;
    this.responseBody = responseBody;
    Object.setPrototypeOf(this, SiemAuthError.prototype);
  }
}

export class SiemTransportError extends Error {
  public readonly statusCode?: number;
  public readonly responseBody: unknown;

  constructor(message: string, statusCode?: number, responseBody?: unknown) {
    super(message);
    this.name = 'SiemTransportError';
    this.statusCode = statusCode;
    this.responseBody = responseBody;
    Object.setPrototypeOf(this, SiemTransportError.prototype);
  }
}

const REQUEST_TIMEOUT_MS = 15_000;
const DEFAULT_HOST = 'continuum';

export class SplunkAdapter {
  private client: AxiosInstance;
  private config: SplunkEndpointConfig;

  constructor(config: SplunkEndpointConfig, credentials: SplunkCredentials) {
    this.config = config;

    const httpsAgent = config.tlsVerify
      ? undefined
      : new https.Agent({ rejectUnauthorized: false });

    this.client = axios.create({
      baseURL: config.hecUrl,
      timeout: REQUEST_TIMEOUT_MS,
      headers: {
        Authorization: `Splunk ${credentials.hecToken}`,
        'Content-Type': 'application/json',
      },
      ...(httpsAgent ? { httpsAgent } : {}),
    });
  }

  /**
   * Send a single event to Splunk HEC.
   * Throws SiemAuthError on 4xx, SiemTransportError on 5xx or network failure.
   */
  async sendEvent(
    eventType: SiemEventType,
    payload: Record<string, unknown>,
    eventMapping: EventMappingConfig
  ): Promise<void> {
    const mapping = eventMapping[eventType];
    if (mapping && mapping.enabled === false) {
      return;
    }

    const hecEvent = this.buildHecEvent(eventType, payload, eventMapping);
    const body = JSON.stringify(hecEvent);

    try {
      const response = await this.client.post('', body);
      this.assertSuccessfulHecResponse(response.status, response.data);
    } catch (err) {
      this.handleAxiosError(err);
    }
  }

  /**
   * Send a batch of events in a single HEC request.
   * Splunk HEC supports newline-delimited JSON batches (no array wrapper).
   */
  async sendBatch(
    events: Array<{ eventType: SiemEventType; payload: Record<string, unknown> }>,
    eventMapping: EventMappingConfig
  ): Promise<void> {
    const filteredEvents = events.filter(({ eventType }) => {
      const mapping = eventMapping[eventType];
      return !mapping || mapping.enabled !== false;
    });

    if (filteredEvents.length === 0) {
      return;
    }

    const hecEvents = filteredEvents.map(({ eventType, payload }) =>
      this.buildHecEvent(eventType, payload, eventMapping)
    );

    // Splunk HEC batch: newline-delimited JSON objects
    const body = hecEvents.map((e) => JSON.stringify(e)).join('\n');

    try {
      const response = await this.client.post('', body);
      this.assertSuccessfulHecResponse(response.status, response.data);
    } catch (err) {
      this.handleAxiosError(err);
    }
  }

  /**
   * Send a test event to verify connectivity and token.
   * Returns SiemTestResult with latency measurement.
   */
  async testConnection(): Promise<SiemTestResult> {
    const testPayload: Record<string, unknown> = {
      message: 'Continuum SIEM integration connectivity test',
      source: 'continuum',
      test: true,
      timestamp: new Date().toISOString(),
    };

    const hecEvent: SplunkHecEvent = {
      time: Math.floor(Date.now() / 1000),
      host: DEFAULT_HOST,
      source: this.config.source,
      sourcetype: this.config.sourcetype,
      index: this.config.index,
      event: testPayload,
    };

    const start = Date.now();

    try {
      const response = await this.client.post('', JSON.stringify(hecEvent));
      const latencyMs = Date.now() - start;

      // Splunk HEC returns {"text":"Success","code":0} on success
      if (response.data && response.data.code !== 0) {
        return {
          success: false,
          latencyMs,
          error: `Splunk HEC returned non-zero code: ${response.data.code} — ${response.data.text ?? ''}`,
        };
      }

      return {
        success: true,
        latencyMs,
      };
    } catch (err) {
      const latencyMs = Date.now() - start;

      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        const data = err.response?.data;
        const message =
          (data && typeof data === 'object' && 'text' in data
            ? String((data as Record<string, unknown>).text)
            : null) ??
          err.message ??
          'Unknown error';

        return {
          success: false,
          latencyMs,
          error: status ? `HTTP ${status}: ${message}` : `Network error: ${message}`,
        };
      }

      const message = err instanceof Error ? err.message : String(err);
      return {
        success: false,
        latencyMs,
        error: `Unexpected error: ${message}`,
      };
    }
  }

  /**
   * Apply field mapping transforms from EventMappingEntry.
   * - If fieldMap value is a string: rename the key to that string
   * - If fieldMap value is null: delete the field
   */
  private applyFieldMap(
    payload: Record<string, unknown>,
    eventType: SiemEventType,
    eventMapping: EventMappingConfig
  ): Record<string, unknown> {
    const mapping = eventMapping[eventType];
    if (!mapping || !mapping.fieldMap) {
      return { ...payload };
    }

    const fieldMap = mapping.fieldMap;
    const result: Record<string, unknown> = { ...payload };

    for (const [sourceField, targetField] of Object.entries(fieldMap)) {
      if (!(sourceField in result)) {
        continue;
      }

      if (targetField === null) {
        // Drop the field
        delete result[sourceField];
      } else if (typeof targetField === 'string') {
        // Rename: copy value to new key, remove old key
        if (targetField !== sourceField) {
          result[targetField] = result[sourceField];
          delete result[sourceField];
        }
      }
    }

    return result;
  }

  /**
   * Build a SplunkHecEvent from internal payload.
   * Uses eventMapping overrides for index/sourcetype if present.
   */
  private buildHecEvent(
    eventType: SiemEventType,
    payload: Record<string, unknown>,
    eventMapping: EventMappingConfig
  ): SplunkHecEvent {
    const mapping = eventMapping[eventType];
    const mappedPayload = this.applyFieldMap(payload, eventType, eventMapping);

    const index =
      (mapping && mapping.splunkIndex) ? mapping.splunkIndex : this.config.index;
    const sourcetype =
      (mapping && mapping.splunkSourcetype) ? mapping.splunkSourcetype : this.config.sourcetype;

    // Prefer a timestamp from the payload if available
    let time: number;
    if (payload.timestamp && typeof payload.timestamp === 'string') {
      const parsed = Date.parse(payload.timestamp);
      time = isNaN(parsed) ? Math.floor(Date.now() / 1000) : Math.floor(parsed / 1000);
    } else if (payload.timestamp && typeof payload.timestamp === 'number') {
      // Assume it could be epoch ms or epoch s
      const ts = payload.timestamp as number;
      time = ts > 1e10 ? Math.floor(ts / 1000) : ts;
    } else {
      time = Math.floor(Date.now() / 1000);
    }

    return {
      time,
      host: DEFAULT_HOST,
      source: this.config.source,
      sourcetype,
      index,
      event: {
        ...mappedPayload,
        _eventType: eventType,
      },
    };
  }

  /**
   * Assert that the HEC response indicates success.
   * Splunk HEC uses {"text":"Success","code":0} for success.
   */
  private assertSuccessfulHecResponse(status: number, data: unknown): void {
    if (status >= 200 && status < 300) {
      // Even on 200 OK, Splunk may signal a token/index error via the body code
      if (data && typeof data === 'object' && 'code' in data) {
        const hecCode = (data as Record<string, unknown>).code;
        const hecText = (data as Record<string, unknown>).text;
        if (typeof hecCode === 'number' && hecCode !== 0) {
          // Codes 1–10 are generally auth/config issues
          if (hecCode >= 1 && hecCode <= 4) {
            throw new SiemAuthError(
              `Splunk HEC auth/token error (code ${hecCode}): ${hecText ?? 'unknown'}`,
              status,
              data
            );
          }
          throw new SiemTransportError(
            `Splunk HEC error (code ${hecCode}): ${hecText ?? 'unknown'}`,
            status,
            data
          );
        }
      }
      return;
    }

    // Should not normally reach here since axios throws on non-2xx by default,
    // but handle it defensively
    if (status >= 400 && status < 500) {
      throw new SiemAuthError(
        `Splunk HEC returned HTTP ${status}`,
        status,
        data
      );
    }

    throw new SiemTransportError(
      `Splunk HEC returned HTTP ${status}`,
      status,
      data
    );
  }

  /**
   * Handle Axios errors, converting them to typed SIEM errors.
   */
  private handleAxiosError(err: unknown): never {
    if (axios.isAxiosError(err)) {
      // Already converted by assertSuccessfulHecResponse for successful HTTP codes
      // This catches network-level errors and non-2xx that axios throws
      if (err.response) {
        const status = err.response.status;
        const data = err.response.data;
        const message =
          (data && typeof data === 'object' && 'text' in data
            ? String((data as Record<string, unknown>).text)
            : null) ?? err.message;

        if (status >= 400 && status < 500) {
          throw new SiemAuthError(
            `Splunk HEC HTTP ${status}: ${message}`,
            status,
            data
          );
        }

        throw new SiemTransportError(
          `Splunk HEC HTTP ${status}: ${message}`,
          status,
          data
        );
      }

      // Network error (no response)
      throw new SiemTransportError(
        `Splunk HEC network error: ${err.message}`,
        undefined,
        undefined
      );
    }

    // Re-throw SiemAuthError / SiemTransportError unchanged
    if (err instanceof SiemAuthError || err instanceof SiemTransportError) {
      throw err;
    }

    // Unknown error
    const message = err instanceof Error ? err.message : String(err);
    throw new SiemTransportError(`Splunk HEC unexpected error: ${message}`);
  }
}