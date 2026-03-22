'use client';

import React, { useState, useCallback } from 'react';
import { LockClosedIcon, ShieldExclamationIcon, ClockIcon, ArrowPathIcon } from '@heroicons/react/24/solid';
import { IsolationStatus, IsolationProof } from '@/types/persona';
import { personaApi } from '@/lib/api/personas';

interface IsolationIndicatorProps {
  personaId?: string;
  status: IsolationStatus;
  namespaceHash?: string;
  algorithm?: string;
  verifiedAt?: string;
  variant: 'compact' | 'full';
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function truncateHash(hash: string): string {
  if (hash.length <= 20) return hash;
  return `${hash.slice(0, 8)}...${hash.slice(-8)}`;
}

function formatVerifiedAt(iso?: string): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function getStatusConfig(status: IsolationStatus): {
  dotColor: string;
  badgeBg: string;
  badgeText: string;
  label: string;
  Icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  iconColor: string;
} {
  switch (status) {
    case 'verified':
      return {
        dotColor: 'bg-emerald-400',
        badgeBg: 'bg-emerald-50 border border-emerald-200',
        badgeText: 'text-emerald-700',
        label: 'Verified',
        Icon: LockClosedIcon,
        iconColor: 'text-emerald-500',
      };
    case 'pending':
      return {
        dotColor: 'bg-amber-400',
        badgeBg: 'bg-amber-50 border border-amber-200',
        badgeText: 'text-amber-700',
        label: 'Pending',
        Icon: ClockIcon,
        iconColor: 'text-amber-500',
      };
    case 'failed':
      return {
        dotColor: 'bg-red-400',
        badgeBg: 'bg-red-50 border border-red-200',
        badgeText: 'text-red-700',
        label: 'Failed',
        Icon: ShieldExclamationIcon,
        iconColor: 'text-red-500',
      };
    default:
      return {
        dotColor: 'bg-gray-400',
        badgeBg: 'bg-gray-50 border border-gray-200',
        badgeText: 'text-gray-700',
        label: 'Unknown',
        Icon: LockClosedIcon,
        iconColor: 'text-gray-400',
      };
  }
}

// ─── Tooltip ─────────────────────────────────────────────────────────────────

interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactNode;
}

function Tooltip({ content, children }: TooltipProps) {
  const [visible, setVisible] = useState(false);

  return (
    <span
      className="relative inline-flex items-center"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      {visible && (
        <span
          role="tooltip"
          className="
            absolute bottom-full left-1/2 -translate-x-1/2 mb-2
            z-50 w-64 rounded-lg bg-gray-900 text-white text-xs p-3
            shadow-xl pointer-events-none
            before:content-[''] before:absolute before:top-full before:left-1/2
            before:-translate-x-1/2 before:border-4 before:border-transparent
            before:border-t-gray-900
          "
        >
          {content}
        </span>
      )}
    </span>
  );
}

// ─── Compact Variant ──────────────────────────────────────────────────────────

interface CompactProps {
  status: IsolationStatus;
  namespaceHash?: string;
  algorithm?: string;
  verifiedAt?: string;
}

