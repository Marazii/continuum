import { SubscriptionTier, TierFeatures } from '../types/billing';

export const TIER_FEATURES: Record<SubscriptionTier, TierFeatures> = {
  free: {
    tier: 'free',
    maxPersonas: 1,
    maxConnectedModels: 1,
    analyticsAccess: false,
    apiAccess: false,
    teamCollaboration: false,
    customBranding: false,
    prioritySupport: false,
    ssoEnabled: false,
  },
  personal: {
    tier: 'personal',
    maxPersonas: 5,
    maxConnectedModels: 3,
    analyticsAccess: true,
    apiAccess: false,
    teamCollaboration: false,
    customBranding: false,
    prioritySupport: false,
    ssoEnabled: false,
  },
  pro: {
    tier: 'pro',
    maxPersonas: 20,
    maxConnectedModels: 10,
    analyticsAccess: true,
    apiAccess: true,
    teamCollaboration: true,
    customBranding: false,
    prioritySupport: true,
    ssoEnabled: false,
  },
  enterprise: {
    tier: 'enterprise',
    maxPersonas: Infinity,
    maxConnectedModels: Infinity,
    analyticsAccess: true,
    apiAccess: true,
    teamCollaboration: true,
    customBranding: true,
    prioritySupport: true,
    ssoEnabled: true,
  },
};

/**
 * Resolves the Stripe Price ID for a given paid tier from environment variables.
 * Throws if the corresponding env var is not set.
 */
export function getStripePriceId(tier: 'personal' | 'pro' | 'enterprise'): string {
  const map: Record<'personal' | 'pro' | 'enterprise', string | undefined> = {
    personal: process.env.STRIPE_PRICE_PERSONAL,
    pro: process.env.STRIPE_PRICE_PRO,
    enterprise: process.env.STRIPE_PRICE_ENTERPRISE,
  };

  const priceId = map[tier];
  if (!priceId) {
    throw new Error(`Missing STRIPE_PRICE_${tier.toUpperCase()} env var`);
  }

  return priceId;
}

/**
 * Ordered list of tiers from lowest to highest.
 * Used for tier comparison utilities.
 */
export const TIER_ORDER: SubscriptionTier[] = ['free', 'personal', 'pro', 'enterprise'];

/**
 * Returns true if userTier is at least as high as required tier.
 *
 * @example
 * tierAtLeast('pro', 'personal') // true
 * tierAtLeast('free', 'pro')     // false
 * tierAtLeast('pro', 'pro')      // true
 */
export function tierAtLeast(userTier: SubscriptionTier, required: SubscriptionTier): boolean {
  return TIER_ORDER.indexOf(userTier) >= TIER_ORDER.indexOf(required);
}

/**
 * Returns true if userTier is strictly higher than the comparison tier.
 *
 * @example
 * tierAbove('pro', 'personal') // true
 * tierAbove('pro', 'pro')      // false
 */
export function tierAbove(userTier: SubscriptionTier, comparison: SubscriptionTier): boolean {
  return TIER_ORDER.indexOf(userTier) > TIER_ORDER.indexOf(comparison);
}

/**
 * Returns the numeric rank of a tier (0 = free, 3 = enterprise).
 */
export function tierRank(tier: SubscriptionTier): number {
  return TIER_ORDER.indexOf(tier);
}

/**
 * Returns the TierFeatures for a given tier.
 */
export function getFeaturesForTier(tier: SubscriptionTier): TierFeatures {
  return TIER_FEATURES[tier];
}

/**
 * Resolves the tier corresponding to a given Stripe Price ID.
 * Returns null if no matching tier is found.
 */
export function getTierByStripePriceId(priceId: string): 'personal' | 'pro' | 'enterprise' | null {
  const paidTiers: Array<'personal' | 'pro' | 'enterprise'> = ['personal', 'pro', 'enterprise'];

  for (const tier of paidTiers) {
    const envVar = process.env[`STRIPE_PRICE_${tier.toUpperCase()}`];
    if (envVar && envVar === priceId) {
      return tier;
    }
  }

  return null;
}