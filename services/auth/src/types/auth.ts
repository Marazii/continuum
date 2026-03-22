export interface User {
  id: string;
  email: string;
  passwordHash: string | null;
  emailVerified: boolean;
  tier: 'free' | 'pro' | 'enterprise';
  createdAt: Date;
  updatedAt: Date;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number; // seconds
}

export interface JWTPayload {
  sub: string; // user id
  email: string;
  tier: string;
  iat: number;
  exp: number;
}

export interface AuthenticatedRequest extends Express.Request {
  user: JWTPayload;
}

export interface RegisterInput {
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface OAuthCallbackInput {
  provider: 'google' | 'github';
  code: string;
  redirectUri: string;
}

export interface RefreshInput {
  refreshToken: string;
}

export interface RequestPasswordResetInput {
  email: string;
}

export interface ResetPasswordInput {
  token: string;
  newPassword: string;
}

export interface VerifyEmailInput {
  token: string;
}

export type OAuthProvider = 'google' | 'github';

export interface OAuthAccount {
  id: string;
  userId: string;
  provider: OAuthProvider;
  providerUserId: string;
  accessTokenEncrypted: string | null;
  refreshTokenEncrypted: string | null;
  createdAt: Date;
}

export interface OAuthUserProfile {
  providerUserId: string;
  email: string;
  emailVerified: boolean;
  provider: OAuthProvider;
  accessToken: string;
  refreshToken?: string;
}

export interface RefreshToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revoked: boolean;
  createdAt: Date;
}

export interface EmailVerificationToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  used: boolean;
  createdAt: Date;
}

export interface PasswordResetToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  used: boolean;
  createdAt: Date;
}

export interface RegisterResponse {
  user: PublicUser;
  tokens: TokenPair;
  message: string;
}

export interface LoginResponse {
  user: PublicUser;
  tokens: TokenPair;
}

export interface RefreshResponse {
  tokens: TokenPair;
}

export interface OAuthLoginResponse {
  user: PublicUser;
  tokens: TokenPair;
  isNewUser: boolean;
}

export interface MessageResponse {
  message: string;
}

export interface PublicUser {
  id: string;
  email: string;
  emailVerified: boolean;
  tier: 'free' | 'pro' | 'enterprise';
  createdAt: Date;
}

export interface AuditLogEntry {
  userId: string | null;
  action: string;
  metadata?: Record<string, unknown>;
}

export type UserTier = 'free' | 'pro' | 'enterprise';