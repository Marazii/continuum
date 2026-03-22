import { Request, Response, NextFunction } from 'express';
import { createRateLimiter, rateLimitStore } from '../middleware/rateLimiter';
import { ApiKey, ApiKeyTier, RATE_LIMIT_CONFIGS } from '../types';

// Helper to build a mock ApiKey for a given tier
function buildApiKey(tier: ApiKeyTier, keyHash = `hash_${tier}`): ApiKey {
  return {
    id: `id-${tier}`,
    user_id: 'user-123',
    key_hash: keyHash,
    key_prefix: 'lmef_abc',
    name: `Test key (${tier})`,
    tier,
    scopes: ['profiles:read', 'profiles:write'],
    is_active: true,
    last_used_at: null,
    expires_at: null,
    created_at: new Date('2024-01-01T00:00:00Z'),
    updated_at: new Date('2024-01-01T00:00:00Z'),
  };
}

// Helper to build a mock Express Request with apiKey attached
function buildRequest(apiKey: ApiKey): Partial<Request> & { apiKey: ApiKey } {
  return {
    apiKey,
  } as any;
}

// Helper to build a mock Express Response with header/status/json spies
function buildResponse(): {
  res: Partial<Response>;
  statusMock: jest.Mock;
  jsonMock: jest.Mock;
  setHeaderMock: jest.Mock;
} {
  const jsonMock = jest.fn();
  const statusMock = jest.fn().mockReturnValue({ json: jsonMock });
  const setHeaderMock = jest.fn();

  const res: Partial<Response> = {
    set: setHeaderMock as any,
    status: statusMock as any,
    json: jsonMock as any,
  };

  return { res, statusMock, jsonMock, setHeaderMock };
}

// Helper: invoke the middleware and return a promise that resolves when next() is called
// or resolves false if next() was not called (i.e., request was rejected)
function invokeMiddleware(
  middleware: (req: Request, res: Response, next: NextFunction) => void,
  req: Partial<Request>,
  res: Partial<Response>
): Promise<boolean> {
  return new Promise((resolve) => {
    const next: NextFunction = () => resolve(true);
    middleware(req as Request, res as Response, next);
    // If status was called (429), next won't be called
    setTimeout(() => resolve(false), 10);
  });
}

