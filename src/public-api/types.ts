export type ApiKeyTier = 'free' | 'pro' | 'enterprise';

export interface ApiKey {
  id: string;
  user_id: string;
  key_hash: string;
  key_prefix: string;
  name: string;
  tier: ApiKeyTier;
  scopes: string[];
  is_active: boolean;
  last_used_at: Date | null;
  expires_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface ApiKeyCreateInput {
  name: string;
  tier?: ApiKeyTier;
  scopes?: string[];
  expires_at?: string; // ISO date string
}

export interface ApiKeyPublicView {
  id: string;
  key_prefix: string;
  name: string;
  tier: ApiKeyTier;
  scopes: string[];
  is_active: boolean;
  last_used_at: Date | null;
  expires_at: Date | null;
  created_at: Date;
}

export interface ApiKeyCreatedResponse extends ApiKeyPublicView {
  raw_key: string; // shown once only
}

export interface RateLimitConfig {
  tier: ApiKeyTier;
  windowMs: number;
  max: number; // requests per window
}

export const RATE_LIMIT_CONFIGS: Record<ApiKeyTier, RateLimitConfig> = {
  free:       { tier: 'free',       windowMs: 60_000, max: 100 },
  pro:        { tier: 'pro',        windowMs: 60_000, max: 1000 },
  enterprise: { tier: 'enterprise', windowMs: 60_000, max: 10_000 },
};

export interface PublicProfileCreateInput {
  factual_profile?: Record<string, unknown>;
  reasoning_style?: Record<string, unknown>;
  communication_profile?: Record<string, unknown>;
  knowledge_graph?: Record<string, unknown>;
  emotional_fingerprint?: Record<string, unknown>;
  privacy_metadata?: Record<string, unknown>;
}

export interface PublicApiContext {
  apiKey: ApiKey;
  userId: string;
}