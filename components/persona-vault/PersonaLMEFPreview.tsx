import React from 'react';
import { LMEFProfileSummary } from '@/types/persona';
import { CheckCircleIcon, XCircleIcon, ClockIcon } from '@heroicons/react/24/solid';
import { DocumentTextIcon, CpuChipIcon, ChatBubbleLeftRightIcon, ShareIcon, HeartIcon } from '@heroicons/react/24/outline';

interface PersonaLMEFPreviewProps {
  lmefSummary: LMEFProfileSummary;
}

interface DimensionRowProps {
  icon: React.ReactNode;
  label: string;
  isSet: boolean;
  count?: number;
  countLabel?: string;
  lastUpdated?: string;
}

function formatRelativeTime(isoString: string): string {
  const date = new Date(isoString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSeconds = Math.floor(diffMs / 1000);
  const diffMinutes = Math.floor(diffSeconds / 60);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffDays > 30) {
    const diffMonths = Math.floor(diffDays / 30);
    return `${diffMonths} month${diffMonths !== 1 ? 's' : ''} ago`;
  }
  if (diffDays > 0) return `${diffDays} day${diffDays !== 1 ? 's' : ''} ago`;
  if (diffHours > 0) return `${diffHours} hour${diffHours !== 1 ? 's' : ''} ago`;
  if (diffMinutes > 0) return `${diffMinutes} minute${diffMinutes !== 1 ? 's' : ''} ago`;
  return 'just now';
}

function StatusIcon({ isSet }: { isSet: boolean }) {
  if (isSet) {
    return <CheckCircleIcon className="w-4 h-4 text-emerald-500 flex-shrink-0" aria-label="Configured" />;
  }
  return <XCircleIcon className="w-4 h-4 text-gray-300 flex-shrink-0" aria-label="Not configured" />;
}

function DimensionRow({ icon, label, isSet, count, countLabel }: DimensionRowProps) {
  return (
    <div
      className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
        isSet
          ? 'bg-emerald-50 border border-emerald-100'
          : 'bg-gray-50 border border-gray-100'
      }`}
    >
      <div
        className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
          isSet ? 'bg-emerald-100 text-emerald-600' : 'bg-gray-100 text-gray-400'
        }`}
      >
        {icon}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span
            className={`text-sm font-medium ${isSet ? 'text-gray-800' : 'text-gray-400'}`}
          >
            {label}
          </span>
          {count !== undefined && count > 0 && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700">
              {count}
              {countLabel ? ` ${countLabel}` : ''}
            </span>
          )}
        </div>
        {!isSet && (
          <p className="text-xs text-gray-400 mt-0.5">Not configured</p>
        )}
      </div>

      <StatusIcon isSet={isSet} />
    </div>
  );
}

function StatBadge({ value, label }: { value: number | string; label: string }) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-3 bg-white rounded-lg border border-gray-200 shadow-sm min-w-[80px]">
      <span className="text-2xl font-bold text-gray-800 tabular-nums leading-none">
        {typeof value === 'number' ? value.toLocaleString() : value}
      </span>
      <span className="text-xs text-gray-500 mt-1 text-center leading-tight">{label}</span>
    </div>
  );
}

function CompletionBar({ percentage }: { percentage: number }) {
  const clampedPct = Math.max(0, Math.min(100, percentage));
  const color =
    clampedPct >= 80
      ? 'bg-emerald-500'
      : clampedPct >= 50
      ? 'bg-amber-400'
      : 'bg-red-400';

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs font-medium text-gray-600">Profile Completeness</span>
        <span
          className={`text-xs font-semibold ${
            clampedPct >= 80
              ? 'text-emerald-600'
              : clampedPct >= 50
              ? 'text-amber-600'
              : 'text-red-500'
          }`}
        >
          {clampedPct}%
        </span>
      </div>
      <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${color}`}
          style={{ width: `${clampedPct}%` }}
          role="progressbar"
          aria-valuenow={clampedPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Profile completeness: ${clampedPct}%`}
        />
      </div>
    </div>
  );
}

