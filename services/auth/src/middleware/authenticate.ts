import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { JWTPayload } from '../types/auth';

declare global {
  namespace Express {
    interface Request {
      user?: JWTPayload;
    }
  }
}

export function authenticate(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    res.status(401).json({
      error: 'Unauthorized',
      message: 'Authorization header is missing',
    });
    return;
  }

  const parts = authHeader.split(' ');

  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') {
    res.status(401).json({
      error: 'Unauthorized',
      message: 'Authorization header must be in the format: Bearer <token>',
    });
    return;
  }

  const token = parts[1];

  if (!token || token.trim() === '') {
    res.status(401).json({
      error: 'Unauthorized',
      message: 'Access token is missing',
    });
    return;
  }

  try {
    const decoded = jwt.verify(token, config.jwt.accessSecret, {
      algorithms: ['HS256'],
    }) as JWTPayload;

    // Validate that the decoded payload has the required fields
    if (!decoded.sub || !decoded.email || !decoded.tier) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Invalid token payload',
      });
      return;
    }

    req.user = decoded;
    next();
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Access token has expired',
        code: 'TOKEN_EXPIRED',
      });
      return;
    }

    if (err instanceof jwt.JsonWebTokenError) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Access token is invalid',
        code: 'TOKEN_INVALID',
      });
      return;
    }

    if (err instanceof jwt.NotBeforeError) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Access token is not yet valid',
        code: 'TOKEN_NOT_BEFORE',
      });
      return;
    }

    // Unexpected error
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'An error occurred while validating the token',
    });
  }
}

export function optionalAuthenticate(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    next();
    return;
  }

  const parts = authHeader.split(' ');

  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') {
    next();
    return;
  }

  const token = parts[1];

  if (!token || token.trim() === '') {
    next();
    return;
  }

  try {
    const decoded = jwt.verify(token, config.jwt.accessSecret, {
      algorithms: ['HS256'],
    }) as JWTPayload;

    if (decoded.sub && decoded.email && decoded.tier) {
      req.user = decoded;
    }
  } catch {
    // Silently ignore errors for optional authentication
  }

  next();
}