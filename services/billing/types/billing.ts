export type SubscriptionTier = 'free' | 'personal' | 'pro' | 'enterprise';
export type SubscriptionStatus =
  | 'active'
  | 'trialing'
  | 'past_due'
  | 'canceled'
  | 'incomplete'
  | 'paused';

export interface Subscription {
  id: string;
  userId: string;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  stripePriceId: string | null;
  tier: SubscriptionTier;
  status: SubscriptionStatus;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  seatCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CheckoutRequest {
  tier: 'personal' | 'pro' | 'enterprise';
  seatCount?: number; // required for enterprise
  successUrl: string;
  cancelUrl: string;
}

export interface CheckoutResponse {
  checkoutUrl: string;
  sessionId: string;
}

export interface PortalRequest {
  returnUrl: string;
}

export interface PortalResponse {
  portalUrl: string;
}

export interface TierFeatures {
  tier: SubscriptionTier;
  maxPersonas: number;
  maxConnectedModels: number;
  analyticsAccess: boolean;
  apiAccess: boolean;
  teamCollaboration: boolean;
  customBranding: boolean;
  prioritySupport: boolean;
  ssoEnabled: boolean;
}

// Attached to req by tierEnforcement middleware
export interface BillingContext {
  subscription: Subscription;
  tier: SubscriptionTier;
  features: TierFeatures;
}

// Extend Express Request
declare global {
  namespace Express {
    interface Request {
      billing?: BillingContext;
    }
  }
}