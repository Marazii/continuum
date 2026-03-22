import { Router, Request, Response, NextFunction } from 'express';
import { OAuthController } from '../controllers/OAuthController';

const router = Router();

/**
 * GET /api/auth/oauth/google
 * Initiates Google OAuth2 flow by redirecting to Google's authorization endpoint.
 */
router.get(
  '/google',
  (req: Request, res: Response, next: NextFunction): void => {
    OAuthController.initiateGoogleOAuth(req, res, next);
  }
);

/**
 * GET /api/auth/oauth/google/callback
 * Handles the OAuth2 callback from Google after user grants/denies permission.
 * Exchanges authorization code for tokens, upserts user, issues JWT pair.
 */
router.get(
  '/google/callback',
  (req: Request, res: Response, next: NextFunction): void => {
    OAuthController.handleGoogleCallback(req, res, next);
  }
);

export default router;