import { Knex } from 'knex';
import { config } from '../config';
import { UserModel } from '../models/userModel';
import { TokenModel } from '../models/tokenModel';
import { TokenService } from './tokenService';
import { EmailService } from './emailService';
import {
  hashPassword,
  verifyPassword,
  generateSecureToken,
  hashToken,
  encryptString,
} from '../utils/hash';
import {
  RegisterInput,
  LoginInput,
  OAuthCallbackInput,
  RefreshInput,
  RequestPasswordResetInput,
  ResetPasswordInput,
  VerifyEmailInput,
  TokenPair,
  User,
  OAuthProvider,
} from '../types/auth';

interface OAuthUserProfile {
  id: string;
  email: string;
  emailVerified: boolean;
}

interface OAuthTokenResponse {
  accessToken: string;
  refreshToken?: string;
}

export class AuthService {
  private userModel: UserModel;
  private tokenModel: TokenModel;
  private tokenService: TokenService;
  private emailService: EmailService;

  constructor(private db: Knex) {
    this.userModel = new UserModel(db);
    this.tokenModel = new TokenModel(db);
    this.tokenService = new TokenService(db);
    this.emailService = new EmailService();
  }

  // ─── Register ─────────────────────────────────────────────────────────────

  async register(input: RegisterInput): Promise<{ user: User; tokens: TokenPair }> {
    const { email, password } = input;

    const existing = await this.userModel.findByEmail(email);
    if (existing) {
      throw new AuthError('EMAIL_ALREADY_EXISTS', 'An account with this email already exists.', 409);
    }

    const passwordHash = await hashPassword(password);

    const user = await this.userModel.create({
      email,
      passwordHash,
      emailVerified: false,
      tier: 'free',
    });

    await this.logAudit(user.id, 'user.register', { email });

    // Send verification email (non-blocking failure)
    try {
      await this.sendEmailVerification(user);
    } catch (err) {
      console.error('[AuthService] Failed to send verification email on register:', err);
    }

    const tokens = await this.tokenService.generateTokenPair(user);

    return { user, tokens };
  }

  // ─── Login ────────────────────────────────────────────────────────────────

  async login(input: LoginInput): Promise<{ user: User; tokens: TokenPair }> {
    const { email, password } = input;

    const user = await this.userModel.findByEmail(email);
    if (!user) {
      throw new AuthError('INVALID_CREDENTIALS', 'Invalid email or password.', 401);
    }

    if (!user.passwordHash) {
      throw new AuthError(
        'OAUTH_ACCOUNT',
        'This account uses social login. Please sign in with Google or GitHub.',
        401
      );
    }

    const passwordValid = await verifyPassword(password, user.passwordHash);
    if (!passwordValid) {
      throw new AuthError('INVALID_CREDENTIALS', 'Invalid email or password.', 401);
    }

    await this.logAudit(user.id, 'user.login', { email, method: 'password' });

    const tokens = await this.tokenService.generateTokenPair(user);

    return { user, tokens };
  }

  // ─── OAuth Callback ───────────────────────────────────────────────────────

  async oauthCallback(input: OAuthCallbackInput): Promise<{ user: User; tokens: TokenPair; isNewUser: boolean }> {
    const { provider, code, redirectUri } = input;

    // Exchange code for OAuth tokens
    const oauthTokens = await this.exchangeOAuthCode(provider, code, redirectUri);

    // Fetch user profile from provider
    const profile = await this.fetchOAuthProfile(provider, oauthTokens.accessToken);

    if (!profile.email) {
      throw new AuthError('OAUTH_NO_EMAIL', 'OAuth provider did not return an email address.', 400);
    }

    // Check if this OAuth account is already linked
    const existingOAuthAccount = await this.db('oauth_accounts')
      .where({ provider, provider_user_id: profile.id })
      .first();

    let user: User;
    let isNewUser = false;

    if (existingOAuthAccount) {
      // Link exists — fetch the user
      const foundUser = await this.userModel.findById(existingOAuthAccount.user_id);
      if (!foundUser) {
        throw new AuthError('USER_NOT_FOUND', 'User associated with OAuth account not found.', 404);
      }
      user = foundUser;

      // Update stored tokens
      await this.db('oauth_accounts')
        .where({ id: existingOAuthAccount.id })
        .update({
          access_token_encrypted: oauthTokens.accessToken
            ? encryptString(oauthTokens.accessToken)
            : null,
          refresh_token_encrypted: oauthTokens.refreshToken
            ? encryptString(oauthTokens.refreshToken)
            : null,
        });
    } else {
      // Check if a user with this email already exists
      let existingUser = await this.userModel.findByEmail(profile.email);

      if (existingUser) {
        // Link OAuth account to existing user
        user = existingUser;
      } else {
        // Create new user
        user = await this.userModel.create({
          email: profile.email,
          passwordHash: null,
          emailVerified: profile.emailVerified,
          tier: 'free',
        });
        isNewUser = true;
      }

      // Create OAuth account link
      await this.db('oauth_accounts').insert({
        user_id: user.id,
        provider,
        provider_user_id: profile.id,
        access_token_encrypted: oauthTokens.accessToken
          ? encryptString(oauthTokens.accessToken)
          : null,
        refresh_token_encrypted: oauthTokens.refreshToken
          ? encryptString(oauthTokens.refreshToken)
          : null,
      });

      // Mark email as verified if provider confirms it
      if (profile.emailVerified && !user.emailVerified) {
        await this.userModel.updateEmailVerified(user.id, true);
        user = { ...user, emailVerified: true };
      }
    }

    await this.logAudit(user.id, 'user.login', { email: user.email, method: provider, isNewUser });

    const tokens = await this.tokenService.generateTokenPair(user);

    return { user, tokens, isNewUser };
  }