function computeCompleteness(lmef: LMEFProfileSummary): number {
  const boolDimensions = [
    lmef.reasoningStyleSet,
    lmef.communicationProfileSet,
    lmef.emotionalFingerprintSet,
  ];
  const countDimensions = [
    lmef.factualProfileCount > 0,
    lmef.knowledgeGraphNodeCount > 0,
  ];

  const allChecks = [...boolDimensions, ...countDimensions];
  const met = allChecks.filter(Boolean).length;
  return Math.round((met / allChecks.length) * 100);
}

const PersonaLMEFPreview: React.FC<PersonaLMEFPreviewProps> = ({ lmefSummary }) => {
  const completeness = computeCompleteness(lmefSummary);

  const dimensions = [
    {
      icon: <DocumentTextIcon className="w-4 h-4" />,
      label: 'Factual Profile',
      isSet: lmefSummary.factualProfileCount > 0,
      count: lmefSummary.factualProfileCount,
      countLabel: lmefSummary.factualProfileCount === 1 ? 'fact' : 'facts',
    },
    {
      icon: <CpuChipIcon className="w-4 h-4" />,
      label: 'Reasoning Style',
      isSet: lmefSummary.reasoningStyleSet,
    },
    {
      icon: <ChatBubbleLeftRightIcon className="w-4 h-4" />,
      label: 'Communication Profile',
      isSet: lmefSummary.communicationProfileSet,
    },
    {
      icon: <ShareIcon className="w-4 h-4" />,
      label: 'Knowledge Graph',
      isSet: lmefSummary.knowledgeGraphNodeCount > 0,
      count: lmefSummary.knowledgeGraphNodeCount,
      countLabel: lmefSummary.knowledgeGraphNodeCount === 1 ? 'node' : 'nodes',
    },
    {
      icon: <HeartIcon className="w-4 h-4" />,
      label: 'Emotional Fingerprint',
      isSet: lmefSummary.emotionalFingerprintSet,
    },
  ];

  const configuredCount = dimensions.filter((d) => d.isSet).length;

  return (
    <section
      className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden"
      aria-label="LMEF Profile Summary"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-gray-900 tracking-tight">
              LMEF Profile
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Layered Memory &amp; Expression Format
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-gray-400">
            <ClockIcon className="w-3.5 h-3.5 flex-shrink-0" />
            <span>Updated {formatRelativeTime(lmefSummary.lastUpdated)}</span>
          </div>
        </div>
      </div>

      <div className="p-5 space-y-5">
        {/* Top-level stats */}
        <div className="flex gap-3 flex-wrap">
          <StatBadge
            value={lmefSummary.factualProfileCount}
            label="Facts Stored"
          />
          <StatBadge
            value={lmefSummary.knowledgeGraphNodeCount}
            label="Graph Nodes"
          />
          <StatBadge
            value={`${configuredCount}/${dimensions.length}`}
            label="Dimensions Set"
          />
        </div>

        {/* Completion bar */}
        <CompletionBar percentage={completeness} />

        {/* Dimension rows */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">
            Profile Dimensions
          </p>
          {dimensions.map((dim) => (
            <DimensionRow
              key={dim.label}
              icon={dim.icon}
              label={dim.label}
              isSet={dim.isSet}
              count={dim.count}
              countLabel={dim.countLabel}
            />
          ))}
        </div>

        {/* Footer callout when profile is incomplete */}
        {completeness < 100 && (
          <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-lg bg-amber-50 border border-amber-100">
            <svg
              className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5"
              fill="currentColor"
              viewBox="0 0 20 20"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 5a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 5zm0 9a1 1 0 100-2 1 1 0 000 2z"
                clipRule="evenodd"
              />
            </svg>
            <p className="text-xs text-amber-700 leading-relaxed">
              {completeness === 0
                ? 'This persona has no LMEF data yet. Interact with the AI to build your profile.'
                : `${dimensions.length - configuredCount} dimension${
                    dimensions.length - configuredCount !== 1 ? 's' : ''
                  } not yet configured. Continue using this persona to enrich your profile.`}
            </p>
          </div>
        )}

        {completeness === 100 && (
          <div className="flex items-center gap-2.5 px-3.5 py-3 rounded-lg bg-emerald-50 border border-emerald-100">
            <CheckCircleIcon className="w-4 h-4 text-emerald-500 flex-shrink-0" />
            <p className="text-xs text-emerald-700 font-medium">
              All profile dimensions are fully configured.
            </p>
          </div>
        )}
      </div>
    </section>
  );
};

export default PersonaLMEFPreview;