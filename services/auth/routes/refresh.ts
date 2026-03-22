import { Router, Request, Response, NextFunction } from 'express';
import { AuthController } from '../controllers/AuthController';

const router = Router();

/**
 * POST /api/auth/refresh
 *
 * Accepts a refresh token and returns a new access token + rotated refresh token.
 *
 * Request body:
 *   { refreshToken: string }
 *
 * Response (200):
 *   { accessToken: string, refreshToken: string, expiresIn: number }
 *
 * Errors:
 *   400 - Missing refreshToken field
 *   401 - Invalid, expired, or revoked refresh token
 */
router.post('/', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    await AuthController.refresh(req, res, next);
  } catch (err) {
    next(err);
  }
});

export default router;