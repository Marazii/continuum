import { Router, Request, Response, NextFunction } from 'express';
import { AuthController } from '../controllers/AuthController';

const router = Router();

/**
 * POST /api/auth/verify-email
 *
 * Verifies a user's email address using the token sent to their email.
 *
 * Request body:
 *   { token: string }
 *
 * Response (200):
 *   { message: string }
 *
 * Response (400):
 *   { error: string, code: string }
 */
router.post('/', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    await AuthController.verifyEmail(req, res);
  } catch (err) {
    next(err);
  }
});

export default router;