  // ─── Refresh Token ────────────────────────────────────────────────────────

  async refreshTokens(input: RefreshInput): Promise<TokenPair> {
    const { refreshToken } = input;

    const tokenHash = hashToken(refreshToken);

    const storedToken = await this.db('refresh_tokens')
      .where({ token_hash: tokenHash, revoked: false })
      .first();

    if (!storedToken) {
      throw new AuthError('INVALID_REFRESH_TOKEN', 'Refresh token is invalid or has been revoked.', 401);
    }

    if (new Date(storedToken.expires_at) < new Date()) {
      // Clean up expired token
      await this.db('refresh_tokens').where({ id: storedToken.id }).delete();
      throw new AuthError('REFRESH_TOKEN_EXPIRED', 'Refresh token has expired. Please log in again.', 401);
    }

    const user = await this.userModel.findById(storedToken.user_id);
    if (!user) {
      throw new AuthError('USER_NOT_FOUND', 'User not found.', 404);
    }

    // Revoke the current refresh token (token rotation)
    await this.db('refresh_tokens').where({ id: storedToken.id }).update({ revoked: true });

    await this.logAudit(user.id, 'token.refresh', {});

    const tokens = await this.tokenService.generateTokenPair(user);

    return tokens;
  }

  // ─── Email Verification ───────────────────────────────────────────────────

  async verifyEmail(input: VerifyEmailInput): Promise<{ user: User }> {
    const { token } = input;

    const tokenHash = hashToken(token);

    const storedToken = await this.db('email_verification_tokens')
      .where({ token_hash: tokenHash, used: false })
      .first();

    if (!storedToken) {
      throw new AuthError(
        'INVALID_VERIFICATION_TOKEN',
        'Email verification token is invalid or has already been used.',
        400
      );
    }

    if (new Date(storedToken.expires_at) < new Date()) {
      throw new AuthError(
        'VERIFICATION_TOKEN_EXPIRED',
        'Email verification token has expired. Please request a new one.',
        400
      );
    }

    // Mark token as used
    await this.db('email_verification_tokens')
      .where({ id: storedToken.id })
      .update({ used: true });

    // Mark user email as verified
    await this.userModel.updateEmailVerified(storedToken.user_id, true);

    const user = await this.userModel.findById(storedToken.user_id);
    if (!user) {
      throw new AuthError('USER_NOT_FOUND', 'User not found.', 404);
    }

    await this.logAudit(user.id, 'user.email_verified', { email: user.email });

    return { user };
  }

  async resendVerificationEmail(userId: string): Promise<void> {
    const user = await this.userModel.findById(userId);
    if (!user) {
      throw new AuthError('USER_NOT_FOUND', 'User not found.', 404);
    }

    if (user.emailVerified) {
      throw new AuthError('EMAIL_ALREADY_VERIFIED', 'Email is already verified.', 400);
    }

    await this.sendEmailVerification(user);

    await this.logAudit(user.id, 'user.resend_verification', { email: user.email });
  }

  // ─── Password Reset ───────────────────────────────────────────────────────

