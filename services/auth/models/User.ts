export interface User {
  id: string;
  email: string;
  password_hash: string | null;
  oauth_provider: string | null;
  oauth_provider_id: string | null;
  email_verified: boolean;
  tier: 'free' | 'pro' | 'enterprise';
  display_name: string | null;
  avatar_url: string | null;
  last_login_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface SafeUser extends Omit<User, 'password_hash' | 'oauth_provider_id'> {}

export interface RefreshToken {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: Date;
  created_at: Date;
  revoked_at: Date | null;
  user_agent: string | null;
  ip_address: string | null;
}

export interface JWTPayload {
  sub: string;
  email: string;
  tier: string;
  iat: number;
  exp: number;
  jti: string;
}

export interface AuthTokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}