describe('createRateLimiter middleware', () => {
  let middleware: (req: Request, res: Response, next: NextFunction) => void;

  beforeEach(() => {
    // Clear the in-memory store before each test
    rateLimitStore.clear();
    middleware = createRateLimiter();
  });

  afterEach(() => {
    rateLimitStore.clear();
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Tier configuration checks
  // ─────────────────────────────────────────────────────────────────────────────

  describe('RATE_LIMIT_CONFIGS', () => {
    it('should define free tier with 100 req/min', () => {
      expect(RATE_LIMIT_CONFIGS.free.max).toBe(100);
      expect(RATE_LIMIT_CONFIGS.free.windowMs).toBe(60_000);
    });

    it('should define pro tier with 1000 req/min', () => {
      expect(RATE_LIMIT_CONFIGS.pro.max).toBe(1000);
      expect(RATE_LIMIT_CONFIGS.pro.windowMs).toBe(60_000);
    });

    it('should define enterprise tier with 10000 req/min', () => {
      expect(RATE_LIMIT_CONFIGS.enterprise.max).toBe(10_000);
      expect(RATE_LIMIT_CONFIGS.enterprise.windowMs).toBe(60_000);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // rateLimitStore is exported and starts empty
  // ─────────────────────────────────────────────────────────────────────────────

  describe('rateLimitStore', () => {
    it('should be an instance of Map', () => {
      expect(rateLimitStore).toBeInstanceOf(Map);
    });

    it('should start empty after clear()', () => {
      expect(rateLimitStore.size).toBe(0);
    });

    it('should add an entry per unique key_hash after a request', async () => {
      const apiKey = buildApiKey('free', 'unique-hash-abc');
      const req = buildRequest(apiKey);
      const { res } = buildResponse();

      await invokeMiddleware(middleware, req, res);

      expect(rateLimitStore.has('unique-hash-abc')).toBe(true);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Successful (non-limited) requests — all tiers
  // ─────────────────────────────────────────────────────────────────────────────

  describe('passes request when under limit', () => {
    const tiers: ApiKeyTier[] = ['free', 'pro', 'enterprise'];

    tiers.forEach((tier) => {
      it(`should call next() for first request on ${tier} tier`, async () => {
        const apiKey = buildApiKey(tier);
        const req = buildRequest(apiKey);
        const { res } = buildResponse();
        const nextFn = jest.fn();

        middleware(req as Request, res as Response, nextFn);

        // Allow any async ops
        await new Promise((r) => setTimeout(r, 20));

        expect(nextFn).toHaveBeenCalledTimes(1);
      });
    });

    it('should call next() for the 100th request on free tier (at the limit boundary)', async () => {
      const apiKey = buildApiKey('free', 'free-boundary-hash');
      // Pre-populate store with 99 timestamps
      rateLimitStore.set('free-boundary-hash', {
        timestamps: Array.from({ length: 99 }, () => Date.now()),
      });

      const req = buildRequest(apiKey);
      const { res } = buildResponse();
      const nextFn = jest.fn();

      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));

      expect(nextFn).toHaveBeenCalledTimes(1);
    });

    it('should call next() for the 1000th request on pro tier (at the limit boundary)', async () => {
      const apiKey = buildApiKey('pro', 'pro-boundary-hash');
      rateLimitStore.set('pro-boundary-hash', {
        timestamps: Array.from({ length: 999 }, () => Date.now()),
      });

      const req = buildRequest(apiKey);
      const { res } = buildResponse();
      const nextFn = jest.fn();

      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));

      expect(nextFn).toHaveBeenCalledTimes(1);
    });

    it('should call next() for the 10000th request on enterprise tier (at the limit boundary)', async () => {
      const apiKey = buildApiKey('enterprise', 'enterprise-boundary-hash');
      rateLimitStore.set('enterprise-boundary-hash', {
        timestamps: Array.from({ length: 9999 }, () => Date.now()),
      });

      const req = buildRequest(apiKey);
      const { res } = buildResponse();
      const nextFn = jest.fn();

      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));

      expect(nextFn).toHaveBeenCalledTimes(1);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Rate limit enforcement — 429 responses
  // ─────────────────────────────────────────────────────────────────────────────

  describe('enforces rate limit (429)', () => {
    it('should return 429 when free tier exceeds 100 req/min', async () => {
      const apiKey = buildApiKey('free', 'free-exceed-hash');
      rateLimitStore.set('free-exceed-hash', {
        timestamps: Array.from({ length: 100 }, () => Date.now()),
      });

      const req = buildRequest(apiKey);
      const { res, statusMock, jsonMock } = buildResponse();
      const nextFn = jest.fn();

      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));

      expect(nextFn).not.toHaveBeenCalled();
      expect(statusMock).toHaveBeenCalledWith(429);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({ error: expect.any(String) })
      );
    });

    it('should return 429 when pro tier exceeds 1000 req/min', async () => {
      const apiKey = buildApiKey('pro', 'pro-exceed-hash');
      rateLimitStore.set('pro-exceed-hash', {
        timestamps: Array.from({ length: 1000 }, () => Date.now()),
      });

      const req = buildRequest(apiKey);
      const { res, statusMock, jsonMock } = buildResponse();
      const nextFn = jest.fn();

      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));

      expect(nextFn).not.toHaveBeenCalled();
      expect(statusMock).toHaveBeenCalledWith(429);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({ error: expect.any(String) })
      );
    });

    it('should return 429 when enterprise tier exceeds 10000 req/min', async () => {
      const apiKey = buildApiKey('enterprise', 'enterprise-exceed-hash');
      rateLimitStore.set('enterprise-exceed-hash', {
        timestamps: Array.from({ length: 10_000 }, () => Date.now()),
      });

      const req = buildRequest(apiKey);
      const { res, statusMock, jsonMock } = buildResponse();
      const nextFn = jest.fn();

      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));

      expect(nextFn).not.toHaveBeenCalled();
      expect(statusMock).toHaveBeenCalledWith(429);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({ error: expect.any(String) })
      );
    });

    it('should not call next() when rate limit is exceeded', async () => {
      const apiKey = buildApiKey('free', 'no-next-hash');
      rateLimitStore.set('no-next-hash', {
        timestamps: Array.from({ length: 100 }, () => Date.now()),
      });

      const req = buildRequest(apiKey);
      const { res } = buildResponse();
      const nextFn = jest.fn();

      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));

      expect(nextFn).not.toHaveBeenCalled();
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Sliding window — expired timestamps are pruned
  // ─────────────────────────────────────────────────────────────────────────────

  describe('sliding window behavior', () => {
    it('should ignore timestamps outside the window and allow request', async () => {
      const apiKey = buildApiKey('free', 'sliding-window-hash');
      const now = Date.now();
      const windowMs = RATE_LIMIT_CONFIGS.free.windowMs; // 60_000 ms

      // 100 timestamps that are all OLDER than the window (should be pruned)
      const oldTimestamps = Array.from({ length: 100 }, () => now - windowMs - 1000);
      rateLimitStore.set('sliding-window-hash', { timestamps: oldTimestamps });

      const req = buildRequest(apiKey);
      const { res } = buildResponse();
      const nextFn = jest.fn();

      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));

      // Old timestamps should be pruned; request should succeed
      expect(nextFn).toHaveBeenCalledTimes(1);
    });

    it('should count only timestamps within the current window', async () => {
      const apiKey = buildApiKey('free', 'sliding-count-hash');
      const now = Date.now();
      const windowMs = RATE_LIMIT_CONFIGS.free.windowMs;

      // 50 old (expired) + 50 fresh = 50 active, under the 100 limit
      const oldTimestamps = Array.from({ length: 50 }, () => now - windowMs - 500);
      const freshTimestamps = Array.from({ length: 50 }, () => now - 1000);
      rateLimitStore.set('sliding-count-hash', {
        timestamps: [...oldTimestamps, ...freshTimestamps],
      });

      const req = buildRequest(apiKey);
      const { res } = buildResponse();
      const nextFn = jest.fn();

      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));

      expect(nextFn).toHaveBeenCalledTimes(1);
    });

    it('should block when fresh timestamps equal or exceed max, even if old ones exist', async () => {
      const apiKey = buildApiKey('free', 'sliding-block-hash');
      const now = Date.now();
      const windowMs = RATE_LIMIT_CONFIGS.free.windowMs;

      // 200 old (expired) + 100 fresh = 100 active, AT the limit → should block
      const oldTimestamps = Array.from({ length: 200 }, () => now - windowMs - 500);
      const freshTimestamps = Array.from({ length: 100 }, () => now - 1000);
      rateLimitStore.set('sliding-block-hash', {
        timestamps: [...oldTimestamps, ...freshTimestamps],
      });

      const req = buildRequest(apiKey);
      const { res, statusMock } = buildResponse();
      const nextFn = jest.fn();

      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));

      expect(nextFn).not.toHaveBeenCalled();
      expect(statusMock).toHaveBeenCalledWith(429);
    });

    it('should prune old timestamps from store after a request passes', async () => {
      const apiKey = buildApiKey('free', 'prune-check-hash');
      const now = Date.now();
      const windowMs = RATE_LIMIT_CONFIGS.free.windowMs;

      // 50 old + 10 fresh
      const oldTimestamps = Array.from({ length: 50 }, () => now - windowMs - 100);
      const freshTimestamps = Array.from({ length: 10 }, () => now - 500);
      rateLimitStore.set('prune-check-hash', {
        timestamps: [...oldTimestamps, ...freshTimestamps],
      });

      const req = buildRequest(apiKey);
      const { res } = buildResponse();
      const nextFn = jest.fn();

      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));

      // After the request, store should contain only fresh + the new timestamp
      const stored = rateLimitStore.get('prune-check-hash');
      expect(stored).toBeDefined();
      // 10 fresh + 1 just added = 11 (old ones pruned)
      expect(stored!.timestamps.length).toBe(11);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Response headers
  // ─────────────────────────────────────────────────────────────────────────────

  describe('rate limit response headers', () => {
    it('should set X-RateLimit-Limit header to tier max', async () => {
      const apiKey = buildApiKey('free', 'header-limit-hash');
      const req = buildRequest(apiKey);
      const { res, setHeaderMock } = buildResponse();
      const nextFn = jest.fn();

      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));

      expect(setHeaderMock).toHaveBeenCalledWith(
        expect.objectContaining({
          'X-RateLimit-Limit': RATE_LIMIT_CONFIGS.free.max,
        })
      );
    });

    it('should set X-RateLimit-Remaining header reflecting remaining capacity', async () => {
      const apiKey = buildApiKey('free', 'header-remaining-hash');
      // Pre-populate with 40 fresh timestamps
      rateLimitStore.set('header-remaining-hash', {
        timestamps: Array.from({ length: 40 }, () => Date.now()),
      });

      const req = buildRequest(apiKey);
      const { res, setHeaderMock } = buildResponse();
      const nextFn = jest.fn();

      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));

      // After adding this request: 41 used → remaining = 100 - 41 = 59
      expect(setHeaderMock).toHaveBeenCalledWith(
        expect.objectContaining({
          'X-RateLimit-Remaining': expect.any(Number),
        })
      );

      const callArg = setHeaderMock.mock.calls.find((call) =>
        'X-RateLimit-Remaining' in call[0]
      )?.[0];
      expect(callArg?.['X-RateLimit-Remaining']).toBeGreaterThanOrEqual(0);
    });

    it('should set X-RateLimit-Reset header as a timestamp', async () => {
      const apiKey = buildApiKey('free', 'header-reset-hash');
      const req = buildRequest(apiKey);
      const { res, setHeaderMock } = buildResponse();
      const nextFn = jest.fn();

      const before = Date.now();
      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));
      const after = Date.now();

      const callArg = setHeaderMock.mock.calls.find((call) =>
        'X-RateLimit-Reset' in call[0]
      )?.[0];
      expect(callArg).toBeDefined();

      const resetVal = callArg!['X-RateLimit-Reset'];
      expect(typeof resetVal).toBe('number');
      // Reset should be approximately now + windowMs
      expect(resetVal).toBeGreaterThanOrEqual(before + RATE_LIMIT_CONFIGS.free.windowMs);
      expect(resetVal).toBeLessThanOrEqual(after + RATE_LIMIT_CONFIGS.free.windowMs + 100);
    });

    it('should set headers on 429 response as well', async () => {
      const apiKey = buildApiKey('free', 'header-429-hash');
      rateLimitStore.set('header-429-hash', {
        timestamps: Array.from({ length: 100 }, () => Date.now()),
      });

      const req = buildRequest(apiKey);
      const { res, setHeaderMock, statusMock } = buildResponse();
      const nextFn = jest.fn();

      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));

      expect(statusMock).toHaveBeenCalledWith(429);
      expect(setHeaderMock).toHaveBeenCalled();
    });

    it('should set correct X-RateLimit-Limit for pro tier', async () => {
      const apiKey = buildApiKey('pro', 'header-pro-hash');
      const req = buildRequest(apiKey);
      const { res, setHeaderMock } = buildResponse();
      const nextFn = jest.fn();

      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));

      const callArg = setHeaderMock.mock.calls.find((call) =>
        'X-RateLimit-Limit' in call[0]
      )?.[0];
      expect(callArg?.['X-RateLimit-Limit']).toBe(RATE_LIMIT_CONFIGS.pro.max);
    });

    it('should set correct X-RateLimit-Limit for enterprise tier', async () => {
      const apiKey = buildApiKey('enterprise', 'header-enterprise-hash');
      const req = buildRequest(apiKey);
      const { res, setHeaderMock } = buildResponse();
      const nextFn = jest.fn();

      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));

      const callArg = setHeaderMock.mock.calls.find((call) =>
        'X-RateLimit-Limit' in call[0]
      )?.[0];
      expect(callArg?.['X-RateLimit-Limit']).toBe(RATE_LIMIT_CONFIGS.enterprise.max);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Isolation between different API keys
  // ─────────────────────────────────────────────────────────────────────────────

  describe('per-key isolation', () => {
    it('should track rate limits separately for different key hashes', async () => {
      const key1 = buildApiKey('free', 'isolation-key-1');
      const key2 = buildApiKey('free', 'isolation-key-2');

      // Saturate key1
      rateLimitStore.set('isolation-key-1', {
        timestamps: Array.from({ length: 100 }, () => Date.now()),
      });

      // key1 should be blocked
      const req1 = buildRequest(key1);
      const { res: res1, statusMock: status1 } = buildResponse();
      const next1 = jest.fn();
      middleware(req1 as Request, res1 as Response, next1);
      await new Promise((r) => setTimeout(r, 20));
      expect(next1).not.toHaveBeenCalled();
      expect(status1).toHaveBeenCalledWith(429);

      // key2 should NOT be blocked
      const req2 = buildRequest(key2);
      const { res: res2, statusMock: status2 } = buildResponse();
      const next2 = jest.fn();
      middleware(req2 as Request, res2 as Response, next2);
      await new Promise((r) => setTimeout(r, 20));
      expect(next2).toHaveBeenCalledTimes(1);
      expect(status2).not.toHaveBeenCalledWith(429);
    });

    it('should create separate store entries for each key hash', async () => {
      const keyA = buildApiKey('free', 'separate-key-a');
      const keyB = buildApiKey('pro', 'separate-key-b');

      const nextFn = jest.fn();

      for (const [apiKey] of [[keyA], [keyB]]) {
        const req = buildRequest(apiKey as ApiKey);
        const { res } = buildResponse();
        middleware(req as Request, res as Response, nextFn);
      }

      await new Promise((r) => setTimeout(r, 20));

      expect(rateLimitStore.has('separate-key-a')).toBe(true);
      expect(rateLimitStore.has('separate-key-b')).toBe(true);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Timestamp recording
  // ─────────────────────────────────────────────────────────────────────────────

  describe('timestamp recording', () => {
    it('should add a timestamp entry to the store on each allowed request', async () => {
      const apiKey = buildApiKey('free', 'ts-record-hash');
      const req = buildRequest(apiKey);
      const { res } = buildResponse();
      const nextFn = jest.fn();

      const before = Date.now();
      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));
      const after = Date.now();

      const stored = rateLimitStore.get('ts-record-hash');
      expect(stored).toBeDefined();
      expect(stored!.timestamps.length).toBe(1);
      expect(stored!.timestamps[0]).toBeGreaterThanOrEqual(before);
      expect(stored!.timestamps[0]).toBeLessThanOrEqual(after);
    });

    it('should accumulate timestamps across multiple requests', async () => {
      const apiKey = buildApiKey('free', 'ts-accumulate-hash');

      for (let i = 0; i < 5; i++) {
        const req = buildRequest(apiKey);
        const { res } = buildResponse();
        const nextFn = jest.fn();
        middleware(req as Request, res as Response, nextFn);
        await new Promise((r) => setTimeout(r, 5));
      }

      const stored = rateLimitStore.get('ts-accumulate-hash');
      expect(stored).toBeDefined();
      expect(stored!.timestamps.length).toBe(5);
    });

    it('should NOT add a timestamp when request is rejected (limit exceeded)', async () => {
      const apiKey = buildApiKey('free', 'ts-no-record-hash');
      const initialTimestamps = Array.from({ length: 100 }, () => Date.now());
      rateLimitStore.set('ts-no-record-hash', { timestamps: [...initialTimestamps] });

      const req = buildRequest(apiKey);
      const { res } = buildResponse();
      const nextFn = jest.fn();

      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));

      // Store should still have the same 100 timestamps (or fewer after pruning old ones,
      // but not more — the rejected request should not be recorded)
      const stored = rateLimitStore.get('ts-no-record-hash');
      expect(stored!.timestamps.length).toBeLessThanOrEqual(100);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 429 error response body
  // ─────────────────────────────────────────────────────────────────────────────

  describe('429 error response body', () => {
    it('should include an "error" field in the 429 JSON body', async () => {
      const apiKey = buildApiKey('free', 'body-error-hash');
      rateLimitStore.set('body-error-hash', {
        timestamps: Array.from({ length: 100 }, () => Date.now()),
      });

      const req = buildRequest(apiKey);
      const { res, jsonMock } = buildResponse();
      const nextFn = jest.fn();

      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));

      expect(jsonMock).toHaveBeenCalledTimes(1);
      const body = jsonMock.mock.calls[0][0];
      expect(body).toHaveProperty('error');
      expect(typeof body.error).toBe('string');
      expect(body.error.length).toBeGreaterThan(0);
    });

    it('should optionally include retryAfter or retry_after hint in 429 body', async () => {
      const apiKey = buildApiKey('free', 'retry-after-hash');
      rateLimitStore.set('retry-after-hash', {
        timestamps: Array.from({ length: 100 }, () => Date.now()),
      });

      const req = buildRequest(apiKey);
      const { res, jsonMock } = buildResponse();
      const nextFn = jest.fn();

      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));

      const body = jsonMock.mock.calls[0][0];
      // retryAfter is optional — just verify it's a number if present
      if ('retryAfter' in body) {
        expect(typeof body.retryAfter).toBe('number');
      }
      if ('retry_after' in body) {
        expect(typeof body.retry_after).toBe('number');
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Multiple middleware instances share the same store
  // ─────────────────────────────────────────────────────────────────────────────

  describe('shared store across middleware instances', () => {
    it('should share rateLimitStore between multiple createRateLimiter() instances', async () => {
      const mw1 = createRateLimiter();
      const mw2 = createRateLimiter();

      const apiKey = buildApiKey('free', 'shared-store-hash');

      // Use mw1 to make 50 requests
      for (let i = 0; i < 50; i++) {
        const req = buildRequest(apiKey);
        const { res } = buildResponse();
        mw1(req as Request, res as Response, jest.fn());
      }
      await new Promise((r) => setTimeout(r, 20));

      // mw2 should see those 50 requests in the shared store
      const stored = rateLimitStore.get('shared-store-hash');
      expect(stored).toBeDefined();
      expect(stored!.timestamps.length).toBe(50);

      // mw2 should still allow 50 more before hitting the limit
      const req2 = buildRequest(apiKey);
      const { res: res2 } = buildResponse();
      const next2 = jest.fn();
      mw2(req2 as Request, res2 as Response, next2);
      await new Promise((r) => setTimeout(r, 20));
      expect(next2).toHaveBeenCalledTimes(1);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Edge cases
  // ─────────────────────────────────────────────────────────────────────────────

  describe('edge cases', () => {
    it('should handle first-ever request (store entry does not exist)', async () => {
      const apiKey = buildApiKey('pro', 'brand-new-hash');
      expect(rateLimitStore.has('brand-new-hash')).toBe(false);

      const req = buildRequest(apiKey);
      const { res } = buildResponse();
      const nextFn = jest.fn();

      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));

      expect(nextFn).toHaveBeenCalledTimes(1);
      expect(rateLimitStore.has('brand-new-hash')).toBe(true);
    });

    it('should handle rapid sequential requests without throwing', async () => {
      const apiKey = buildApiKey('enterprise', 'rapid-hash');
      const promises: Promise<void>[] = [];

      for (let i = 0; i < 50; i++) {
        promises.push(
          new Promise((resolve) => {
            const req = buildRequest(apiKey);
            const { res } = buildResponse();
            middleware(req as Request, res as Response, () => resolve());
          })
        );
      }

      await expect(Promise.all(promises)).resolves.not.toThrow();
    });

    it('should use key_hash (not key_prefix or id) as the store key', async () => {
      const apiKey = buildApiKey('free', 'specific-key-hash-value');
      const req = buildRequest(apiKey);
      const { res } = buildResponse();
      const nextFn = jest.fn();

      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));

      // Store should be keyed by key_hash
      expect(rateLimitStore.has('specific-key-hash-value')).toBe(true);
      // Not keyed by id or key_prefix
      expect(rateLimitStore.has(`id-free`)).toBe(false);
      expect(rateLimitStore.has('lmef_abc')).toBe(false);
    });

    it('should remain functional after clearing the store mid-flight', async () => {
      const apiKey = buildApiKey('free', 'clear-mid-hash');

      // Make some requests
      for (let i = 0; i < 10; i++) {
        const req = buildRequest(apiKey);
        const { res } = buildResponse();
        middleware(req as Request, res as Response, jest.fn());
      }
      await new Promise((r) => setTimeout(r, 20));

      // Clear store
      rateLimitStore.clear();

      // Should still work
      const req = buildRequest(apiKey);
      const { res } = buildResponse();
      const nextFn = jest.fn();
      middleware(req as Request, res as Response, nextFn);
      await new Promise((r) => setTimeout(r, 20));

      expect(nextFn).toHaveBeenCalledTimes(1);
    });
  });
});