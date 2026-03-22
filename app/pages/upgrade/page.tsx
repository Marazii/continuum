'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { CheckIcon, XMarkIcon, SparklesIcon, ArrowPathIcon } from '@heroicons/react/24/solid';
import type { PlanInfo } from '../../types/referral';
import type { SubscriptionTier } from '../../types/referral';

interface CurrentSubscription {
  tier: SubscriptionTier;
  planName: string;
  renewalDate: string | null;
  cancelAtPeriodEnd: boolean;
}

interface ReferralStats {
  totalReferrals: number;
  credited: number;
  totalEarnedCents: number;
}

interface ReferralWithLink {
  id: string;
  referrerId: string;
  refereeId: string | null;
  code: string;
  status: string;
  referrerCredited: boolean;
  refereeCredited: boolean;
  referrerCreditAmountCents: number;
  refereeCreditAmountCents: number;
  createdAt: string;
  claimedAt: string | null;
  creditedAt: string | null;
  referralLink: string;
}

const TIER_ORDER: Record<SubscriptionTier, number> = {
  free: 0,
  personal: 1,
  pro: 2,
  enterprise: 3,
};

function PlanCard({
  plan,
  currentTier,
  isLoading,
  onSelect,
}: {
  plan: PlanInfo;
  currentTier: SubscriptionTier;
  isLoading: boolean;
  onSelect: (plan: PlanInfo) => void;
}) {
  const isCurrent = plan.tier === currentTier;
  const currentOrder = TIER_ORDER[currentTier];
  const planOrder = TIER_ORDER[plan.tier];
  const isUpgrade = planOrder > currentOrder;
  const isDowngrade = planOrder < currentOrder;
  const isEnterprise = plan.tier === 'enterprise';

  let buttonLabel = 'Current Plan';
  let buttonVariant: 'primary' | 'secondary' | 'outline' | 'disabled' = 'disabled';

  if (!isCurrent) {
    if (isEnterprise) {
      buttonLabel = 'Contact Sales';
      buttonVariant = 'outline';
    } else if (isUpgrade) {
      buttonLabel = 'Upgrade';
      buttonVariant = 'primary';
    } else {
      buttonLabel = 'Downgrade';
      buttonVariant = 'secondary';
    }
  }

  const highlighted = plan.tier === 'pro';

  return (
    <div
      className={`relative rounded-2xl border p-6 flex flex-col gap-4 transition-shadow ${
        highlighted
          ? 'border-indigo-500 shadow-lg shadow-indigo-500/20 bg-indigo-950/30'
          : 'border-white/10 bg-white/5'
      } ${isCurrent ? 'ring-2 ring-indigo-400' : ''}`}
    >
      {highlighted && (
        <div className="absolute -top-3 left-1/2 -translate-x-1/2">
          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500 px-3 py-1 text-xs font-semibold text-white">
            <SparklesIcon className="h-3 w-3" />
            Most Popular
          </span>
        </div>
      )}

      {isCurrent && (
        <div className="absolute -top-3 right-4">
          <span className="inline-flex items-center rounded-full bg-green-500 px-3 py-1 text-xs font-semibold text-white">
            Current
          </span>
        </div>
      )}

      <div>
        <h3 className="text-lg font-semibold text-white">{plan.name}</h3>
        <div className="mt-2 flex items-baseline gap-1">
          {plan.priceMonthlyUSD === 0 ? (
            <span className="text-3xl font-bold text-white">Free</span>
          ) : plan.priceMonthlyUSD < 0 ? (
            <span className="text-2xl font-bold text-white">Custom</span>
          ) : (
            <>
              <span className="text-3xl font-bold text-white">${plan.priceMonthlyUSD}</span>
              <span className="text-sm text-white/50">/month</span>
            </>
          )}
        </div>
      </div>

      <ul className="flex-1 space-y-2">
        {plan.features.map((feature) => (
          <li key={feature} className="flex items-start gap-2 text-sm text-white/70">
            <CheckIcon className="h-4 w-4 shrink-0 text-indigo-400 mt-0.5" />
            <span>{feature}</span>
          </li>
        ))}
      </ul>

      <button
        onClick={() => onSelect(plan)}
        disabled={isCurrent || isLoading || buttonVariant === 'disabled'}
        className={`mt-2 w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 focus:ring-offset-gray-900 ${
          buttonVariant === 'primary'
            ? 'bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50'
            : buttonVariant === 'secondary'
            ? 'bg-white/10 text-white hover:bg-white/20 disabled:opacity-50'
            : buttonVariant === 'outline'
            ? 'border border-indigo-500 text-indigo-400 hover:bg-indigo-500/10'
            : 'bg-white/5 text-white/30 cursor-not-allowed'
        }`}
      >
        {isLoading ? (
          <span className="inline-flex items-center justify-center gap-2">
            <ArrowPathIcon className="h-4 w-4 animate-spin" />
            Processing…
          </span>
        ) : (
          buttonLabel
        )}
      </button>
    </div>
  );
}

