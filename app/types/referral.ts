export type ReferralStatus = 'pending' | 'claimed' | 'credited';

export interface Referral {
  id: string;
  referrerId: string;
  refereeId: string | null;
  code: string;
  status: ReferralStatus;
  referrerCredited: boolean;
  refereeCredited: boolean;
  referrerCreditAmountCents: number;
  refereeCreditAmountCents: number;
  createdAt: string;
  claimedAt: string | null;
  creditedAt: string | null;
}

export interface ReferralWithLink extends Referral {
  referralLink: string;
}

export type SubscriptionTier = 'free' | 'personal' | 'pro' | 'enterprise';

export interface TierGatedError {
  tierGated: true;
  requiredTier: SubscriptionTier;
  featureName: string;
}

export interface PlanInfo {
  id: string;
  name: string;
  tier: SubscriptionTier;
  priceMonthlyUSD: number;
  features: string[];
  stripePriceId: string;
}