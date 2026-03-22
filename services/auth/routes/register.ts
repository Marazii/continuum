import { Router, Request, Response, NextFunction } from 'express';
import { registerValidator } from '../validators/registerValidator';
import { AuthController } from '../controllers/AuthController';

const router = Router();

/**
 * POST /api/auth/register
 *
 * Creates a new user account, sends a verification email,
 * and returns the safe user object.
 *
 * Body: { email: string; password: string; display_name?: string }
 * Response 201: { user: SafeUser; message: string }
 */
router.post(
  '/',
  registerValidator,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await AuthController.register(req, res, next);
    } catch (err) {
      next(err);
    }
  }
);

export default router;