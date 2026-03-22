import { Router, Request, Response, NextFunction } from 'express';
import { AuthController } from '../controllers/AuthController';
import {
  validateResetPasswordRequest,
  validateResetPasswordConfirm,
} from '../validators/resetPasswordValidator';

const router = Router();

/**
 * POST /api/auth/reset-password/request
 * Accepts an email address and sends a password reset email if the user exists.
 * Always returns 200 to prevent user enumeration.
 */
router.post(
  '/request',
  validateResetPasswordRequest,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await AuthController.requestPasswordReset(req, res);
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/auth/reset-password/confirm
 * Accepts a token and new password, validates the token, updates the password.
 */
router.post(
  '/confirm',
  validateResetPasswordConfirm,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await AuthController.confirmPasswordReset(req, res);
    } catch (err) {
      next(err);
    }
  }
);

export default router;