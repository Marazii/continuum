'use strict';

const https = require('https');
const http = require('http');
const { URL } = require('url');

const SDK_VERSION = '1.0.0';
const DEFAULT_BASE_URL = 'https://api.lmef.io';

class LmefError extends Error {
  constructor(message, statusCode, body) {
    super(message);
    this.name = 'LmefError';
    this.statusCode = statusCode;
    this.body = body;
  }
}

class LmefAuthenticationError extends LmefError {
  constructor(message, statusCode, body) {
    super(message, statusCode, body);
    this.name = 'LmefAuthenticationError';
  }
}

class LmefRateLimitError extends LmefError {
  constructor(message, statusCode, body, retryAfter) {
    super(message, statusCode, body);
    this.name = 'LmefRateLimitError';
    this.retryAfter = retryAfter;
  }
}

class LmefNotFoundError extends LmefError {
  constructor(message, statusCode, body) {
    super(message, statusCode, body);
    this.name = 'LmefNotFoundError';
  }
}

class LmefValidationError extends LmefError {
  constructor(message, statusCode, body) {
    super(message, statusCode, body);
    this.name = 'LmefValidationError';
    this.details = (body && body.details) || [];
  }
}

/**
 * LmefClient — JavaScript SDK for the LMEF Public API v1
 *
 * @example
 * const { LmefClient } = require('@lmef/sdk');
 * const client = new LmefClient({ apiKey: 'lmef_your_api_key_here' });
 *
 * // Create a profile
 * const profile = await client.profiles.create({ factual_profile: { name: 'Alice' } });
 *
 * // Retrieve a profile
 * const fetched = await client.profiles.get(profile.data.id);
 */
class LmefClient {
  /**
   * @param {object} options
   * @param {string} options.apiKey            - Your LMEF API key (required)
   * @param {string} [options.baseUrl]         - Override the base URL (default: https://api.lmef.io)
   * @param {number} [options.timeout]         - Request timeout in milliseconds (default: 30000)
   * @param {number} [options.maxRetries]      - Number of retries on transient errors (default: 2)
   * @param {object} [options.defaultHeaders]  - Additional headers sent with every request
   */
  constructor(options) {
    if (!options || typeof options !== 'object') {
      throw new Error('LmefClient requires an options object.');
    }
    if (!options.apiKey || typeof options.apiKey !== 'string' || options.apiKey.trim() === '') {
      throw new Error('LmefClient requires a non-empty apiKey string.');
    }

    this._apiKey = options.apiKey.trim();
    this._baseUrl = (options.baseUrl || DEFAULT_BASE_URL).replace(/\/$/, '');
    this._timeout = typeof options.timeout === 'number' ? options.timeout : 30000;
    this._maxRetries = typeof options.maxRetries === 'number' ? options.maxRetries : 2;
    this._defaultHeaders = options.defaultHeaders || {};

    // Bind sub-resources
    this.profiles = new ProfilesResource(this);
  }

  /**
   * Low-level HTTP request helper.
   *
   * @param {string} method   - HTTP method (GET, POST, PUT, DELETE, PATCH)
   * @param {string} path     - API path starting with /
   * @param {object} [body]   - Request body (will be JSON-serialised)
   * @param {object} [query]  - Query string parameters
   * @returns {Promise<object>} Parsed JSON response
   */
  async _request(method, path, body, query) {
    const parsedBase = new URL(this._baseUrl);
    const fullPath = parsedBase.pathname.replace(/\/$/, '') + path;

    let attempt = 0;
    const maxAttempts = this._maxRetries + 1;

    while (attempt < maxAttempts) {
      attempt++;
      try {
        const result = await this._doRequest(method, parsedBase, fullPath, body, query);
        return result;
      } catch (err) {
        const isRetryable =
          err instanceof LmefRateLimitError ||
          (err instanceof LmefError && err.statusCode >= 500);

        if (isRetryable && attempt < maxAttempts) {
          const delay = err instanceof LmefRateLimitError && err.retryAfter
            ? err.retryAfter * 1000
            : Math.min(100 * Math.pow(2, attempt - 1), 5000);
          await _sleep(delay);
          continue;
        }
        throw err;
      }
    }
  }

