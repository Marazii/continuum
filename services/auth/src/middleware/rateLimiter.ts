import rateLimit from 'express-rate-limit';
import { Request, Response } from 'express';

/**
 * Helper to create a standard rate limit exceeded response
 */
const createRateLimitHandler = (message: string) => {
  return (req: Request, res: Response) => {
    res.status(429).json({
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message,
        retryAfter: res.getHeader('Retry-After'),
      },
    });
  };
};

/**
 * Login rate limiter
 * Strict: 10 attempts per 15 minutes per IP
 * Prevents brute-force attacks on login endpoint
 */
export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  standardHeaders: true,    // Return rate limit info in `RateLimit-*` headers
  legacyHeaders: false,     // Disable the `X-RateLimit-*` headers
  keyGenerator: (req: Request): string => {
    // Rate limit by IP address; fall back to a generic key if IP unavailable
    return req.ip ?? req.socket?.remoteAddress ?? 'unknown';
  },
  handler: createRateLimitHandler(
    'Too many login attempts. Please wait 15 minutes before trying again.'
  ),
  skipSuccessfulRequests: false, // Count all requests, including successful ones
  skip: (req: Request): boolean => {
    // Never skip in production; allow skipping in tests via header
    return req.headers['x-skip-rate-limit'] === 'true' &&
      process.env.NODE_ENV === 'test';
  },
});

/**
 * Registration rate limiter
 * Strict: 5 registrations per hour per IP
 * Prevents mass account creation / spam
 */
export const registerRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request): string => {
    return req.ip ?? req.socket?.remoteAddress ?? 'unknown';
  },
  handler: createRateLimitHandler(
    'Too many accounts created from this IP. Please wait 1 hour before trying again.'
  ),
  skipSuccessfulRequests: false,
  skip: (req: Request): boolean => {
    return req.headers['x-skip-rate-limit'] === 'true' &&
      process.env.NODE_ENV === 'test';
  },
});

/**
 * Password reset request rate limiter
 * Very strict: 3 requests per hour per IP
 * Prevents email flooding and enumeration attacks
 */
export const passwordResetRequestRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request): string => {
    return req.ip ?? req.socket?.remoteAddress ?? 'unknown';
  },
  handler: createRateLimitHandler(
    'Too many password reset requests. Please wait 1 hour before trying again.'
  ),
  skipSuccessfulRequests: false,
  skip: (req: Request): boolean => {
    return req.headers['x-skip-rate-limit'] === 'true' &&
      process.env.NODE_ENV === 'test';
  },
});

/**
 * Password reset (token consumption) rate limiter
 * Strict: 5 attempts per 15 minutes per IP
 * Prevents brute-force of reset tokens
 */
export const passwordResetRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request): string => {
    return req.ip ?? req.socket?.remoteAddress ?? 'unknown';
  },
  handler: createRateLimitHandler(
    'Too many password reset attempts. Please wait 15 minutes before trying again.'
  ),
  skipSuccessfulRequests: false,
  skip: (req: Request): boolean => {
    return req.headers['x-skip-rate-limit'] === 'true' &&
      process.env.NODE_ENV === 'test';
  },
});

/**
 * Email verification rate limiter
 * Moderate: 10 attempts per 15 minutes per IP
 * Prevents token enumeration on email verification endpoint
 */
export const emailVerificationRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request): string => {
    return req.ip ?? req.socket?.remoteAddress ?? 'unknown';
  },
  handler: createRateLimitHandler(
    'Too many verification attempts. Please wait 15 minutes before trying again.'
  ),
  skipSuccessfulRequests: true, // Don't penalise successful verifications
  skip: (req: Request): boolean => {
    return req.headers['x-skip-rate-limit'] === 'true' &&
      process.env.NODE_ENV === 'test';
  },
});

/**
 * Token refresh rate limiter
 * Moderate: 30 requests per 15 minutes per IP
 * Allows normal refresh activity while preventing abuse
 */
export const refreshTokenRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request): string => {
    return req.ip ?? req.socket?.remoteAddress ?? 'unknown';
  },
  handler: createRateLimitHandler(
    'Too many token refresh requests. Please wait before trying again.'
  ),
  skipSuccessfulRequests: false,
  skip: (req: Request): boolean => {
    return req.headers['x-skip-rate-limit'] === 'true' &&
      process.env.NODE_ENV === 'test';
  },
});

/**
 * OAuth callback rate limiter
 * Moderate: 20 requests per 15 minutes per IP
 * Prevents abuse of OAuth callback endpoints
 */
export const oauthCallbackRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request): string => {
    return req.ip ?? req.socket?.remoteAddress ?? 'unknown';
  },
  handler: createRateLimitHandler(
    'Too many OAuth requests. Please wait 15 minutes before trying again.'
  ),
  skipSuccessfulRequests: false,
  skip: (req: Request): boolean => {
    return req.headers['x-skip-rate-limit'] === 'true' &&
      process.env.NODE_ENV === 'test';
  },
});

/**
 * Global auth service rate limiter
 * Broad safety net: 100 requests per 15 minutes per IP across all auth endpoints
 * Applied at the router level as a baseline
 */
export const globalAuthRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request): string => {
    return req.ip ?? req.socket?.remoteAddress ?? 'unknown';
  },
  handler: createRateLimitHandler(
    'Too many requests to the authentication service. Please wait 15 minutes before trying again.'
  ),
  skipSuccessfulRequests: false,
  skip: (req: Request): boolean => {
    return req.headers['x-skip-rate-limit'] === 'true' &&
      process.env.NODE_ENV === 'test';
  },
});