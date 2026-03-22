import { Router, Request, Response, NextFunction } from 'express';
import { AuthController } from '../controllers/AuthController';

const router = Router();

/**
 * POST /api/auth/logout
 *
 * Revokes the provided refresh token. If the `all` query param is set to "true"
 * and the request carries a valid access token, all sessions for that user are
 * revoked instead.
 *
 * Body:
 *   { refreshToken: string }
 *
 * Responses:
 *   200 – Token(s) revoked successfully
 *   400 – Missing or malformed refreshToken
 *   500 – Internal server error
 */
router.post(
  '/',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await AuthController.logout(req, res);
    } catch (err) {
      next(err);
    }
  }
);

export default router;