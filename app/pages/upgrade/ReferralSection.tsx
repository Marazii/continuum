'use client';

import { useEffect, useState, useCallback } from 'react';
import { Copy, Check, Users, DollarSign, Gift, ExternalLink } from 'lucide-react';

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
  status: 'pending' | 'claimed' | 'credited';
  referrerCredited: boolean;
  refereeCredited: boolean;
  referrerCreditAmountCents: number;
  refereeCreditAmountCents: number;
  createdAt: string;
  claimedAt: string | null;
  creditedAt: string | null;
  referralLink: string;
}

interface ReferralSectionData {
  referral: ReferralWithLink;
  stats: ReferralStats;
}

function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export default function ReferralSection() {
  const [data, setData] = useState<ReferralSectionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const fetchReferralData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await fetch('/api/referrals/me', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error ?? `Failed to load referral data (${response.status})`);
      }

      const json = await response.json();
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load referral data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReferralData();
  }, [fetchReferralData]);

  const handleCopyLink = useCallback(async () => {
    if (!data?.referral.referralLink) return;

    try {
      await navigator.clipboard.writeText(data.referral.referralLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for browsers that don't support clipboard API
      const textArea = document.createElement('textarea');
      textArea.value = data.referral.referralLink;
      textArea.style.position = 'fixed';
      textArea.style.left = '-9999px';
      textArea.style.top = '-9999px';
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {
        // Silent fail
      } finally {
        document.body.removeChild(textArea);
      }
    }
  }, [data?.referral.referralLink]);

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200 p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-6 bg-gray-200 rounded w-1/3" />
          <div className="h-4 bg-gray-200 rounded w-2/3" />
          <div className="h-12 bg-gray-200 rounded" />
          <div className="grid grid-cols-3 gap-4">
            <div className="h-20 bg-gray-200 rounded" />
            <div className="h-20 bg-gray-200 rounded" />
            <div className="h-20 bg-gray-200 rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-2xl border border-red-200 p-8">
        <div className="flex items-center gap-3 text-red-600 mb-3">
          <Gift className="w-5 h-5 flex-shrink-0" />
          <h2 className="text-lg font-semibold">Referral Program</h2>
        </div>
        <p className="text-red-500 text-sm mb-4">{error}</p>
        <button
          onClick={fetchReferralData}
          className="text-sm text-red-600 underline hover:text-red-700 transition-colors"
        >
          Try again
        </button>
      </div>
    );
  }

  if (!data) return null;

  const { referral, stats } = data;
  const referrerCreditDollars = formatCents(referral.referrerCreditAmountCents);
  const refereeCreditDollars = formatCents(referral.refereeCreditAmountCents);

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-8">
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Gift className="w-5 h-5 text-indigo-600" />
            <h2 className="text-xl font-semibold text-gray-900">Refer &amp; Earn</h2>
          </div>
          <p className="text-gray-500 text-sm">
            Share your unique link. You earn{' '}
            <span className="font-medium text-gray-700">{referrerCreditDollars}</span> and your
            friend gets{' '}
            <span className="font-medium text-gray-700">{refereeCreditDollars}</span> in account
            credits when they sign up and subscribe.
          </p>
        </div>
      </div>

      {/* Referral Link */}
      <div className="mb-8">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Your referral link
        </label>
        <div className="flex items-center gap-2">
          <div className="flex-1 flex items-center bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 min-w-0">
            <span className="text-gray-600 text-sm truncate select-all flex-1">
              {referral.referralLink}
            </span>
          </div>
          <button
            onClick={handleCopyLink}
            aria-label="Copy referral link"
            className={`
              flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200 flex-shrink-0
              ${copied
                ? 'bg-green-100 text-green-700 border border-green-200'
                : 'bg-indigo-600 hover:bg-indigo-700 text-white border border-indigo-600'
              }
            `}
          >
            {copied ? (
              <>
                <Check className="w-4 h-4" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>

        {/* Referral code */}
        <div className="mt-2 flex items-center gap-2">
          <span className="text-xs text-gray-400">Code:</span>
          <code className="text-xs font-mono bg-gray-100 text-gray-600 px-2 py-0.5 rounded">
            {referral.code}
          </code>
          <a
            href={referral.referralLink}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-indigo-500 hover:text-indigo-700 flex items-center gap-1 transition-colors"
          >
            Preview <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
          <div className="flex items-center gap-2 mb-2">
            <Users className="w-4 h-4 text-indigo-500" />
            <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
              Total Referrals
            </span>
          </div>
          <p className="text-2xl font-bold text-gray-900">{stats.totalReferrals}</p>
          <p className="text-xs text-gray-400 mt-1">Friends invited</p>
        </div>

        <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
          <div className="flex items-center gap-2 mb-2">
            <Check className="w-4 h-4 text-green-500" />
            <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
              Credited
            </span>
          </div>
          <p className="text-2xl font-bold text-gray-900">{stats.credited}</p>
          <p className="text-xs text-gray-400 mt-1">Successful conversions</p>
        </div>

        <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
          <div className="flex items-center gap-2 mb-2">
            <DollarSign className="w-4 h-4 text-emerald-500" />
            <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
              Total Earned
            </span>
          </div>
          <p className="text-2xl font-bold text-gray-900">
            {formatCents(stats.totalEarnedCents)}
          </p>
          <p className="text-xs text-gray-400 mt-1">In account credits</p>
        </div>
      </div>

      {/* How it works */}
      <div className="border-t border-gray-100 pt-6">
        <h3 className="text-sm font-semibold text-gray-700 mb-4">How it works</h3>
        <ol className="space-y-3">
          <li className="flex items-start gap-3">
            <span className="flex-shrink-0 w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center justify-center mt-0.5">
              1
            </span>
            <p className="text-sm text-gray-600">
              Share your unique referral link with friends, colleagues, or on social media.
            </p>
          </li>
          <li className="flex items-start gap-3">
            <span className="flex-shrink-0 w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center justify-center mt-0.5">
              2
            </span>
            <p className="text-sm text-gray-600">
              Your friend signs up using your link and gets{' '}
              <span className="font-medium text-gray-700">{refereeCreditDollars}</span> in credits
              automatically applied to their account.
            </p>
          </li>
          <li className="flex items-start gap-3">
            <span className="flex-shrink-0 w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center justify-center mt-0.5">
              3
            </span>
            <p className="text-sm text-gray-600">
              Once your friend subscribes to a paid plan, you both receive your credits. You earn{' '}
              <span className="font-medium text-gray-700">{referrerCreditDollars}</span> per
              successful referral — no limits.
            </p>
          </li>
        </ol>
      </div>

      {/* Share shortcuts */}
      <div className="mt-6 flex flex-wrap gap-2">
        <a
          href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(
            `I've been using Continuum to manage my AI identity. Check it out! ${referral.referralLink}`
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 hover:border-gray-300 transition-all"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.747l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
          </svg>
          Share on X
        </a>

        <a
          href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
            referral.referralLink
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 hover:border-gray-300 transition-all"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
          </svg>
          Share on LinkedIn
        </a>

        <a
          href={`mailto:?subject=${encodeURIComponent(
            'Check out Continuum'
          )}&body=${encodeURIComponent(
            `Hey! I've been using Continuum to manage my AI identity across platforms. You should check it out — use my referral link and you'll get $5 in credits: ${referral.referralLink}`
          )}`}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 hover:border-gray-300 transition-all"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
          </svg>
          Share via Email
        </a>
      </div>
    </div>
  );
}