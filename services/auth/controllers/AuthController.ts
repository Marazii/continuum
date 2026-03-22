import { Request, Response, NextFunction } from 'express';
import { UserService } from '../services/UserService';
import { TokenService } from '../services/TokenService';
import { PasswordService } from '../services/PasswordService';
import { EmailService } from '../services/EmailService';
import { AuthError, AuthErrorCode } from '../errors/AuthError';
import { validateRegister } from '../validators/registerValidator';
import { validateLogin } from '../validators/loginValidator';
import { validateResetPassword } from '../validators/resetPasswordValidator';
import { SafeUser, AuthTokenPair } from '../models/User';

export class AuthController {
  /**
   * POST /api/auth/register
   * Creates a new user account and sends a verification email.
   */
  static async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { email, password, display_name } = req.body as {
        email: string;
        password: string;
        display_name?: string;
      };

      // Validate input
      const validationErrors = validateRegister({ email, password, display_name });
      if (validationErrors.length > 0) {
        res.status(400).json({ error: 'Validation failed', details: validationErrors });
        return;
      }

      // Validate password strength
      const passwordError = PasswordService.validate(password);
      if (passwordError) {
        res.status(400).json({ error: passwordError });
        return;
      }

      // Hash password
      const password_hash = await PasswordService.hash(password);

      // Create user (throws AuthError if email exists)
      const user = await UserService.createUser({
        email: email.toLowerCase().trim(),
        password_hash,
        display_name,
      });

      // Create email verification token and send email (non-blocking)
      try {
        const verificationToken = await UserService.createEmailVerificationToken(user.id);
        await EmailService.sendVerificationEmail(user.email, verificationToken);
      } catch (emailErr) {
        console.warn('[Auth] Could not send verification email:', emailErr instanceof Error ? emailErr.message : emailErr);
      }

      const safeUser: SafeUser = UserService.toSafeUser(user);

