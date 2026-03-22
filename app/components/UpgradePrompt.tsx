'use client';

import React, { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import type { UpgradePromptProps } from '../../types/upgrade';
import type { PlanInfo } from '../../types/referral';

const TIER_ORDER: Record<string, number> = {
  free: 0,
  personal: 1,
  pro: 2,
  enterprise: 3,
};

const TIER_COLORS: Record<string, { badge: string; button: string; ring: string }> = {
  personal: {
    badge: 'bg-blue-100 text-blue-800',
    button: 'bg-blue-600 hover:bg-blue-700 focus:ring-blue-500',
    ring: 'ring-blue-500',
  },
  pro: {
    badge: 'bg-purple-100 text-purple-800',
    button: 'bg-purple-600 hover:bg-purple-700 focus:ring-purple-500',
    ring: 'ring-purple-500',
  },
  enterprise: {
    badge: 'bg-amber-100 text-amber-800',
    button: 'bg-amber-600 hover:bg-amber-700 focus:ring-amber-500',
    ring: 'ring-amber-500',
  },
};

const TIER_ICONS: Record<string, React.ReactNode> = {
  personal: (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className="h-8 w-8 text-blue-500"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
      />
    </svg>
  ),
  pro: (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className="h-8 w-8 text-purple-500"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M13 10V3L4 14h7v7l9-11h-7z"
      />
    </svg>
  ),
  enterprise: (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className="h-8 w-8 text-amber-500"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
      />
    </svg>
  ),
};

function FeatureCheck({ text }: { text: string }) {
  return (
    <li className="flex items-start gap-2">
      <svg
        className="h-5 w-5 flex-shrink-0 text-green-500 mt-0.5"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
      >
        <path
          fillRule="evenodd"
          d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
          clipRule="evenodd"
        />
      </svg>
      <span className="text-sm text-gray-700">{text}</span>
    </li>
  );
}

interface PlanCardProps {
  plan: PlanInfo;
  isRequired: boolean;
  onSelect: (plan: PlanInfo) => void;
}

function PlanCard({ plan, isRequired, onSelect }: PlanCardProps) {
  const colors = TIER_COLORS[plan.tier] ?? TIER_COLORS.personal;

  return (
    <div
      className={`relative flex flex-col rounded-xl border-2 bg-white p-5 shadow-sm transition-shadow hover:shadow-md ${
        isRequired ? `border-current ${colors.ring} ring-2` : 'border-gray-200'
      }`}
    >
      {isRequired && (
        <span
          className={`absolute -top-3 left-1/2 -translate-x-1/2 rounded-full px-3 py-0.5 text-xs font-semibold ${colors.badge}`}
        >
          Recommended
        </span>
      )}

      <div className="mb-4 flex items-center gap-3">
        {TIER_ICONS[plan.tier]}
        <div>
          <h3 className="text-base font-semibold text-gray-900">{plan.name}</h3>
          <p className="text-sm text-gray-500">
            {plan.priceMonthlyUSD === 0 ? (
              'Free'
            ) : (
              <>
                <span className="text-xl font-bold text-gray-900">
                  ${plan.priceMonthlyUSD}
                </span>
                <span className="text-gray-500"> / mo</span>
              </>
            )}
          </p>
        </div>
      </div>

      <ul className="mb-5 flex-1 space-y-1.5">
        {plan.features.map((feature) => (
          <FeatureCheck key={feature} text={feature} />
        ))}
      </ul>

      {plan.tier !== 'free' && (
        <button
          type="button"
          onClick={() => onSelect(plan)}
          className={`w-full rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 ${colors.button}`}
        >
          Upgrade to {plan.name}
        </button>
      )}
    </div>
  );
}

export default function UpgradePrompt({
  requiredTier,
  featureName,
  onDismiss,
  onUpgrade,
}: UpgradePromptProps) {
  const router = useRouter();
  const overlayRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const [plans, setPlans] = React.useState<PlanInfo[]>([]);
  const [loadingPlans, setLoadingPlans] = React.useState(true);
  const [plansError, setPlansError] = React.useState<string | null>(null);
  const [upgrading, setUpgrading] = React.useState(false);
  const [upgradeError, setUpgradeError] = React.useState<string | null>(null);

  // Focus trap: focus the close button when modal opens
  useEffect(() => {
    closeBtnRef.current?.focus();
  }, []);

  // Close on Escape
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onDismiss();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onDismiss]);

  // Prevent body scroll while modal is open
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  // Fetch plans
  useEffect(() => {
    let cancelled = false;
    async function fetchPlans() {
      try {
        const res = await fetch('/api/billing/plans');
        if (!res.ok) {
          throw new Error(`Failed to load plans (${res.status})`);
        }
        const data = await res.json();
        if (!cancelled) {
          // Filter to plans at or above the required tier (excluding free)
          const filtered = (data.plans as PlanInfo[]).filter(
            (p) =>
              p.tier !== 'free' &&
              TIER_ORDER[p.tier] >= TIER_ORDER[requiredTier]
          );
          setPlans(filtered);
        }
      } catch (err) {
        if (!cancelled) {
          setPlansError(
            err instanceof Error ? err.message : 'Could not load plans.'
          );
        }
      } finally {
        if (!cancelled) setLoadingPlans(false);
      }
    }
    fetchPlans();
    return () => {
      cancelled = true;
    };
  }, [requiredTier]);

  async function handleSelectPlan(plan: PlanInfo) {
    setUpgrading(true);
    setUpgradeError(null);
    try {
      if (onUpgrade) {
        onUpgrade();
        return;
      }
      // Try to change plan directly
      const res = await fetch('/api/billing/change-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId: plan.stripePriceId }),
      });
      if (res.ok) {
        // Navigate to upgrade success / manage page
        router.push(`/upgrade?upgraded=${plan.tier}`);
        onDismiss();
        return;
      }
      // If change-plan fails or no stripePriceId, fall back to portal
      const portalRes = await fetch('/api/billing/portal', { method: 'POST' });
      if (!portalRes.ok) {
        throw new Error('Could not open billing portal.');
      }
      const portalData = await portalRes.json();
      if (portalData.url) {
        window.location.href = portalData.url;
      } else {
        throw new Error('No portal URL returned.');
      }
    } catch (err) {
      setUpgradeError(
        err instanceof Error ? err.message : 'Something went wrong. Please try again.'
      );
      setUpgrading(false);
    }
  }

  function handleViewAllPlans() {
    router.push('/upgrade');
    onDismiss();
  }

  function handleOverlayClick(e: React.MouseEvent<HTMLDivElement>) {
    if (e.target === overlayRef.current) {
      onDismiss();
    }
  }

  const tierLabel =
    requiredTier.charAt(0).toUpperCase() + requiredTier.slice(1);

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-prompt-title"
      aria-describedby="upgrade-prompt-description"
      onClick={handleOverlayClick}
    >
      <div
        ref={dialogRef}
        className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-gray-50 shadow-2xl ring-1 ring-black/5"
        role="document"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-start justify-between rounded-t-2xl bg-white px-6 py-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-600">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-5 w-5 text-white"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                />
              </svg>
            </div>
            <div>
              <h2
                id="upgrade-prompt-title"
                className="text-lg font-semibold text-gray-900"
              >
                Upgrade Required
              </h2>
              <p
                id="upgrade-prompt-description"
                className="text-sm text-gray-500"
              >
                <strong className="font-medium text-gray-700">{featureName}</strong>{' '}
                requires the{' '}
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                    TIER_COLORS[requiredTier]?.badge ?? 'bg-gray-100 text-gray-800'
                  }`}
                >
                  {tierLabel}
                </span>{' '}
                plan or higher.
              </p>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onDismiss}
            className="ml-4 flex-shrink-0 rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            aria-label="Close upgrade prompt"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5">
          {/* Upgrade error */}
          {upgradeError && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-4 w-4 flex-shrink-0 mt-0.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
              <span>{upgradeError}</span>
            </div>
          )}

          {upgrading && (
            <div className="mb-4 flex items-center gap-3 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-700">
              <svg
                className="h-4 w-4 animate-spin"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                />
              </svg>
              <span>Redirecting to billing…</span>
            </div>
          )}

          {/* Plans */}
          {loadingPlans ? (
            <div className="flex flex-col items-center justify-center py-12 text-gray-400">
              <svg
                className="h-8 w-8 animate-spin mb-3"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                />
              </svg>
              <p className="text-sm">Loading plans…</p>
            </div>
          ) : plansError ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50 py-10 text-center text-red-600">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-8 w-8 mb-2"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <p className="text-sm font-medium">{plansError}</p>
              <button
                type="button"
                onClick={handleViewAllPlans}
                className="mt-3 text-sm font-semibold text-red-700 underline hover:no-underline"
              >
                View plans page →
              </button>
            </div>
          ) : plans.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-gray-200 bg-white py-10 text-center text-gray-500">
              <p className="text-sm">No eligible plans found.</p>
              <button
                type="button"
                onClick={handleViewAllPlans}
                className="mt-3 text-sm font-semibold text-indigo-600 underline hover:no-underline"
              >
                View all plans →
              </button>
            </div>
          ) : (
            <div
              className={`grid gap-4 ${
                plans.length === 1
                  ? 'grid-cols-1 max-w-sm mx-auto'
                  : plans.length === 2
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
              }`}
            >
              {plans.map((plan) => (
                <PlanCard
                  key={plan.id}
                  plan={plan}
                  isRequired={plan.tier === requiredTier}
                  onSelect={handleSelectPlan}
                />
              ))}
            </div>
          )}

          {/* Referral hint */}
          <div className="mt-5 rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3">
            <div className="flex items-start gap-3">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-5 w-5 flex-shrink-0 text-indigo-500 mt-0.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12a2 2 0 110-4h14a2 2 0 110 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7"
                />
              </svg>
              <p className="text-sm text-indigo-700">
                <span className="font-semibold">Earn credits!</span> Refer a
                friend and you'll both receive $5 in account credits toward any
                paid plan.{' '}
                <button
                  type="button"
                  className="font-semibold underline hover:no-underline focus:outline-none"
                  onClick={() => {
                    router.push('/upgrade#referrals');
                    onDismiss();
                  }}
                >
                  Get your referral link →
                </button>
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="sticky bottom-0 flex items-center justify-between rounded-b-2xl border-t border-gray-200 bg-white px-6 py-3">
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-lg px-4 py-2 text-sm font-medium text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
          >
            Maybe later
          </button>
          <button
            type="button"
            onClick={handleViewAllPlans}
            className="rounded-lg px-4 py-2 text-sm font-medium text-indigo-600 transition-colors hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
          >
            Compare all plans
          </button>
        </div>
      </div>
    </div>
  );
}