function CompactIsolationIndicator({ status, namespaceHash, algorithm, verifiedAt }: CompactProps) {
  const config = getStatusConfig(status);
  const { Icon, iconColor, dotColor } = config;

  const tooltipContent = (
    <div className="space-y-1.5">
      <div className="font-semibold text-white/90 mb-2">Cryptographic Isolation</div>
      {namespaceHash ? (
        <div>
          <span className="text-white/50 block text-[10px] uppercase tracking-wide">Namespace Hash</span>
          <span className="font-mono text-[11px] break-all">{truncateHash(namespaceHash)}</span>
        </div>
      ) : null}
      {algorithm ? (
        <div>
          <span className="text-white/50 block text-[10px] uppercase tracking-wide">Algorithm</span>
          <span className="font-mono text-[11px]">{algorithm}</span>
        </div>
      ) : null}
      {verifiedAt ? (
        <div>
          <span className="text-white/50 block text-[10px] uppercase tracking-wide">Verified At</span>
          <span className="text-[11px]">{formatVerifiedAt(verifiedAt)}</span>
        </div>
      ) : null}
      <div className="mt-2 pt-2 border-t border-white/10">
        <span className={`text-[11px] font-medium ${config.badgeText.replace('text-', 'text-').replace('700', '400')}`}>
          Status: {config.label}
        </span>
      </div>
    </div>
  );

  return (
    <Tooltip content={tooltipContent}>
      <span
        className="inline-flex items-center gap-1.5 cursor-default focus:outline-none"
        tabIndex={0}
        aria-label={`Isolation status: ${config.label}`}
      >
        <Icon className={`h-3.5 w-3.5 ${iconColor} flex-shrink-0`} aria-hidden="true" />
        <span className="relative flex h-2 w-2 flex-shrink-0">
          {status === 'pending' && (
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full ${dotColor} opacity-75`}
            />
          )}
          <span className={`relative inline-flex rounded-full h-2 w-2 ${dotColor}`} />
        </span>
      </span>
    </Tooltip>
  );
}

// ─── Full Variant ─────────────────────────────────────────────────────────────

interface FullProps {
  personaId?: string;
  status: IsolationStatus;
  namespaceHash?: string;
  algorithm?: string;
  verifiedAt?: string;
}

function FullIsolationIndicator({ personaId, status, namespaceHash, algorithm, verifiedAt }: FullProps) {
  const config = getStatusConfig(status);
  const { Icon, iconColor, dotColor, badgeBg, badgeText, label } = config;

  const [currentStatus, setCurrentStatus] = useState<IsolationStatus>(status);
  const [currentHash, setCurrentHash] = useState(namespaceHash);
  const [currentAlgorithm, setCurrentAlgorithm] = useState(algorithm);
  const [currentVerifiedAt, setCurrentVerifiedAt] = useState(verifiedAt);
  const [isVerifying, setIsVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Re-derive config whenever currentStatus changes
  const activeConfig = getStatusConfig(currentStatus);

  const handleReverify = useCallback(async () => {
    if (!personaId) return;
    setIsVerifying(true);
    setError(null);
    try {
      const proof: IsolationProof = await personaApi.getIsolationProof(personaId);
      setCurrentStatus(proof.status);
      setCurrentHash(proof.namespaceHash);
      setCurrentAlgorithm(proof.algorithm);
      setCurrentVerifiedAt(proof.verifiedAt);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Verification failed';
      setError(message);
    } finally {
      setIsVerifying(false);
    }
  }, [personaId]);

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className={`flex h-8 w-8 items-center justify-center rounded-lg bg-gray-50`}>
            <activeConfig.Icon
              className={`h-4 w-4 ${activeConfig.iconColor}`}
              aria-hidden="true"
            />
          </div>
          <h3 className="text-sm font-semibold text-gray-900">Cryptographic Isolation</h3>
        </div>

        {/* Status Badge */}
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${activeConfig.badgeBg} ${activeConfig.badgeText}`}
        >
          <span className="relative flex h-1.5 w-1.5 flex-shrink-0">
            {currentStatus === 'pending' && (
              <span
                className={`animate-ping absolute inline-flex h-full w-full rounded-full ${activeConfig.dotColor} opacity-75`}
              />
            )}
            <span className={`relative inline-flex rounded-full h-1.5 w-1.5 ${activeConfig.dotColor}`} />
          </span>
          {activeConfig.label}
        </span>
      </div>

      {/* Details Grid */}
      <dl className="space-y-3">
        {/* Namespace Hash */}
        <div>
          <dt className="text-[11px] font-medium uppercase tracking-wide text-gray-400 mb-0.5">
            Namespace Hash
          </dt>
          {currentHash ? (
            <dd className="font-mono text-xs text-gray-800 break-all leading-relaxed bg-gray-50 rounded-md px-3 py-2 border border-gray-100">
              {currentHash}
            </dd>
          ) : (
            <dd className="text-xs text-gray-400 italic">Not available</dd>
          )}
        </div>

        {/* Algorithm */}
        <div className="flex items-center justify-between">
          <dt className="text-[11px] font-medium uppercase tracking-wide text-gray-400">Algorithm</dt>
          <dd className="font-mono text-xs text-gray-700 bg-gray-50 rounded px-2 py-0.5 border border-gray-100">
            {currentAlgorithm ?? '—'}
          </dd>
        </div>

        {/* Verified At */}
        <div className="flex items-center justify-between">
          <dt className="text-[11px] font-medium uppercase tracking-wide text-gray-400">Verified At</dt>
          <dd className="text-xs text-gray-700">{formatVerifiedAt(currentVerifiedAt)}</dd>
        </div>
      </dl>

      {/* Error message */}
      {error && (
        <div className="mt-3 rounded-md bg-red-50 border border-red-200 px-3 py-2">
          <p className="text-xs text-red-600">{error}</p>
        </div>
      )}

      {/* Re-verify button */}
      {personaId && (
        <div className="mt-4 pt-4 border-t border-gray-100">
          <button
            type="button"
            onClick={handleReverify}
            disabled={isVerifying}
            className="
              inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5
              text-xs font-medium text-gray-600 bg-gray-50 border border-gray-200
              hover:bg-gray-100 hover:text-gray-900 hover:border-gray-300
              disabled:opacity-50 disabled:cursor-not-allowed
              transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-gray-300
            "
            aria-label="Re-verify cryptographic isolation"
          >
            <ArrowPathIcon
              className={`h-3.5 w-3.5 ${isVerifying ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {isVerifying ? 'Verifying…' : 'Re-verify'}
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Main Export ──────────────────────────────────────────────────────────────

export default function IsolationIndicator({
  personaId,
  status,
  namespaceHash,
  algorithm,
  verifiedAt,
  variant,
}: IsolationIndicatorProps) {
  if (variant === 'compact') {
    return (
      <CompactIsolationIndicator
        status={status}
        namespaceHash={namespaceHash}
        algorithm={algorithm}
        verifiedAt={verifiedAt}
      />
    );
  }

  return (
    <FullIsolationIndicator
      personaId={personaId}
      status={status}
      namespaceHash={namespaceHash}
      algorithm={algorithm}
      verifiedAt={verifiedAt}
    />
  );
}