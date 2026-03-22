import { Request, Response, NextFunction } from 'express';
import { TokenService } from '../services/TokenService';
import { JWTPayload } from '../models/User';

// Extend Express Request to include authenticated user payload
declare global {
  namespace Express {
    interface Request {
      user?: JWTPayload;
    }
  }
}

export class AuthError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode: number = 401, code: string = 'UNAUTHORIZED') {
    super(message);
    this.name = 'AuthError';
    this.statusCode = statusCode;
    this.code = code;
    Object.setPrototypeOf(this, AuthError.prototype);
  }
}

/**
 * Extracts the Bearer token from the Authorization header.
 * Returns null if the header is missing or malformed.
 */
function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers['authorization'];
  if (!authHeader) {
    return null;
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') {
    return null;
  }

  const token = parts[1];
  if (!token || token.trim() === '') {
    return null;
  }

  return token.trim();
}

/**
 * requireAuth middleware
 *
 * Validates the JWT access token present in the Authorization header.
 * Attaches the decoded payload to req.user on success.
 *
 * Expected header format:
 *   Authorization: Bearer <access_token>
 *
 * On failure, responds with 401 Unauthorized.
 */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  try {
    const token = extractBearerToken(req);

    if (!token) {
      res.status(401).json({
        error: {
          code: 'MISSING_TOKEN',
          message: 'Authorization header with Bearer token is required',
        },
      });
      return;
    }

    let payload: JWTPayload;
    try {
      payload = TokenService.verifyAccessToken(token);
    } catch (err) {
      if (err instanceof AuthError) {
        res.status(err.statusCode).json({
          error: {
            code: err.code,
            message: err.message,
          },
        });
        return;
      }

      // Handle specific JWT errors
      const errorMessage = err instanceof Error ? err.message : 'Invalid token';
      const isExpired =
        err instanceof Error &&
        (err.name === 'TokenExpiredError' || errorMessage.toLowerCase().includes('expired'));

      if (isExpired) {
        res.status(401).json({
          error: {
            code: 'TOKEN_EXPIRED',
            message: 'Access token has expired',
          },
        });
        return;
      }

      res.status(401).json({
        error: {
          code: 'INVALID_TOKEN',
          message: 'Access token is invalid',
        },
      });
      return;
    }

    // Validate required payload fields
    if (!payload.sub || !payload.email || !payload.tier) {
      res.status(401).json({
        error: {
          code: 'INVALID_TOKEN_PAYLOAD',
          message: 'Token payload is missing required fields',
        },
      });
      return;
    }

    // Attach decoded payload to request
    req.user = payload;

    next();
  } catch (err) {
    // Unexpected error — pass to Express error handler
    next(err);
  }
}

/**
 * requireTier middleware factory
 *
 * Returns middleware that checks whether the authenticated user's tier
 * meets or exceeds the required tier level.
 *
 * Must be used AFTER requireAuth.
 *
 * Usage:
 *   router.get('/pro-feature', requireAuth, requireTier('pro'), handler)
 */
const TIER_LEVELS: Record<string, number> = {
  free: 0,
  pro: 1,
  enterprise: 2,
};

export function requireTier(minimumTier: 'free' | 'pro' | 'enterprise') {
  return function tierMiddleware(req: Request, res: Response, next: NextFunction): void {
    if (!req.user) {
      res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication required',
        },
      });
      return;
    }

    const userTierLevel = TIER_LEVELS[req.user.tier] ?? -1;
    const requiredTierLevel = TIER_LEVELS[minimumTier] ?? 0;

    if (userTierLevel < requiredTierLevel) {
      res.status(403).json({
        error: {
          code: 'INSUFFICIENT_TIER',
          message: `This resource requires a ${minimumTier} account or higher`,
          required_tier: minimumTier,
          current_tier: req.user.tier,
        },
      });
      return;
    }

    next();
  };
}

/**
 * optionalAuth middleware
 *
 * Like requireAuth, but does not reject the request if no token is present.
 * If a token IS present but invalid, still returns 401.
 * Useful for endpoints that have both authenticated and unauthenticated modes.
 */
export function optionalAuth(req: Request, res: Response, next: NextFunction): void {
  try {
    const token = extractBearerToken(req);

    if (!token) {
      // No token provided — continue without attaching user
      next();
      return;
    }

    let payload: JWTPayload;
    try {
      payload = TokenService.verifyAccessToken(token);
    } catch (err) {
      if (err instanceof AuthError) {
        res.status(err.statusCode).json({
          error: {
            code: err.code,
            message: err.message,
          },
        });
        return;
      }

      const errorMessage = err instanceof Error ? err.message : 'Invalid token';
      const isExpired =
        err instanceof Error &&
        (err.name === 'TokenExpiredError' || errorMessage.toLowerCase().includes('expired'));

      if (isExpired) {
        res.status(401).json({
          error: {
            code: 'TOKEN_EXPIRED',
            message: 'Access token has expired',
          },
        });
        return;
      }

      res.status(401).json({
        error: {
          code: 'INVALID_TOKEN',
          message: 'Access token is invalid',
        },
      });
      return;
    }

    if (payload.sub && payload.email && payload.tier) {
      req.user = payload;
    }

    next();
  } catch (err) {
    next(err);
  }
}

export default requireAuth;