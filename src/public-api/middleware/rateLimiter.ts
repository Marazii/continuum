import { Request, Response, NextFunction } from 'express';
import { ApiKey, RATE_LIMIT_CONFIGS } from '../types';

declare global {
  namespace Express {
    interface Request {
      apiKey: ApiKey;
    }
  }
}

export const rateLimitStore: Map<string, { timestamps: number[] }> = new Map();

export function createRateLimiter(): (req: Request, res: Response, next: NextFunction) => void {
  return (req: Request, res: Response, next: NextFunction): void => {
    const apiKey = req.apiKey;

    if (!apiKey) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const config = RATE_LIMIT_CONFIGS[apiKey.tier];
    const { windowMs, max } = config;
    const keyHash = apiKey.key_hash;
    const now = Date.now();
    const windowStart = now - windowMs;

    let entry = rateLimitStore.get(keyHash);
    if (!entry) {
      entry = { timestamps: [] };
      rateLimitStore.set(keyHash, entry);
    }

    // Sliding window: remove timestamps outside the current window
    entry.timestamps = entry.timestamps.filter((ts) => ts > windowStart);

    const current = entry.timestamps.length;
    const remaining = Math.max(0, max - current);

    // Reset time is when the oldest timestamp in the window will expire
    const oldestTimestamp = entry.timestamps.length > 0 ? entry.timestamps[0] : now;
    const resetTime = Math.ceil((oldestTimestamp + windowMs) / 1000);

    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining > 0 ? remaining - 1 : 0));
    res.setHeader('X-RateLimit-Reset', String(resetTime));

    if (current >= max) {
      res.status(429).json({
        error: 'Too Many Requests',
        message: `Rate limit exceeded. You are allowed ${max} requests per ${windowMs / 1000} seconds.`,
        retryAfter: resetTime,
      });
      return;
    }

    entry.timestamps.push(now);

    next();
  };
}