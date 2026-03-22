import { useState, useEffect, useCallback } from 'react';
import { ReferralWithLink } from '../types/referral';

interface ReferralStats {
  totalReferrals: number;
  credited: number;
  totalEarnedCents: number;
}

interface UseReferralReturn {
  referral: ReferralWithLink | null;
  stats: ReferralStats | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  copyLink: () => Promise<boolean>;
  copied: boolean;
}

export function useReferral(): UseReferralReturn {
  const [referral, setReferral] = useState<ReferralWithLink | null>(null);
  const [stats, setStats] = useState<ReferralStats | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const fetchReferral = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/referrals/me', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
      });

      if (!response.ok) {
        if (response.status === 401) {
          throw new Error('Authentication required');
        }
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error ?? `Failed to fetch referral data (${response.status})`);
      }

      const data = await response.json();

      if (!data.referral) {
        throw new Error('Invalid response from server');
      }

      setReferral(data.referral as ReferralWithLink);
      setStats(data.stats as ReferralStats);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'An unexpected error occurred';
      setError(message);
      setReferral(null);
      setStats(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReferral();
  }, [fetchReferral]);

  const copyLink = useCallback(async (): Promise<boolean> => {
    if (!referral?.referralLink) {
      return false;
    }

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(referral.referralLink);
      } else {
        // Fallback for older browsers
        const textArea = document.createElement('textarea');
        textArea.value = referral.referralLink;
        textArea.style.position = 'fixed';
        textArea.style.left = '-9999px';
        textArea.style.top = '-9999px';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        const successful = document.execCommand('copy');
        document.body.removeChild(textArea);
        if (!successful) {
          throw new Error('Copy command failed');
        }
      }

      setCopied(true);
      setTimeout(() => {
        setCopied(false);
      }, 2000);

      return true;
    } catch {
      return false;
    }
  }, [referral]);

  return {
    referral,
    stats,
    loading,
    error,
    refetch: fetchReferral,
    copyLink,
    copied,
  };
}