import { PlanInfo } from '../types/referral';

export const PLANS: PlanInfo[] = [
  {
    id: 'free',
    name: 'Free',
    tier: 'free',
    priceMonthlyUSD: 0,
    features: [
      '1 LMEF profile',
      '1 connected model',
      'Basic extraction (500 messages)',
      'Community support',
    ],
    stripePriceId: '',
  },
  {
    id: 'personal',
    name: 'Personal',
    tier: 'personal',
    priceMonthlyUSD: 9,
    features: [
      '3 LMEF profiles',
      '3 connected models',
      'Full extraction (unlimited messages)',
      'Persona management',
      'Priority support',
    ],
    stripePriceId: process.env.STRIPE_PRICE_PERSONAL ?? '',
  },
  {
    id: 'pro',
    name: 'Pro',
    tier: 'pro',
    priceMonthlyUSD: 29,
    features: [
      'Unlimited LMEF profiles',
      'Unlimited connected models',
      'Model router',
      'Privacy score dashboard',
      'GDPR/CCPA reports',
      'API access',
    ],
    stripePriceId: process.env.STRIPE_PRICE_PRO ?? '',
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    tier: 'enterprise',
    priceMonthlyUSD: 99,
    features: [
      'Everything in Pro',
      'Unlimited team members',
      'SSO / SAML',
      'Custom data retention policies',
      'Dedicated account manager',
      'SLA guarantees',
      'Custom integrations',
      'On-premise deployment option',
    ],
    stripePriceId: process.env.STRIPE_PRICE_ENTERPRISE ?? '',
  },
];