      res.status(201).json({
        user: safeUser,
        message: 'Verification email sent',
      });
    } catch (err) {
      if (err instanceof AuthError && err.code === AuthErrorCode.EMAIL_EXISTS) {
        res.status(409).json({ error: 'Email already registered', code: err.code });
        return;
      }
      next(err);
    }
  }

  /**
   * POST /api/auth/login
   * Authenticates a user with email/password and returns JWT tokens.
   */
  static async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { email, password } = req.body as {
        email: string;
        password: string;
      };

      // Validate input
      const validationErrors = validateLogin({ email, password });
      if (validationErrors.length > 0) {
        res.status(400).json({ error: 'Validation failed', details: validationErrors });
        return;
      }

      // Find user
      const user = await UserService.findByEmail(email.toLowerCase().trim());
      if (!user) {
        res.status(401).json({ error: 'Invalid credentials', code: AuthErrorCode.INVALID_CREDENTIALS });
        return;
      }

      // Check password
      if (!user.password_hash) {
        // OAuth-only user
        res.status(401).json({
          error: 'This account uses social login. Please sign in with Google.',
          code: AuthErrorCode.OAUTH_ONLY_ACCOUNT,
        });
        return;
      }

      const passwordValid = await PasswordService.verify(password, user.password_hash);
      if (!passwordValid) {
        res.status(401).json({ error: 'Invalid credentials', code: AuthErrorCode.INVALID_CREDENTIALS });
        return;
      }

      // Update last_login_at
      const updatedUser = await UserService.updateUser(user.id, {
        last_login_at: new Date(),
      });

      // Issue tokens
      const accessToken = TokenService.signAccessToken({
        sub: updatedUser.id,
        email: updatedUser.email,
        tier: updatedUser.tier,
      });

      const userAgent = req.get('User-Agent');
      const ipAddress = (req.ip || req.socket?.remoteAddress) ?? undefined;
      const rawRefreshToken = await TokenService.createRefreshToken(updatedUser.id, {
        userAgent,
        ipAddress,
      });

      const expiresIn = parseAccessTokenExpiry();

      const safeUser: SafeUser = UserService.toSafeUser(updatedUser);

      res.status(200).json({
        user: safeUser,
        accessToken,
        refreshToken: rawRefreshToken,
        expiresIn,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/auth/refresh
   * Rotates a refresh token and issues a new access token.
   */
  static async refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { refreshToken } = req.body as { refreshToken: string };

      if (!refreshToken || typeof refreshToken !== 'string') {
        res.status(400).json({ error: 'refreshToken is required' });
        return;
      }

      // Validate the existing refresh token
      let storedToken;
      try {
        storedToken = await TokenService.validateRefreshToken(refreshToken);
      } catch (err) {
        if (err instanceof AuthError) {
          res.status(401).json({ error: err.message, code: err.code });
          return;
        }
        throw err;
      }

      // Find the user
      const user = await UserService.findById(storedToken.user_id);
      if (!user) {
        res.status(401).json({ error: 'User not found', code: AuthErrorCode.USER_NOT_FOUND });
        return;
      }

      // Revoke old refresh token (rotation)
      await TokenService.revokeRefreshToken(refreshToken);

      // Issue new access token
      const accessToken = TokenService.signAccessToken({
        sub: user.id,
        email: user.email,
        tier: user.tier,
      });

      // Issue new refresh token
      const userAgent = req.get('User-Agent');
      const ipAddress = (req.ip || req.socket?.remoteAddress) ?? undefined;
      const newRawRefreshToken = await TokenService.createRefreshToken(user.id, {
        userAgent,
        ipAddress,
      });

      const expiresIn = parseAccessTokenExpiry();

      res.status(200).json({
        accessToken,
        refreshToken: newRawRefreshToken,
        expiresIn,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/auth/logout
   * Revokes the provided refresh token.
   */
  static async logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { refreshToken } = req.body as { refreshToken: string };

      if (!refreshToken || typeof refreshToken !== 'string') {
        res.status(400).json({ error: 'refreshToken is required' });
        return;
      }

      try {
        await TokenService.revokeRefreshToken(refreshToken);
      } catch (err) {
        // If token not found or already revoked, still return success
        if (err instanceof AuthError && err.code === AuthErrorCode.TOKEN_NOT_FOUND) {
          res.status(200).json({ message: 'Logged out successfully' });
          return;
        }
        throw err;
      }

      res.status(200).json({ message: 'Logged out successfully' });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/auth/logout-all
   * Revokes all refresh tokens for the authenticated user.
   */
  static async logoutAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      // req.user is set by requireAuth middleware
      const userId = (req as any).user?.sub;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized', code: AuthErrorCode.UNAUTHORIZED });
        return;
      }

      await TokenService.revokeAllUserTokens(userId);

      res.status(200).json({ message: 'All sessions revoked successfully' });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/auth/verify-email
   * Verifies a user's email using the token sent in the verification email.
   */
  static async verifyEmail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { token } = req.body as { token: string };

      if (!token || typeof token !== 'string') {
        res.status(400).json({ error: 'token is required' });
        return;
      }

      let user;
      try {
        user = await UserService.verifyEmailToken(token);
      } catch (err) {
        if (err instanceof AuthError) {
          const statusCode =
            err.code === AuthErrorCode.TOKEN_EXPIRED
              ? 410
              : err.code === AuthErrorCode.TOKEN_ALREADY_USED
              ? 409
              : 400;
          res.status(statusCode).json({ error: err.message, code: err.code });
          return;
        }
        throw err;
      }

      const safeUser: SafeUser = UserService.toSafeUser(user);

      res.status(200).json({
        user: safeUser,
        message: 'Email verified successfully',
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/auth/verify-email/resend
   * Resends the verification email to the authenticated or given user.
   */
  static async resendVerificationEmail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { email } = req.body as { email: string };

      if (!email || typeof email !== 'string') {
        res.status(400).json({ error: 'email is required' });
        return;
      }

      const user = await UserService.findByEmail(email.toLowerCase().trim());

      // Always return success to avoid user enumeration
      if (!user) {
        res.status(200).json({ message: 'If that email is registered, a verification link has been sent.' });
        return;
      }

      if (user.email_verified) {
        res.status(409).json({ error: 'Email is already verified', code: AuthErrorCode.ALREADY_VERIFIED });
        return;
      }

      const verificationToken = await UserService.createEmailVerificationToken(user.id);
      await EmailService.sendVerificationEmail(user.email, verificationToken);

      res.status(200).json({ message: 'If that email is registered, a verification link has been sent.' });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/auth/reset-password/request
   * Initiates a password reset flow by sending an email with a reset token.
   */
  static async requestPasswordReset(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { email } = req.body as { email: string };

      if (!email || typeof email !== 'string') {
        res.status(400).json({ error: 'email is required' });
        return;
      }

      const normalizedEmail = email.toLowerCase().trim();
      const user = await UserService.findByEmail(normalizedEmail);

      // Always return 200 to prevent user enumeration
      if (!user) {
        res.status(200).json({ message: 'If that email is registered, a password reset link has been sent.' });
        return;
      }

      if (!user.password_hash && user.oauth_provider) {
        // OAuth-only user — don't leak that it's OAuth-only, but skip sending
        res.status(200).json({ message: 'If that email is registered, a password reset link has been sent.' });
        return;
      }

      const resetToken = await UserService.createPasswordResetToken(user.id);
      await EmailService.sendPasswordResetEmail(user.email, resetToken);

      res.status(200).json({ message: 'If that email is registered, a password reset link has been sent.' });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/auth/reset-password/confirm
   * Completes the password reset using the token and new password.
   */
  static async confirmPasswordReset(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { token, new_password } = req.body as {
        token: string;
        new_password: string;
      };

      // Validate input
      const validationErrors = validateResetPassword({ token, new_password });
      if (validationErrors.length > 0) {
        res.status(400).json({ error: 'Validation failed', details: validationErrors });
        return;
      }

      // Validate password strength
      const passwordError = PasswordService.validate(new_password);
      if (passwordError) {
        res.status(400).json({ error: passwordError });
        return;
      }

      let user;
      try {
        user = await UserService.validatePasswordResetToken(token);
      } catch (err) {
        if (err instanceof AuthError) {
          const statusCode =
            err.code === AuthErrorCode.TOKEN_EXPIRED
              ? 410
              : err.code === AuthErrorCode.TOKEN_ALREADY_USED
              ? 409
              : 400;
          res.status(statusCode).json({ error: err.message, code: err.code });
          return;
        }
        throw err;
      }

      // Hash new password
      const newPasswordHash = await PasswordService.hash(new_password);

      // Update user password
      await UserService.updateUser(user.id, {
        password_hash: newPasswordHash,
      });

      // Mark reset token as used
      await UserService.consumePasswordResetToken(token);

      // Revoke all existing refresh tokens to force re-login on all devices
      await TokenService.revokeAllUserTokens(user.id);

      res.status(200).json({ message: 'Password reset successfully. Please log in with your new password.' });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/auth/me
   * Returns the currently authenticated user's profile.
   */
  static async getMe(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = (req as any).user?.sub;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized', code: AuthErrorCode.UNAUTHORIZED });
        return;
      }

      const user = await UserService.findById(userId);
      if (!user) {
        res.status(404).json({ error: 'User not found', code: AuthErrorCode.USER_NOT_FOUND });
        return;
      }

      const safeUser: SafeUser = UserService.toSafeUser(user);

      res.status(200).json({ user: safeUser });
    } catch (err) {
      next(err);
    }
  }
}

// ---------------------------------------------------------------------------
// Helper — parse JWT_ACCESS_EXPIRY into seconds for the expiresIn field
// ---------------------------------------------------------------------------
function parseAccessTokenExpiry(): number {
  const raw = process.env.JWT_ACCESS_EXPIRY ?? '15m';
  const match = raw.match(/^(\d+)(s|m|h|d)$/);
  if (!match) return 900; // default 15 minutes

  const value = parseInt(match[1], 10);
  switch (match[2]) {
    case 's': return value;
    case 'm': return value * 60;
    case 'h': return value * 3600;
    case 'd': return value * 86400;
    default:  return 900;
  }
}

// ---------------------------------------------------------------------------
// AuthError — inline definition in case the separate errors file hasn't been
// created yet; importing from a dedicated module is preferred.
// ---------------------------------------------------------------------------
// NOTE: The real implementation imports from '../errors/AuthError'.
// The AuthErrorCode enum is declared here only as a fallback reference; the
// actual canonical definition lives in services/auth/errors/AuthError.ts.
// If that file exists the import at the top of this file takes precedence.

export enum AuthErrorCode {
  EMAIL_EXISTS          = 'EMAIL_EXISTS',
  INVALID_CREDENTIALS   = 'INVALID_CREDENTIALS',
  OAUTH_ONLY_ACCOUNT    = 'OAUTH_ONLY_ACCOUNT',
  TOKEN_NOT_FOUND       = 'TOKEN_NOT_FOUND',
  TOKEN_EXPIRED         = 'TOKEN_EXPIRED',
  TOKEN_ALREADY_USED    = 'TOKEN_ALREADY_USED',
  TOKEN_REVOKED         = 'TOKEN_REVOKED',
  USER_NOT_FOUND        = 'USER_NOT_FOUND',
  UNAUTHORIZED          = 'UNAUTHORIZED',
  ALREADY_VERIFIED      = 'ALREADY_VERIFIED',
}