  async requestPasswordReset(input: RequestPasswordResetInput): Promise<void> {
    const { email } = input;

    const user = await this.userModel.findByEmail(email);

    // Always respond successfully to prevent email enumeration
    if (!user) {
      return;
    }

    if (!user.passwordHash) {
      // OAuth-only user — silently skip, no password to reset
      return;
    }

    // Invalidate any existing unused password reset tokens for this user
    await this.db('password_reset_tokens')
      .where({ user_id: user.id, used: false })
      .update({ used: true });

    const rawToken = generateSecureToken();
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await this.db('password_reset_tokens').insert({
      user_id: user.id,
      token_hash: tokenHash,
      expires_at: expiresAt,
      used: false,
    });

    await this.emailService.sendPasswordResetEmail(user.email, rawToken);

    await this.logAudit(user.id, 'user.password_reset_requested', { email });
  }

  async resetPassword(input: ResetPasswordInput): Promise<void> {
    const { token, newPassword } = input;

    const tokenHash = hashToken(token);

    const storedToken = await this.db('password_reset_tokens')
      .where({ token_hash: tokenHash, used: false })
      .first();

    if (!storedToken) {
      throw new AuthError(
        'INVALID_RESET_TOKEN',
        'Password reset token is invalid or has already been used.',
        400
      );
    }

    if (new Date(storedToken.expires_at) < new Date()) {
      throw new AuthError(
        'RESET_TOKEN_EXPIRED',
        'Password reset token has expired. Please request a new one.',
        400
      );
    }

    const user = await this.userModel.findById(storedToken.user_id);
    if (!user) {
      throw new AuthError('USER_NOT_FOUND', 'User not found.', 404);
    }

    // Prevent reuse of current password
    if (user.passwordHash) {
      const isSamePassword = await verifyPassword(newPassword, user.passwordHash);
      if (isSamePassword) {
        throw new AuthError(
          'PASSWORD_SAME_AS_CURRENT',
          'New password must be different from your current password.',
          400
        );
      }
    }

    const newPasswordHash = await hashPassword(newPassword);

    // Mark token as used
    await this.db('password_reset_tokens')
      .where({ id: storedToken.id })
      .update({ used: true });

    // Update password
    await this.userModel.updatePassword(user.id, newPasswordHash);

    // Revoke all existing refresh tokens for security
    await this.db('refresh_tokens')
      .where({ user_id: user.id, revoked: false })
      .update({ revoked: true });

    await this.emailService.sendPasswordChangedEmail(user.email);

    await this.logAudit(user.id, 'user.password_reset', { email: user.email });
  }

  // ─── Logout ───────────────────────────────────────────────────────────────

  async logout(userId: string, refreshToken: string): Promise<void> {
    const tokenHash = hashToken(refreshToken);

    await this.db('refresh_tokens')
      .where({ user_id: userId, token_hash: tokenHash })
      .update({ revoked: true });

    await this.logAudit(userId, 'user.logout', {});
  }

  async logoutAll(userId: string): Promise<void> {
    await this.db('refresh_tokens')
      .where({ user_id: userId, revoked: false })
      .update({ revoked: true });

    await this.logAudit(userId, 'user.logout_all', {});
  }

  // ─── Private Helpers ──────────────────────────────────────────────────────

  private async sendEmailVerification(user: User): Promise<void> {
    // Invalidate any existing unused verification tokens
    await this.db('email_verification_tokens')
      .where({ user_id: user.id, used: false })
      .update({ used: true });

    const rawToken = generateSecureToken();
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    await this.db('email_verification_tokens').insert({
      user_id: user.id,
      token_hash: tokenHash,
      expires_at: expiresAt,
      used: false,
    });

    await this.emailService.sendVerificationEmail(user.email, rawToken);
  }

  private async exchangeOAuthCode(
    provider: OAuthProvider,
    code: string,
    redirectUri: string
  ): Promise<OAuthTokenResponse> {
    if (provider === 'google') {
      return this.exchangeGoogleCode(code, redirectUri);
    } else if (provider === 'github') {
      return this.exchangeGitHubCode(code, redirectUri);
    }
    throw new AuthError('UNSUPPORTED_PROVIDER', `OAuth provider '${provider}' is not supported.`, 400);
  }