function FeatureComparisonTable({ plans }: { plans: PlanInfo[] }) {
  const allFeatures = Array.from(new Set(plans.flatMap((p) => p.features)));

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-white/10">
            <th className="py-3 pr-4 text-left font-medium text-white/50 w-1/3">Feature</th>
            {plans.map((p) => (
              <th key={p.id} className="py-3 px-4 text-center font-semibold text-white">
                {p.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {allFeatures.map((feature, i) => (
            <tr
              key={feature}
              className={`border-b border-white/5 ${i % 2 === 0 ? 'bg-white/[0.02]' : ''}`}
            >
              <td className="py-3 pr-4 text-white/60">{feature}</td>
              {plans.map((p) => (
                <td key={p.id} className="py-3 px-4 text-center">
                  {p.features.includes(feature) ? (
                    <CheckIcon className="h-4 w-4 text-indigo-400 mx-auto" />
                  ) : (
                    <XMarkIcon className="h-4 w-4 text-white/20 mx-auto" />
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ReferralSection({
  referral,
  stats,
  onCopyLink,
  copied,
}: {
  referral: ReferralWithLink;
  stats: ReferralStats;
  onCopyLink: () => void;
  copied: boolean;
}) {
  const creditDollars = (stats.totalEarnedCents / 100).toFixed(2);

  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
      <h2 className="text-lg font-semibold text-white mb-1">Referral Program</h2>
      <p className="text-sm text-white/50 mb-5">
        Invite friends and both of you get $5 in credits when they subscribe.
      </p>

      <div className="grid grid-cols-3 gap-4 mb-5">
        <div className="rounded-xl bg-white/5 border border-white/10 p-4 text-center">
          <div className="text-2xl font-bold text-white">{stats.totalReferrals}</div>
          <div className="text-xs text-white/50 mt-1">Total Referrals</div>
        </div>
        <div className="rounded-xl bg-white/5 border border-white/10 p-4 text-center">
          <div className="text-2xl font-bold text-green-400">{stats.credited}</div>
          <div className="text-xs text-white/50 mt-1">Converted</div>
        </div>
        <div className="rounded-xl bg-white/5 border border-white/10 p-4 text-center">
          <div className="text-2xl font-bold text-indigo-400">${creditDollars}</div>
          <div className="text-xs text-white/50 mt-1">Credits Earned</div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <input
          readOnly
          value={referral.referralLink}
          className="flex-1 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/80 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          onFocus={(e) => e.target.select()}
        />
        <button
          onClick={onCopyLink}
          className="shrink-0 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 transition-colors"
        >
          {copied ? 'Copied!' : 'Copy'}
        </button>
      </div>

      <p className="mt-3 text-xs text-white/30">
        Your referral code: <span className="font-mono text-white/50">{referral.code}</span>
      </p>
    </div>
  );
}

export default function UpgradePage() {
  const router = useRouter();

  const [plans, setPlans] = useState<PlanInfo[]>([]);
  const [subscription, setSubscription] = useState<CurrentSubscription | null>(null);
  const [referral, setReferral] = useState<ReferralWithLink | null>(null);
  const [referralStats, setReferralStats] = useState<ReferralStats | null>(null);

  const [loadingPlans, setLoadingPlans] = useState(true);
  const [loadingSubscription, setLoadingSubscription] = useState(true);
  const [loadingReferral, setLoadingReferral] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showComparison, setShowComparison] = useState(false);

  useEffect(() => {
    fetchPlans();
    fetchSubscription();
    fetchReferral();
  }, []);

  async function fetchPlans() {
    setLoadingPlans(true);
    try {
      const res = await fetch('/api/billing/plans');
      if (!res.ok) throw new Error('Failed to load plans');
      const data = await res.json();
      setPlans(data.plans);
    } catch (err) {
      setError('Failed to load subscription plans. Please refresh.');
    } finally {
      setLoadingPlans(false);
    }
  }

  async function fetchSubscription() {
    setLoadingSubscription(true);
    try {
      const res = await fetch('/api/billing/subscription', {
        headers: { 'Content-Type': 'application/json' },
      });
      if (res.status === 401) {
        router.push('/login');
        return;
      }
      if (!res.ok) throw new Error('Failed to load subscription');
      const data = await res.json();
      setSubscription(data.subscription);
    } catch (err) {
      // Fallback: assume free tier if we can't load
      setSubscription({
        tier: 'free',
        planName: 'Free',
        renewalDate: null,
        cancelAtPeriodEnd: false,
      });
    } finally {
      setLoadingSubscription(false);
    }
  }

  async function fetchReferral() {
    setLoadingReferral(true);
    try {
      const res = await fetch('/api/referrals/me');
      if (res.status === 401) return;
      if (!res.ok) throw new Error('Failed to load referral');
      const data = await res.json();
      setReferral(data.referral);
      setReferralStats(data.stats);
    } catch {
      // Referral section just won't show
    } finally {
      setLoadingReferral(false);
    }
  }

  async function handleSelectPlan(plan: PlanInfo) {
    if (!subscription) return;
    if (plan.tier === subscription.tier) return;

    if (plan.tier === 'enterprise') {
      window.open('mailto:sales@continuum.ai?subject=Enterprise%20Inquiry', '_blank');
      return;
    }

    setError(null);
    setSuccessMessage(null);

    if (subscription.tier !== 'free' && plan.stripePriceId) {
      // Changing between paid plans — use change-plan API
      setActionLoading(plan.id);
      try {
        const res = await fetch('/api/billing/change-plan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ planId: plan.stripePriceId }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to change plan');
        setSuccessMessage(`Successfully ${TIER_ORDER[plan.tier] > TIER_ORDER[subscription.tier] ? 'upgraded' : 'downgraded'} to ${plan.name}!`);
        setSubscription((prev) =>
          prev ? { ...prev, tier: plan.tier, planName: plan.name } : prev
        );
      } catch (err: any) {
        setError(err.message || 'Failed to change plan. Please try again.');
      } finally {
        setActionLoading(null);
      }
    } else if (subscription.tier === 'free' && plan.stripePriceId) {
      // Free -> paid: redirect to Stripe portal / checkout
      setActionLoading(plan.id);
      try {
        const res = await fetch('/api/billing/portal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ returnUrl: window.location.href }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to open billing portal');
        window.location.href = data.url;
      } catch (err: any) {
        setError(err.message || 'Failed to open billing portal. Please try again.');
        setActionLoading(null);
      }
    } else if (plan.tier === 'free') {
      // Downgrading to free — open portal
      setActionLoading(plan.id);
      try {
        const res = await fetch('/api/billing/portal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ returnUrl: window.location.href }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to open billing portal');
        window.location.href = data.url;
      } catch (err: any) {
        setError(err.message || 'Failed to open billing portal. Please try again.');
        setActionLoading(null);
      }
    }
  }

  async function handleManageBilling() {
    setError(null);
    setActionLoading('portal');
    try {
      const res = await fetch('/api/billing/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ returnUrl: window.location.href }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to open billing portal');
      window.location.href = data.url;
    } catch (err: any) {
      setError(err.message || 'Failed to open billing portal.');
    } finally {
      setActionLoading(null);
    }
  }

  function handleCopyLink() {
    if (!referral) return;
    navigator.clipboard.writeText(referral.referralLink).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  const currentTier = subscription?.tier ?? 'free';
  const isLoading = loadingPlans || loadingSubscription;

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <div className="max-w-6xl mx-auto px-4 py-12 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-10 text-center">
          <h1 className="text-3xl font-bold text-white sm:text-4xl">Subscription Plans</h1>
          <p className="mt-3 text-lg text-white/50">
            Choose the plan that works best for you. Upgrade or downgrade at any time.
          </p>
          {subscription && subscription.tier !== 'free' && (
            <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-white/60">
              <span>
                Current plan: <span className="font-semibold text-white">{subscription.planName}</span>
              </span>
              {subscription.renewalDate && !subscription.cancelAtPeriodEnd && (
                <span>· Renews {new Date(subscription.renewalDate).toLocaleDateString()}</span>
              )}
              {subscription.cancelAtPeriodEnd && (
                <span className="text-amber-400">· Cancels at period end</span>
              )}
              <button
                onClick={handleManageBilling}
                disabled={actionLoading === 'portal'}
                className="ml-2 text-indigo-400 hover:text-indigo-300 underline underline-offset-2 transition-colors disabled:opacity-50"
              >
                {actionLoading === 'portal' ? 'Loading…' : 'Manage billing'}
              </button>
            </div>
          )}
        </div>

        {/* Error / Success */}
        {error && (
          <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400 flex items-center justify-between">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="ml-4 text-red-400 hover:text-red-300">
              <XMarkIcon className="h-4 w-4" />
            </button>
          </div>
        )}
        {successMessage && (
          <div className="mb-6 rounded-xl border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-400 flex items-center justify-between">
            <span>{successMessage}</span>
            <button onClick={() => setSuccessMessage(null)} className="ml-4 text-green-400 hover:text-green-300">
              <XMarkIcon className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Plan Cards */}
        {isLoading ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-80 rounded-2xl border border-white/10 bg-white/5 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {plans.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                currentTier={currentTier}
                isLoading={actionLoading === plan.id}
                onSelect={handleSelectPlan}
              />
            ))}
          </div>
        )}

        {/* Feature Comparison Toggle */}
        {!isLoading && plans.length > 0 && (
          <div className="mt-10">
            <button
              onClick={() => setShowComparison((v) => !v)}
              className="mx-auto flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-5 py-2.5 text-sm font-medium text-white/60 hover:bg-white/10 hover:text-white transition-all"
            >
              {showComparison ? 'Hide' : 'Show'} full feature comparison
            </button>

            {showComparison && (
              <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-6">
                <h2 className="text-lg font-semibold text-white mb-4">Feature Comparison</h2>
                <FeatureComparisonTable plans={plans} />
              </div>
            )}
          </div>
        )}

        {/* Referral Section */}
        {!loadingReferral && referral && referralStats && (
          <div className="mt-10">
            <ReferralSection
              referral={referral}
              stats={referralStats}
              onCopyLink={handleCopyLink}
              copied={copied}
            />
          </div>
        )}
        {loadingReferral && (
          <div className="mt-10 h-48 rounded-2xl border border-white/10 bg-white/5 animate-pulse" />
        )}

        {/* FAQ / Help */}
        <div className="mt-10 rounded-2xl border border-white/10 bg-white/5 p-6">
          <h2 className="text-lg font-semibold text-white mb-4">Frequently Asked Questions</h2>
          <div className="space-y-4">
            {[
              {
                q: 'Can I change my plan at any time?',
                a: 'Yes. Upgrades take effect immediately and you are billed a prorated amount. Downgrades take effect at the end of your current billing period.',
              },
              {
                q: 'What happens to my data if I downgrade?',
                a: 'Your data is preserved but access to tier-gated features will be restricted. You can upgrade again at any time to regain full access.',
              },
              {
                q: 'How do referral credits work?',
                a: 'When a friend signs up using your referral link and subscribes to a paid plan, both of you receive $5 in account credits automatically applied to your next invoice.',
              },
              {
                q: 'Is there a free trial?',
                a: 'All paid plans come with a 14-day free trial. No credit card required to start.',
              },
            ].map((item) => (
              <div key={item.q} className="border-b border-white/5 pb-4 last:border-0 last:pb-0">
                <h3 className="text-sm font-medium text-white">{item.q}</h3>
                <p className="mt-1 text-sm text-white/50">{item.a}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Contact */}
        <p className="mt-8 text-center text-sm text-white/30">
          Have questions?{' '}
          <a
            href="mailto:support@continuum.ai"
            className="text-indigo-400 hover:text-indigo-300 underline underline-offset-2"
          >
            Contact support
          </a>{' '}
          or{' '}
          <a
            href="mailto:sales@continuum.ai"
            className="text-indigo-400 hover:text-indigo-300 underline underline-offset-2"
          >
            talk to sales
          </a>
          .
        </p>
      </div>
    </div>
  );
}