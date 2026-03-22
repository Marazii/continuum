'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { MobileTopBar } from '@/components/MobileTopBar';

interface Tier {
  name: string;
  price: string;
  referralsNeeded: number | string;
  contextLimit: string;
  personas: number | string;
  migrationExports: string;
  prioritySupport: boolean;
  apiAccess: boolean;
  ssoSaml: boolean;
  auditLogs: boolean;
}

const TIERS: Tier[] = [
  {
    name: 'Free',
    price: '$0/mo',
    referralsNeeded: 0,
    contextLimit: '50 MB',
    personas: 3,
    migrationExports: '2/month',
    prioritySupport: false,
    apiAccess: false,
    ssoSaml: false,
    auditLogs: false,
  },
  {
    name: 'Pro',
    price: '$12/mo',
    referralsNeeded: 3,
    contextLimit: '500 MB',
    personas: 10,
    migrationExports: 'Unlimited',
    prioritySupport: true,
    apiAccess: true,
    ssoSaml: false,
    auditLogs: false,
  },
  {
    name: 'Team',
    price: '$39/mo',
    referralsNeeded: 10,
    contextLimit: '5 GB',
    personas: 'Unlimited',
    migrationExports: 'Unlimited',
    prioritySupport: true,
    apiAccess: true,
    ssoSaml: true,
    auditLogs: false,
  },
  {
    name: 'Enterprise',
    price: 'Custom',
    referralsNeeded: 'Contact us',
    contextLimit: 'Unlimited',
    personas: 'Unlimited',
    migrationExports: 'Unlimited',
    prioritySupport: true,
    apiAccess: true,
    ssoSaml: true,
    auditLogs: true,
  },
];

const FEATURE_ROWS: Array<{ label: string; key: keyof Tier }> = [
  { label: 'Price', key: 'price' },
  { label: 'Referrals Needed', key: 'referralsNeeded' },
  { label: 'Context Limit', key: 'contextLimit' },
  { label: 'Personas', key: 'personas' },
  { label: 'Migration Exports', key: 'migrationExports' },
  { label: 'Priority Support', key: 'prioritySupport' },
  { label: 'API Access', key: 'apiAccess' },
  { label: 'SSO / SAML', key: 'ssoSaml' },
  { label: 'Audit Logs', key: 'auditLogs' },
];

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function XMarkIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
    </svg>
  );
}

function CopyIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
    </svg>
  );
}

function renderCellValue(tier: Tier, key: keyof Tier): React.ReactNode {
  const value = tier[key];
  if (typeof value === 'boolean') {
    return value ? (
      <CheckIcon className="w-5 h-5 text-green-500 mx-auto" />
    ) : (
      <XMarkIcon className="w-5 h-5 text-gray-300 mx-auto" />
    );
  }
  return <span className="text-sm text-gray-700">{String(value)}</span>;
}

