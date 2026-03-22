import { Request, Response, NextFunction } from 'express';
import { OAuth2Client } from 'google-auth-library';
import { UserService } from '../services/UserService';
import { TokenService } from '../services/TokenService';
import { AuthError } from '../errors/AuthError';

const googleClient = new OAuth2Client(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/api/auth/oauth/google/callback'
);

const GOOGLE_SCOPES = [
  'openid',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
];

export class OAuthController {
  /**
   * GET /api/auth/oauth/google
   * Redirects the user to Google's OAuth2 consent screen.
   */
  static initiateGoogleOAuth(req: Request, res: Response, next: NextFunction): void {
    try {
      const state = TokenService.generateOpaqueToken();

      // Store state in a short-lived cookie for CSRF protection
      res.cookie('oauth_state', state, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 10 * 60 * 1000, // 10 minutes
      });

      const authUrl = googleClient.generateAuthUrl({
        access_type: 'offline',
        scope: GOOGLE_SCOPES,
        state,
        prompt: 'select_account',
      });

      res.redirect(authUrl);
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/auth/oauth/google/callback
   * Handles the redirect from Google after the user grants/denies consent.
   */
  static async handleGoogleCallback(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { code, state, error } = req.query as Record<string, string | undefined>;

      // --- User denied consent ---
      if (error) {
        const clientErrorUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/auth/error?reason=access_denied`;
        res.redirect(clientErrorUrl);
        return;
      }

      // --- Validate CSRF state ---
      const storedState = req.cookies?.oauth_state as string | undefined;

      if (!state || !storedState || state !== storedState) {
        throw new AuthError('Invalid OAuth state parameter', 'INVALID_OAUTH_STATE', 400);
      }

      // Clear the state cookie immediately
      res.clearCookie('oauth_state');

      if (!code) {
        throw new AuthError('Missing authorization code from OAuth provider', 'MISSING_OAUTH_CODE', 400);
      }

      // --- Exchange code for tokens ---
      let tokens: Awaited<ReturnType<typeof googleClient.getToken>>['tokens'];
      try {
        const tokenResponse = await googleClient.getToken(code);
        tokens = tokenResponse.tokens;
      } catch (exchangeErr) {
        throw new AuthError('Failed to exchange authorization code with Google', 'OAUTH_CODE_EXCHANGE_FAILED', 502);
      }

      if (!tokens.id_token) {
        throw new AuthError('Google did not return an ID token', 'MISSING_ID_TOKEN', 502);
      }

      // --- Verify ID token and extract user info ---
      let googlePayload: {
        sub: string;
        email: string;
        email_verified: boolean;
        name?: string;
        picture?: string;
      };

      try {
        const ticket = await googleClient.verifyIdToken({
          idToken: tokens.id_token,
          audience: process.env.GOOGLE_CLIENT_ID,
        });

        const payload = ticket.getPayload();
        if (!payload || !payload.sub || !payload.email) {
          throw new Error('Incomplete payload from Google ID token');
        }

        googlePayload = {
          sub: payload.sub,
          email: payload.email,
          email_verified: payload.email_verified ?? false,
          name: payload.name,
          picture: payload.picture,
        };
      } catch (verifyErr) {
        throw new AuthError('Failed to verify Google ID token', 'INVALID_ID_TOKEN', 401);
      }

      // --- Find or create user ---
      let user = await UserService.findByEmail(googlePayload.email);

      if (user) {
        // Existing user — link OAuth provider if not already linked
        const updates: Parameters<typeof UserService.updateUser>[1] = {
          last_login_at: new Date(),
        };

        // If the user registered via email/password and is now signing in with Google,
        // we optionally fill in missing profile fields.
        if (!user.oauth_provider_id) {
          // Don't overwrite existing display_name / avatar_url if already set
          if (!user.display_name && googlePayload.name) {
            updates.display_name = googlePayload.name;
          }
          if (!user.avatar_url && googlePayload.picture) {
            updates.avatar_url = googlePayload.picture;
          }
        }

        // Mark email as verified if Google says it is
        if (!user.email_verified && googlePayload.email_verified) {
          updates.email_verified = true;
        }

        user = await UserService.updateUser(user.id, updates);
      } else {
        // New user — create account
        user = await UserService.createUser({
          email: googlePayload.email,
          oauth_provider: 'google',
          oauth_provider_id: googlePayload.sub,
          display_name: googlePayload.name ?? null,
          avatar_url: googlePayload.picture ?? null,
          email_verified: googlePayload.email_verified,
        });
      }

      // --- Issue application tokens ---
      const userAgent = req.headers['user-agent'];
      const ipAddress =
        (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0].trim() ??
        req.socket.remoteAddress ??
        undefined;

      const accessToken = TokenService.signAccessToken({
        sub: user.id,
        email: user.email,
        tier: user.tier,
      });

      const rawRefreshToken = await TokenService.createRefreshToken(user.id, {
        userAgent,
        ipAddress,
      });

      const accessExpirySeconds = parseAccessTokenExpiry(process.env.JWT_ACCESS_EXPIRY ?? '15m');

      // --- Redirect to frontend with tokens ---
      // Tokens are passed as query params so the SPA can store them.
      // In a more security-hardened setup you might use httpOnly cookies instead.
      const redirectBase = process.env.FRONTEND_URL ?? 'http://localhost:3000';
      const successUrl = new URL('/auth/callback', redirectBase);
      successUrl.searchParams.set('access_token', accessToken);
      successUrl.searchParams.set('refresh_token', rawRefreshToken);
      successUrl.searchParams.set('expires_in', String(accessExpirySeconds));

      res.redirect(successUrl.toString());
    } catch (err) {
      next(err);
    }
  }
}

// ---------------------------------------------------------------------------
// Helper: parse JWT expiry string like '15m', '1h', '7d' into seconds
// ---------------------------------------------------------------------------
function parseAccessTokenExpiry(expiry: string): number {
  const match = expiry.match(/^(\d+)([smhd])$/);
  if (!match) return 900; // default 15 minutes

  const value = parseInt(match[1], 10);
  const unit = match[2];

  switch (unit) {
    case 's':
      return value;
    case 'm':
      return value * 60;
    case 'h':
      return value * 60 * 60;
    case 'd':
      return value * 60 * 60 * 24;
    default:
      return 900;
  }
}