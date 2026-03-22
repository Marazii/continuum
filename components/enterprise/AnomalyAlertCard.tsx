'use client';

import React, { useState, useCallback } from 'react';
import { AnomalyAlert, ConfidenceBreakdown } from '../../types/enterprise';
import { ConfidenceScoreMeter } from './ConfidenceScoreMeter';

interface AnomalyAlertCardProps {
  alert: AnomalyAlert;
  onDismiss: (alertId: string) => void;
  expanded?: boolean;
}

const SEVERITY_BORDER_CLASSES: Record<AnomalyAlert['severity'], string> = {
  low: 'border-l-blue-400',
  medium: 'border-l-yellow-400',
  high: 'border-l-orange-500',
  critical: 'border-l-red-600',
};

const SEVERITY_BADGE_CLASSES: Record<AnomalyAlert['severity'], string> = {
  low: 'bg-blue-100 text-blue-700',
  medium: 'bg-yellow-100 text-yellow-700',
  high: 'bg-orange-100 text-orange-700',
  critical: 'bg-red-100 text-red-700',
};

function formatRelativeTime(isoString: string): string {
  const now = Date.now();
  const then = new Date(isoString).getTime();
  const diffMs = now - then;

  if (diffMs < 0) return 'just now';

  const diffSeconds = Math.floor(diffMs / 1000);
  if (diffSeconds < 60) return `${diffSeconds} second${diffSeconds !== 1 ? 's' : ''} ago`;

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes} minute${diffMinutes !== 1 ? 's' : ''} ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} hour${diffHours !== 1 ? 's' : ''} ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays} day${diffDays !== 1 ? 's' : ''} ago`;

  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) return `${diffMonths} month${diffMonths !== 1 ? 's' : ''} ago`;

  const diffYears = Math.floor(diffMonths / 12);
  return `${diffYears} year${diffYears !== 1 ? 's' : ''} ago`;
}

function formatAnomalyType(anomalyType: string): string {
  return anomalyType
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

interface BreakdownTableProps {
  breakdown: ConfidenceBreakdown[];
}

function BreakdownTable({ breakdown }: BreakdownTableProps) {
  if (breakdown.length === 0) {
    return (
      <p className="text-sm text-gray-400 italic">No breakdown data available.</p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200">
            <th className="text-left py-2 pr-4 font-semibold text-gray-600 w-1/4">
              Factor
            </th>
            <th className="text-left py-2 pr-4 font-semibold text-gray-600 w-1/5">
              Contribution
            </th>
            <th className="text-left py-2 font-semibold text-gray-600">
              Description
            </th>
          </tr>
        </thead>
        <tbody>
          {breakdown.map((item, index) => (
            <tr
              key={index}
              className="border-b border-gray-100 last:border-0 hover:bg-gray-50 transition-colors"
            >
              <td className="py-2 pr-4 font-medium text-gray-700 align-top">
                {item.factor}
              </td>
              <td className="py-2 pr-4 align-top">
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden min-w-[60px]">
                    <div
                      className="h-full rounded-full bg-indigo-500 transition-all duration-300"
                      style={{ width: `${Math.min(100, item.contribution * 100).toFixed(1)}%` }}
                    />
                  </div>
                  <span className="text-gray-600 whitespace-nowrap">
                    {(item.contribution * 100).toFixed(1)}%
                  </span>
                </div>
              </td>
              <td className="py-2 text-gray-600 align-top">
                {item.description}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AnomalyAlertCard({
  alert,
  onDismiss,
  expanded: initialExpanded = false,
}: AnomalyAlertCardProps) {
  const [isExpanded, setIsExpanded] = useState(initialExpanded);
  const [isDismissing, setIsDismissing] = useState(false);

  const isDismissed = alert.status === 'dismissed';

  const handleDismiss = useCallback(async () => {
    if (isDismissing || isDismissed) return;
    setIsDismissing(true);
    try {
      await onDismiss(alert.id);
    } finally {
      setIsDismissing(false);
    }
  }, [alert.id, isDismissing, isDismissed, onDismiss]);

  const toggleExpanded = useCallback(() => {
    setIsExpanded((prev) => !prev);
  }, []);

  const severityBorderClass = SEVERITY_BORDER_CLASSES[alert.severity] ?? 'border-l-gray-400';
  const severityBadgeClass = SEVERITY_BADGE_CLASSES[alert.severity] ?? 'bg-gray-100 text-gray-700';

  return (
    <div
      className={[
        'bg-white rounded-lg shadow-sm border border-gray-200 border-l-4 overflow-hidden transition-opacity duration-300',
        severityBorderClass,
        isDismissed ? 'opacity-60' : 'opacity-100',
      ]
        .filter(Boolean)
        .join(' ')}
      role="article"
      aria-label={`Anomaly alert for ${alert.employeeName}: ${alert.anomalyType}`}
    >
      {/* Card Body */}
      <div className="p-4">
        {/* Header Row */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {/* Employee Name */}
            <span className="font-semibold text-gray-900 truncate">
              {alert.employeeName}
            </span>

            {/* Anomaly Type Badge */}
            <span
              className={[
                'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium',
                severityBadgeClass,
              ].join(' ')}
            >
              {formatAnomalyType(alert.anomalyType)}
            </span>

            {/* Severity Label */}
            <span className="text-xs text-gray-400 capitalize">
              {alert.severity} severity
            </span>
          </div>

          {/* Timestamp */}
          <time
            dateTime={alert.detectedAt}
            className="text-xs text-gray-400 whitespace-nowrap flex-shrink-0"
            title={new Date(alert.detectedAt).toLocaleString()}
          >
            {formatRelativeTime(alert.detectedAt)}
          </time>
        </div>

        {/* Description */}
        <p className="text-sm text-gray-700 mb-4 leading-relaxed">
          {alert.description}
        </p>

        {/* Confidence Score Meter */}
        <div className="mb-4">
          <ConfidenceScoreMeter
            score={alert.confidenceScore}
            label={`${Math.round(alert.confidenceScore * 100)}% confidence`}
          />
        </div>

        {/* Footer Row: Expand Toggle + Dismiss/Dismissed */}
        <div className="flex items-center justify-between gap-3">
          {/* Expand Toggle */}
          <button
            type="button"
            onClick={toggleExpanded}
            className="flex items-center gap-1.5 text-sm text-indigo-600 hover:text-indigo-800 font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-offset-1 rounded"
            aria-expanded={isExpanded}
            aria-controls={`breakdown-${alert.id}`}
          >
            <svg
              className={[
                'w-4 h-4 transition-transform duration-200',
                isExpanded ? 'rotate-180' : 'rotate-0',
              ].join(' ')}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 9l-7 7-7-7"
              />
            </svg>
            {isExpanded ? 'Hide breakdown' : 'Show breakdown'}
          </button>

          {/* Dismiss / Dismissed */}
          {isDismissed ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium bg-gray-100 text-gray-500">
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 13l4 4L19 7"
                />
              </svg>
              Dismissed
            </span>
          ) : (
            <button
              type="button"
              onClick={handleDismiss}
              disabled={isDismissing}
              className={[
                'inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-gray-400',
                isDismissing
                  ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200 hover:text-gray-900',
              ].join(' ')}
              aria-label={`Dismiss alert for ${alert.employeeName}`}
            >
              {isDismissing ? (
                <>
                  <svg
                    className="w-4 h-4 animate-spin"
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
                  Dismissing…
                </>
              ) : (
                <>
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                  Dismiss
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Expandable Breakdown Section */}
      <div
        id={`breakdown-${alert.id}`}
        role="region"
        aria-label="Confidence score breakdown"
        className={[
          'overflow-hidden transition-all duration-300 ease-in-out',
          isExpanded ? 'max-h-screen' : 'max-h-0',
        ].join(' ')}
      >
        <div className="border-t border-gray-100 bg-gray-50 px-4 py-4">
          <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
            Confidence Score Breakdown
          </h4>
          <BreakdownTable breakdown={alert.breakdown} />
        </div>
      </div>
    </div>
  );
}

export default AnomalyAlertCard;