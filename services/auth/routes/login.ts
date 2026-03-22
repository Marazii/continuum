import { Router, Request, Response, NextFunction } from 'express';
import { AuthController } from '../controllers/AuthController';
import { loginValidator } from '../validators/loginValidator';

const router = Router();

/**
 * POST /api/auth/login
 *
 * Authenticates a user with email and password.
 * Returns access token, refresh token, and safe user object on success.
 */
router.post(
  '/',
  loginValidator,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await AuthController.login(req, res, next);
    } catch (err) {
      next(err);
    }
  }
);

export default router;