  private async exchangeGoogleCode(code: string, redirectUri: string): Promise<OAuthTokenResponse> {
    const params = new URLSearchParams({
      code,
      client_id: config.oauth.google.clientId,
      client_secret: config.oauth.google.clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    });

    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      console.error('[AuthService] Google token exchange failed:', errorBody);
      throw new AuthError('OAUTH_TOKEN_EXCHANGE_FAILED', 'Failed to exchange Google authorization code.', 502);
    }

    const data = await response.json() as {
      access_token: string;
      refresh_token?: string;
      error?: string;
    };

    if (data.error) {
      throw new AuthError('OAUTH_TOKEN_EXCHANGE_FAILED', `Google OAuth error: ${data.error}`, 502);
    }

    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
    };
  }

  private async exchangeGitHubCode(code: string, _redirectUri: string): Promise<OAuthTokenResponse> {
    const params = new URLSearchParams({
      code,
      client_id: config.oauth.github.clientId,
      client_secret: config.oauth.github.clientSecret,
    });

    const response = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json',
      },
      body: params.toString(),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      console.error('[AuthService] GitHub token exchange failed:', errorBody);
      throw new AuthError('OAUTH_TOKEN_EXCHANGE_FAILED', 'Failed to exchange GitHub authorization code.', 502);
    }

    const data = await response.json() as {
      access_token: string;
      refresh_token?: string;
      error?: string;
      error_description?: string;
    };

    if (data.error) {
      throw new AuthError(
        'OAUTH_TOKEN_EXCHANGE_FAILED',
        `GitHub OAuth error: ${data.error_description ?? data.error}`,
        502
      );
    }

    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
    };
  }

  private async fetchOAuthProfile(
    provider: OAuthProvider,
    accessToken: string
  ): Promise<OAuthUserProfile> {
    if (provider === 'google') {
      return this.fetchGoogleProfile(accessToken);
    } else if (provider === 'github') {
      return this.fetchGitHubProfile(accessToken);
    }
    throw new AuthError('UNSUPPORTED_PROVIDER', `OAuth provider '${provider}' is not supported.`, 400);
  }

  private async fetchGoogleProfile(accessToken: string): Promise<OAuthUserProfile> {
    const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!response.ok) {
      throw new AuthError('OAUTH_PROFILE_FETCH_FAILED', 'Failed to fetch Google user profile.', 502);
    }

    const data = await response.json() as {
      sub: string;
      email: string;
      email_verified: boolean;
    };

    return {
      id: data.sub,
      email: data.email,
      emailVerified: data.email_verified ?? false,
    };
  }

  private async fetchGitHubProfile(accessToken: string): Promise<OAuthUserProfile> {
    // Fetch basic profile
    const profileResponse = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });

    if (!profileResponse.ok) {
      throw new AuthError('OAUTH_PROFILE_FETCH_FAILED', 'Failed to fetch GitHub user profile.', 502);
    }

    const profileData = await profileResponse.json() as {
      id: number;
      email: string | null;
    };

    let email = profileData.email;

    // GitHub may not expose email on the basic profile; fetch from emails endpoint
    if (!email) {
      const emailsResponse = await fetch('https://api.github.com/user/emails', {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
      });

      if (emailsResponse.ok) {
        const emails = await emailsResponse.json() as Array<{
          email: string;
          primary: boolean;
          verified: boolean;
        }>;

        const primaryEmail = emails.find((e) => e.primary && e.verified);
        const verifiedEmail = emails.find((e) => e.verified);
        const anyEmail = emails[0];

        const chosen = primaryEmail ?? verifiedEmail ?? anyEmail;
        if (chosen) {
          email = chosen.email;
        }
      }
    }

    if (!email) {
      throw new AuthError(
        'OAUTH_NO_EMAIL',
        'GitHub account does not have a public or verified email. Please add one in GitHub settings.',
        400
      );
    }

    return {
      id: String(profileData.id),
      email,
      emailVerified: true, // GitHub verified emails are confirmed
    };
  }

  private async logAudit(
    userId: string,
    action: string,
    metadata: Record<string, unknown>
  ): Promise<void> {
    try {
      await this.db('audit_log').insert({
        user_id: userId,
        action,
        metadata: JSON.stringify(metadata),
      });
    } catch (err) {
      // Audit logging should never crash the main flow
      console.error('[AuthService] Failed to write audit log:', err);
    }
  }
}

// ─── AuthError ────────────────────────────────────────────────────────────────

export class AuthError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  constructor(code: string, message: string, statusCode: number = 400) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
    this.statusCode = statusCode;
    Object.setPrototypeOf(this, AuthError.prototype);
  }
}