export default function ReferralPage() {
  const [copied, setCopied] = useState(false);
  const [currentPlan] = useState<string>('Free');
  const referralLink = 'https://continuum.ai/join?ref=USER123';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for browsers without clipboard API
      const textarea = document.createElement('textarea');
      textarea.value = referralLink;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  const handleUpgrade = (tierName: string) => {
    // Navigate to upgrade/checkout flow
    window.location.href = `/upgrade?plan=${tierName.toLowerCase()}`;
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <MobileTopBar
        title="Referral & Upgrade"
        showBack
        backHref="/dashboard"
      />

      <main className="mobile-page-body md:pt-0 md:pb-0 max-w-5xl mx-auto px-4 py-6 md:px-6 md:py-10">
        {/* Page Header */}
        <div className="mb-8">
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900">
            Referral &amp; Upgrade
          </h1>
          <p className="mt-2 text-gray-500 text-sm md:text-base">
            Invite friends to earn free upgrades, or choose a plan that fits your needs.
          </p>
        </div>

        {/* ── Referral Section ── */}
        <section
          aria-labelledby="referral-heading"
          className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 md:p-8 mb-8"
        >
          <h2
            id="referral-heading"
            className="text-lg md:text-xl font-semibold text-gray-900 mb-1"
          >
            Share &amp; Earn
          </h2>
          <p className="text-sm text-gray-500 mb-5">
            Refer 3 friends and unlock the Pro plan free for one month. Each
            accepted referral is tracked automatically.
          </p>

          {/* Referral stats */}
          <div className="grid grid-cols-3 gap-3 mb-6">
            {[
              { label: 'Referrals Sent', value: '7' },
              { label: 'Accepted', value: '4' },
              { label: 'Rewards Earned', value: '1 mo Pro' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="bg-indigo-50 rounded-xl p-3 text-center"
              >
                <p className="text-xl md:text-2xl font-bold text-indigo-700">
                  {stat.value}
                </p>
                <p className="text-xs text-indigo-500 mt-0.5 leading-tight">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>

          {/* Referral link copy box — full-width, stacked on mobile */}
          <div className="w-full">
            <label
              htmlFor="referral-link"
              className="block text-sm font-medium text-gray-700 mb-2"
            >
              Your referral link
            </label>
            <div className="flex flex-col xs:flex-row gap-2 w-full">
              <div className="flex-1 min-w-0">
                <input
                  id="referral-link"
                  type="text"
                  readOnly
                  value={referralLink}
                  className="w-full min-h-[44px] px-3 py-2 bg-gray-100 border border-gray-200 rounded-lg text-sm text-gray-700 font-mono truncate focus:outline-none focus:ring-2 focus:ring-indigo-400"
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                  aria-label="Referral link"
                />
              </div>
              <button
                onClick={handleCopy}
                aria-label={copied ? 'Copied!' : 'Copy referral link'}
                className="
                  flex items-center justify-center gap-2
                  min-h-[44px] min-w-[44px]
                  px-4 py-2
                  bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800
                  text-white text-sm font-medium
                  rounded-lg
                  transition-colors duration-150
                  touch-target
                  whitespace-nowrap
                  w-full xs:w-auto
                "
              >
                <CopyIcon className="w-4 h-4 flex-shrink-0" />
                {copied ? 'Copied!' : 'Copy Link'}
              </button>
            </div>
            {copied && (
              <p
                role="status"
                aria-live="polite"
                className="mt-2 text-xs text-green-600 font-medium"
              >
                ✓ Link copied to clipboard
              </p>
            )}
          </div>

          {/* Share buttons */}
          <div className="mt-5 flex flex-wrap gap-2">
            <a
              href={`mailto:?subject=Join%20Continuum&body=Check%20out%20Continuum%3A%20${encodeURIComponent(referralLink)}`}
              className="
                flex items-center gap-1.5 min-h-[44px] px-4 py-2
                border border-gray-200 rounded-lg
                text-sm text-gray-700 hover:bg-gray-50
                transition-colors
                touch-target
              "
            >
              Share via Email
            </a>
            <a
              href={`https://twitter.com/intent/tweet?text=${encodeURIComponent('Try Continuum — AI context management: ' + referralLink)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="
                flex items-center gap-1.5 min-h-[44px] px-4 py-2
                border border-gray-200 rounded-lg
                text-sm text-gray-700 hover:bg-gray-50
                transition-colors
                touch-target
              "
            >
              Share on Twitter/X
            </a>
            <a
              href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(referralLink)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="
                flex items-center gap-1.5 min-h-[44px] px-4 py-2
                border border-gray-200 rounded-lg
                text-sm text-gray-700 hover:bg-gray-50
                transition-colors
                touch-target
              "
            >
              Share on LinkedIn
            </a>
          </div>
        </section>

        {/* ── Tier Comparison Section ── */}
        <section aria-labelledby="plans-heading" className="mb-8">
          <h2
            id="plans-heading"
            className="text-lg md:text-xl font-semibold text-gray-900 mb-4"
          >
            Choose Your Plan
          </h2>

          {/* Horizontal scroll wrapper for the table */}
          <div className="w-full overflow-x-auto rounded-2xl shadow-sm border border-gray-100 bg-white">
            <table
              className="w-full min-w-[560px] border-collapse text-left"
              aria-label="Plan comparison table"
            >
              <thead>
                <tr className="border-b border-gray-100">
                  <th
                    scope="col"
                    className="sticky left-0 bg-white z-10 py-4 pl-5 pr-4 text-sm font-semibold text-gray-900 w-36"
                  >
                    Feature
                  </th>
                  {TIERS.map((tier) => (
                    <th
                      key={tier.name}
                      scope="col"
                      className={`py-4 px-4 text-center text-sm font-semibold ${
                        tier.name === currentPlan
                          ? 'text-indigo-700 bg-indigo-50'
                          : 'text-gray-900'
                      }`}
                    >
                      <div className="flex flex-col items-center gap-1">
                        <span>{tier.name}</span>
                        {tier.name === currentPlan && (
                          <span className="inline-block px-2 py-0.5 bg-indigo-100 text-indigo-600 text-xs rounded-full font-medium">
                            Current
                          </span>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {FEATURE_ROWS.map((row, rowIdx) => (
                  <tr
                    key={row.key}
                    className={rowIdx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}
                  >
                    <td className="sticky left-0 z-10 py-3 pl-5 pr-4 text-sm text-gray-600 font-medium bg-inherit whitespace-nowrap">
                      {row.label}
                    </td>
                    {TIERS.map((tier) => (
                      <td
                        key={tier.name}
                        className={`py-3 px-4 text-center ${
                          tier.name === currentPlan ? 'bg-indigo-50' : ''
                        }`}
                      >
                        {renderCellValue(tier, row.key)}
                      </td>
                    ))}
                  </tr>
                ))}
                {/* CTA row */}
                <tr className="border-t border-gray-100 bg-white">
                  <td className="sticky left-0 z-10 py-4 pl-5 pr-4 bg-white" />
                  {TIERS.map((tier) => (
                    <td key={tier.name} className="py-4 px-3 text-center">
                      {tier.name === currentPlan ? (
                        <span className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-sm text-gray-400 border border-gray-200 rounded-lg w-full cursor-default">
                          Current Plan
                        </span>
                      ) : tier.name === 'Enterprise' ? (
                        <Link
                          href="/enterprise/contact"
                          className="
                            inline-flex items-center justify-center
                            min-h-[44px] px-4 py-2
                            text-sm font-medium
                            text-indigo-700 border border-indigo-300
                            rounded-lg hover:bg-indigo-50
                            transition-colors w-full
                            touch-target
                          "
                        >
                          Contact Sales
                        </Link>
                      ) : (
                        <button
                          onClick={() => handleUpgrade(tier.name)}
                          className="
                            inline-flex items-center justify-center
                            min-h-[44px] px-4 py-2
                            text-sm font-semibold
                            text-white bg-indigo-600
                            hover:bg-indigo-700 active:bg-indigo-800
                            rounded-lg transition-colors w-full
                            touch-target
                          "
                        >
                          Upgrade
                        </button>
                      )}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          <p className="mt-3 text-xs text-gray-400 text-center">
            Prices shown in USD. Annual billing saves up to 20%.{' '}
            <Link
              href="/terms"
              className="underline hover:text-gray-600"
            >
              Terms apply.
            </Link>
          </p>
        </section>

        {/* ── Upgrade CTA Banner ── */}
        <section
          aria-labelledby="upgrade-cta-heading"
          className="bg-gradient-to-br from-indigo-600 to-indigo-800 rounded-2xl p-6 md:p-10 text-white text-center"
        >
          <h2
            id="upgrade-cta-heading"
            className="text-xl md:text-2xl font-bold mb-2"
          >
            Ready to unlock more?
          </h2>
          <p className="text-indigo-200 text-sm md:text-base mb-6 max-w-lg mx-auto">
            Upgrade to Pro or Team and get unlimited migrations, more personas,
            priority support, and full API access — all from one dashboard.
          </p>
          <button
            onClick={() => handleUpgrade('Pro')}
            className="
              w-full min-h-[44px]
              bg-white text-indigo-700
              font-semibold text-base
              rounded-xl px-8 py-3
              hover:bg-indigo-50 active:bg-indigo-100
              transition-colors
              touch-target
              md:w-auto
            "
          >
            Upgrade to Pro — $12/mo
          </button>
          <p className="mt-3 text-xs text-indigo-300">
            Cancel anytime. No credit card required for referral rewards.
          </p>
        </section>

        {/* ── FAQ Section ── */}
        <section aria-labelledby="faq-heading" className="mt-10">
          <h2
            id="faq-heading"
            className="text-lg md:text-xl font-semibold text-gray-900 mb-4"
          >
            Frequently Asked Questions
          </h2>
          <div className="space-y-3">
            {[
              {
                q: 'How do referral rewards work?',
                a: 'When a friend signs up using your referral link and verifies their email, you earn one referral credit. Every 3 credits unlock one free month of Pro.',
              },
              {
                q: 'Can I stack referral rewards?',
                a: 'Yes! Rewards accumulate. 6 accepted referrals = 2 free Pro months, and so on. There is no cap.',
              },
              {
                q: 'What happens to my data if I downgrade?',
                a: 'Your data is preserved. You will retain read access but editing and exports will be limited to the Free tier quotas.',
              },
              {
                q: 'Is there a free trial for Pro or Team?',
                a: 'Yes — new accounts get a 14-day Pro trial automatically. Referral rewards extend on top of your trial period.',
              },
            ].map((item) => (
              <FAQItem key={item.q} question={item.q} answer={item.a} />
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

function FAQItem({ question, answer }: { question: string; answer: string }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="bg-white border border-gray-100 rounded-xl shadow-sm overflow-hidden">
      <button
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="
          w-full flex items-center justify-between
          min-h-[52px] px-5 py-3
          text-left text-sm font-medium text-gray-900
          hover:bg-gray-50 transition-colors
          touch-target
        "
      >
        <span>{question}</span>
        <span
          className={`ml-4 flex-shrink-0 w-5 h-5 text-gray-400 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              fillRule="evenodd"
              d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
              clipRule="evenodd"
            />
          </svg>
        </span>
      </button>
      {open && (
        <div className="px-5 pb-4 text-sm text-gray-600 leading-relaxed border-t border-gray-100">
          <p className="pt-3">{answer}</p>
        </div>
      )}
    </div>
  );
}