  _doRequest(method, parsedBase, fullPath, body, query) {
    return new Promise((resolve, reject) => {
      let queryString = '';
      if (query && typeof query === 'object') {
        const params = new URLSearchParams();
        for (const [k, v] of Object.entries(query)) {
          if (v !== undefined && v !== null) {
            params.append(k, String(v));
          }
        }
        queryString = params.toString();
      }

      const requestPath = queryString ? `${fullPath}?${queryString}` : fullPath;

      const isHttps = parsedBase.protocol === 'https:';
      const defaultPort = isHttps ? 443 : 80;
      const port = parsedBase.port ? parseInt(parsedBase.port, 10) : defaultPort;

      const serialisedBody = body !== undefined && body !== null
        ? JSON.stringify(body)
        : null;

      const headers = Object.assign({}, this._defaultHeaders, {
        'Authorization': `Bearer ${this._apiKey}`,
        'Accept': 'application/json',
        'User-Agent': `lmef-js-sdk/${SDK_VERSION} Node.js/${process.version}`,
        'X-Lmef-SDK-Version': SDK_VERSION,
      });

      if (serialisedBody !== null) {
        headers['Content-Type'] = 'application/json';
        headers['Content-Length'] = Buffer.byteLength(serialisedBody);
      }

      const requestOptions = {
        hostname: parsedBase.hostname,
        port,
        path: requestPath,
        method: method.toUpperCase(),
        headers,
      };

      const transport = isHttps ? https : http;

      const req = transport.request(requestOptions, (res) => {
        let rawData = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { rawData += chunk; });
        res.on('end', () => {
          let parsed = null;
          try {
            parsed = rawData.length > 0 ? JSON.parse(rawData) : null;
          } catch (_) {
            parsed = { _raw: rawData };
          }

          const statusCode = res.statusCode;

          if (statusCode === 204) {
            return resolve(null);
          }

          if (statusCode === 401) {
            return reject(new LmefAuthenticationError(
              (parsed && parsed.error) || 'Authentication failed.',
              statusCode,
              parsed
            ));
          }

          if (statusCode === 403) {
            return reject(new LmefAuthenticationError(
              (parsed && parsed.error) || 'Forbidden — API key inactive or expired.',
              statusCode,
              parsed
            ));
          }

          if (statusCode === 404) {
            return reject(new LmefNotFoundError(
              (parsed && parsed.error) || 'Resource not found.',
              statusCode,
              parsed
            ));
          }

          if (statusCode === 422) {
            return reject(new LmefValidationError(
              (parsed && parsed.error) || 'Validation error.',
              statusCode,
              parsed
            ));
          }

          if (statusCode === 429) {
            const retryAfter = res.headers['retry-after']
              ? parseInt(res.headers['retry-after'], 10)
              : null;
            return reject(new LmefRateLimitError(
              (parsed && parsed.error) || 'Rate limit exceeded.',
              statusCode,
              parsed,
              retryAfter
            ));
          }

          if (statusCode >= 400) {
            return reject(new LmefError(
              (parsed && parsed.error) || `HTTP error ${statusCode}.`,
              statusCode,
              parsed
            ));
          }

          resolve(parsed);
        });
      });

      req.on('error', (err) => {
        reject(new LmefError(`Network error: ${err.message}`, null, null));
      });

      req.setTimeout(this._timeout, () => {
        req.destroy();
        reject(new LmefError(`Request timed out after ${this._timeout}ms`, null, null));
      });

      if (serialisedBody !== null) {
        req.write(serialisedBody);
      }

      req.end();
    });
  }
}

/**
 * Profiles resource — maps to /api/public/v1/profiles
 */
class ProfilesResource {
  /**
   * @param {LmefClient} client
   */
  constructor(client) {
    this._client = client;
    this._basePath = '/api/public/v1/profiles';
  }

  /**
   * Create a new LMEF profile.
   *
   * @param {object} input
   * @param {object} [input.factual_profile]         - Factual profile data
   * @param {object} [input.reasoning_style]         - Reasoning style data
   * @param {object} [input.communication_profile]   - Communication profile data
   * @param {object} [input.knowledge_graph]         - Knowledge graph data
   * @param {object} [input.emotional_fingerprint]   - Emotional fingerprint data
   * @param {object} [input.privacy_metadata]        - Privacy metadata
   * @returns {Promise<{ data: object }>} Created profile wrapped in a data envelope
   *
   * @example
   * const result = await client.profiles.create({
   *   factual_profile: { name: 'Alice', occupation: 'Engineer' },
   *   reasoning_style: { style: 'analytical' },
   * });
   * console.log(result.data.id);
   */
  async create(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new LmefValidationError(
        'profiles.create() requires a plain object as input.',
        null,
        null
      );
    }

    const allowed = [
      'factual_profile',
      'reasoning_style',
      'communication_profile',
      'knowledge_graph',
      'emotional_fingerprint',
      'privacy_metadata',
    ];

    const body = {};
    for (const key of allowed) {
      if (input[key] !== undefined) {
        if (typeof input[key] !== 'object' || Array.isArray(input[key]) || input[key] === null) {
          throw new LmefValidationError(
            `profiles.create(): field "${key}" must be a plain object if provided.`,
            null,
            null
          );
        }
        body[key] = input[key];
      }
    }

    const response = await this._client._request('POST', this._basePath, body);
    return response;
  }

  /**
   * Retrieve an LMEF profile by ID.
   *
   * @param {string} profileId - The UUID of the profile to retrieve
   * @returns {Promise<{ data: object }>} Profile wrapped in a data envelope
   *
   * @example
   * const result = await client.profiles.get('550e8400-e29b-41d4-a716-446655440000');
   * console.log(result.data);
   */
  async get(profileId) {
    if (!profileId || typeof profileId !== 'string' || profileId.trim() === '') {
      throw new LmefValidationError(
        'profiles.get() requires a non-empty profileId string.',
        null,
        null
      );
    }

    const safeId = encodeURIComponent(profileId.trim());
    const response = await this._client._request('GET', `${this._basePath}/${safeId}`);
    return response;
  }
}

/**
 * Simple sleep helper
 * @param {number} ms
 * @returns {Promise<void>}
 */
function _sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = {
  LmefClient,
  LmefError,
  LmefAuthenticationError,
  LmefRateLimitError,
  LmefNotFoundError,
  LmefValidationError,
  SDK_VERSION,
};