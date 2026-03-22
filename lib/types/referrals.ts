export type ReferralStatus = 'pending' | 'claimed' | 'credited';
export type UserTier = 'free' | 'personal' | 'pro';
export type SubscriptionStatus = 'inactive' | 'active' | 'past_due' | 'canceled';

export interface Referral {
  id: string;
  referrer_id: string;
  referee_id: string | null;
  code: string;
  status: ReferralStatus;
  created_at: string;
  claimed_at: string | null;
  credited_at: string | null;
}

export interface Credit {
  id: string;
  user_id: string;
  amount_cents: number;
  reason: string;
  referral_id: string | null;
  created_at: string;
}

export interface ReferralStats {
  referral_code: string;
  referral_link: string;
  total_referrals: number;
  credited_referrals: number;
  credit_balance_cents: number;
}

export interface PlanDefinition {
  tier: UserTier;
  name: string;
  price_cents: number; // monthly
  stripe_price_id: string;
  features: string[];
  limits: TierLimits;
}

export interface TierLimits {
  profiles: number;       // -1 = unlimited
  personas: number;
  connected_models: number;
  exports_per_month: number;
}

export interface UpgradePromptConfig {
  feature: string;
  required_tier: UserTier;
  current_tier: UserTier;
  title: string;
  description: string;
}