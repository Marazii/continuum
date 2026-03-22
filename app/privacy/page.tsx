'use client';

import React, { useState } from 'react';
import Link from 'next/link';

// ─── Types ───────────────────────────────────────────────────────────────────

interface CategoryScore {
  label: string;
  score: number; // 0–100
  color: string;
  description: string;
}

interface Recommendation {
  id: string;
  priority: 'high' | 'medium' | 'low';
  title: string;
  description: string;
  action: string;
  actionHref: string;
}

// ─── Mock Data ────────────────────────────────────────────────────────────────

const OVERALL_SCORE = 74;

const CATEGORIES: CategoryScore[] = [
  {
    label: 'Data Minimization',
    score: 82,
    color: '#22c55e',
    description: 'Amount of personal data shared with AI models.',
  },
  {
    label: 'Context Isolation',
    score: 68,
    color: '#f59e0b',
    description: 'Separation between different context profiles.',
  },
  {
    label: 'Retention Policy',
    score: 55,
    color: '#ef4444',
    description: 'How long your data is retained by services.',
  },
  {
    label: 'Encryption',
    score: 91,
    color: '#22c55e',
    description: 'Strength of encryption applied to stored contexts.',
  },
  {
    label: 'Third-Party Sharing',
    score: 70,
    color: '#f59e0b',
    description: 'Data shared with external partners or APIs.',
  },
  {
    label: 'Consent Coverage',
    score: 78,
    color: '#22c55e',
    description: 'Percentage of data use covered by explicit consent.',
  },
];

const RECOMMENDATIONS: Recommendation[] = [
  {
    id: 'rec-1',
    priority: 'high',
    title: 'Enable stricter retention limits',
    description:
      'Your current retention policy allows data to persist for 90 days. Reducing to 30 days would raise your Retention Policy score by ~18 points.',
    action: 'Update Policy',
    actionHref: '/settings/retention',
  },
  {
    id: 'rec-2',
    priority: 'high',
    title: 'Isolate work and personal contexts',
    description:
      'Your "Work" and "Personal" personas share overlapping context elements. Enable context isolation to prevent cross-contamination.',
    action: 'Manage Personas',
    actionHref: '/personas',
  },
  {
    id: 'rec-3',
    priority: 'medium',
    title: 'Review third-party API access',
    description:
      '3 connected integrations have broad read access. Narrowing their scopes would improve your Third-Party Sharing score.',
    action: 'Review Integrations',
    actionHref: '/settings/integrations',
  },
  {
    id: 'rec-4',
    priority: 'low',
    title: 'Complete consent audit',
    description:
      '12 data elements lack explicit consent records. Running the consent audit wizard will cover these gaps.',
    action: 'Start Audit',
    actionHref: '/settings/consent',
  },
];

// ─── MobileTopBar (inline, self-contained) ───────────────────────────────────

interface MobileTopBarProps {
  title: string;
  showBack?: boolean;
  backHref?: string;
  actions?: React.ReactNode;
}

function MobileTopBar({ title, showBack, backHref, actions }: MobileTopBarProps) {
  return (
    <header
      className="
        md:hidden
        fixed top-0 left-0 right-0 z-40
        h-14 bg-gray-900 border-b border-gray-700
        flex items-center px-2
        safe-top
      "
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      {/* Left: back button */}
      <div className="w-11 flex items-center justify-start">
        {showBack && backHref && (
          <Link
            href={backHref}
            aria-label="Go back"
            className="flex items-center justify-center w-11 h-11 rounded-lg text-gray-300 hover:text-white hover:bg-gray-700 transition-colors"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-5 h-5"
            >
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </Link>
        )}
      </div>

      {/* Center: title */}
      <div className="flex-1 flex items-center justify-center">
        <h1 className="text-white font-semibold text-base truncate max-w-[200px]">{title}</h1>
      </div>

      {/* Right: actions */}
      <div className="w-11 flex items-center justify-end">
        {actions ?? null}
      </div>
    </header>
  );
}

// ─── Privacy Gauge SVG ───────────────────────────────────────────────────────

interface GaugeProps {
  score: number; // 0–100
}

function PrivacyGauge({ score }: GaugeProps) {
  const radius = 80;
  const strokeWidth = 14;
  const normalizedRadius = radius - strokeWidth / 2;
  const circumference = normalizedRadius * 2 * Math.PI;

  // We only show a 240° arc (from 150° to 390° clockwise)
  const arcFraction = 240 / 360;
  const arcLength = circumference * arcFraction;
  const dashOffset = arcLength - (score / 100) * arcLength;

  // Rotate so the arc starts at ~150° (bottom-left) and ends at ~390° (bottom-right)
  const rotation = 150;

  const scoreColor =
    score >= 80 ? '#22c55e' : score >= 60 ? '#f59e0b' : '#ef4444';

  const scoreLabel =
    score >= 80 ? 'Excellent' : score >= 60 ? 'Good' : score >= 40 ? 'Fair' : 'Poor';

  return (
    <div className="flex flex-col items-center">
      <div className="w-full max-w-xs mx-auto">
        <svg
          viewBox="0 0 180 180"
          className="w-full h-auto"
          aria-label={`Privacy score: ${score} out of 100, rated ${scoreLabel}`}
          role="img"
        >
          {/* Track arc */}
          <circle
            cx="90"
            cy="90"
            r={normalizedRadius}
            fill="none"
            stroke="#1f2937"
            strokeWidth={strokeWidth}
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeLinecap="round"
            transform={`rotate(${rotation} 90 90)`}
          />
          {/* Score arc */}
          <circle
            cx="90"
            cy="90"
            r={normalizedRadius}
            fill="none"
            stroke={scoreColor}
            strokeWidth={strokeWidth}
            strokeDasharray={`${arcLength - dashOffset} ${circumference}`}
            strokeDashoffset={0}
            strokeLinecap="round"
            transform={`rotate(${rotation} 90 90)`}
            style={{ transition: 'stroke-dasharray 0.8s ease-out' }}
          />
          {/* Score number */}
          <text
            x="90"
            y="88"
            textAnchor="middle"
            dominantBaseline="middle"
            className="font-bold"
            fill={scoreColor}
            fontSize="32"
            fontWeight="700"
          >
            {score}
          </text>
          {/* /100 label */}
          <text
            x="90"
            y="108"
            textAnchor="middle"
            dominantBaseline="middle"
            fill="#9ca3af"
            fontSize="12"
          >
            out of 100
          </text>
          {/* Rating label */}
          <text
            x="90"
            y="125"
            textAnchor="middle"
            dominantBaseline="middle"
            fill={scoreColor}
            fontSize="13"
            fontWeight="600"
          >
            {scoreLabel}
          </text>
        </svg>
      </div>
    </div>
  );
}

// ─── Category Bar ─────────────────────────────────────────────────────────────

function CategoryBar({ category }: { category: CategoryScore }) {
  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-1">
        <span className="text-sm font-medium text-gray-200">{category.label}</span>
        <span
          className="text-sm font-bold tabular-nums"
          style={{ color: category.color }}
        >
          {category.score}
        </span>
      </div>
      <div className="w-full h-2.5 bg-gray-700 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-700 ease-out"
          style={{
            width: `${category.score}%`,
            backgroundColor: category.color,
          }}
          role="progressbar"
          aria-valuenow={category.score}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${category.label}: ${category.score} out of 100`}
        />
      </div>
      <p className="text-xs text-gray-400 mt-1">{category.description}</p>
    </div>
  );
}

// ─── Priority Badge ───────────────────────────────────────────────────────────

function PriorityBadge({ priority }: { priority: Recommendation['priority'] }) {
  const styles = {
    high: 'bg-red-900/60 text-red-300 border border-red-700/50',
    medium: 'bg-amber-900/60 text-amber-300 border border-amber-700/50',
    low: 'bg-blue-900/60 text-blue-300 border border-blue-700/50',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wide ${styles[priority]}`}
    >
      {priority}
    </span>
  );
}

// ─── Recommendation Card ──────────────────────────────────────────────────────

function RecommendationCard({ rec }: { rec: Recommendation }) {
  return (
    <div className="w-full bg-gray-800 border border-gray-700 rounded-xl p-4">
      <div className="flex items-start gap-3 mb-2">
        <PriorityBadge priority={rec.priority} />
      </div>
      <h3 className="text-white font-semibold text-sm mb-1">{rec.title}</h3>
      <p className="text-gray-400 text-sm leading-relaxed mb-3">{rec.description}</p>
      <Link
        href={rec.actionHref}
        className="
          inline-flex items-center justify-center
          min-h-[44px] px-4
          bg-indigo-600 hover:bg-indigo-500
          text-white text-sm font-medium
          rounded-lg transition-colors
          w-full sm:w-auto
        "
      >
        {rec.action}
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="w-4 h-4 ml-1.5"
        >
          <path d="M9 18l6-6-6-6" />
        </svg>
      </Link>
    </div>
  );
}

// ─── Export Modal ─────────────────────────────────────────────────────────────

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function ExportModal({ isOpen, onClose }: ExportModalProps) {
  const [format, setFormat] = useState<'pdf' | 'json' | 'csv'>('pdf');
  const [isExporting, setIsExporting] = useState(false);
  const [exportDone, setExportDone] = useState(false);

  const handleExport = async () => {
    setIsExporting(true);
    // Simulate async export
    await new Promise((resolve) => setTimeout(resolve, 1800));
    setIsExporting(false);
    setExportDone(true);
    setTimeout(() => {
      setExportDone(false);
      onClose();
    }, 1200);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Sheet / Modal */}
      <div className="relative z-10 w-full sm:max-w-md bg-gray-800 border border-gray-700 rounded-t-2xl sm:rounded-2xl p-6 pb-8 sm:pb-6">
        <div className="flex items-center justify-between mb-5">
          <h2 id="export-modal-title" className="text-white font-semibold text-lg">
            Export Privacy Report
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex items-center justify-center w-11 h-11 rounded-lg text-gray-400 hover:text-white hover:bg-gray-700 transition-colors"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-5 h-5"
            >
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <p className="text-gray-400 text-sm mb-5">
          Choose a format to download your full privacy report including scores, breakdown, and
          recommendations.
        </p>

        {/* Format selector */}
        <div className="flex flex-col gap-2 mb-6">
          {(['pdf', 'json', 'csv'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFormat(f)}
              className={`
                flex items-center gap-3 w-full min-h-[52px] px-4
                rounded-xl border text-left transition-colors
                ${
                  format === f
                    ? 'border-indigo-500 bg-indigo-900/30 text-white'
                    : 'border-gray-600 bg-gray-700/40 text-gray-300 hover:border-gray-500'
                }
              `}
            >
              <span
                className={`
                  w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0
                  ${format === f ? 'border-indigo-400' : 'border-gray-500'}
                `}
              >
                {format === f && (
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-400 block" />
                )}
              </span>
              <span className="font-medium uppercase text-sm tracking-wide">{f}</span>
              <span className="text-xs text-gray-400 ml-auto">
                {f === 'pdf' ? 'Human-readable report' : f === 'json' ? 'Machine-readable data' : 'Spreadsheet format'}
              </span>
            </button>
          ))}
        </div>

        <button
          onClick={handleExport}
          disabled={isExporting || exportDone}
          className="
            w-full min-h-[48px] rounded-xl
            bg-indigo-600 hover:bg-indigo-500 disabled:opacity-70
            text-white font-semibold text-base
            transition-colors flex items-center justify-center gap-2
          "
        >
          {exportDone ? (
            <>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-5 h-5 text-green-400"
              >
                <path d="M20 6L9 17l-5-5" />
              </svg>
              <span className="text-green-400">Downloaded!</span>
            </>
          ) : isExporting ? (
            <>
              <svg
                className="w-5 h-5 animate-spin"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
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
              Exporting…
            </>
          ) : (
            <>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-5 h-5"
              >
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Download Report
            </>
          )}
        </button>
      </div>
    </div>
  );
}

// ─── Last Updated ─────────────────────────────────────────────────────────────

function LastUpdated() {
  return (
    <div className="flex items-center gap-1.5 text-xs text-gray-500">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="w-3.5 h-3.5"
      >
        <circle cx="12" cy="12" r="10" />
        <polyline points="12 6 12 12 16 14" />
      </svg>
      Updated just now
    </div>
  );
}

// ─── Main Page Component ──────────────────────────────────────────────────────

export default function PrivacyPage() {
  const [exportOpen, setExportOpen] = useState(false);

  return (
    <>
      {/* Mobile Top Bar */}
      <MobileTopBar
        title="Privacy Score"
        showBack
        backHref="/dashboard"
        actions={
          <button
            aria-label="Share privacy report"
            className="flex items-center justify-center w-11 h-11 rounded-lg text-gray-300 hover:text-white hover:bg-gray-700 transition-colors"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-5 h-5"
            >
              <circle cx="18" cy="5" r="3" />
              <circle cx="6" cy="12" r="3" />
              <circle cx="18" cy="19" r="3" />
              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
              <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
            </svg>
          </button>
        }
      />

      {/* Page body — offset for mobile bars */}
      <main
        className="
          min-h-screen bg-gray-950 text-white
          pt-14 md:pt-0
          pb-20 md:pb-0
          overflow-x-hidden
        "
      >
        <div className="max-w-4xl mx-auto px-4 py-6 md:py-10">

          {/* ── Page Header (desktop) ── */}
          <div className="hidden md:flex items-center justify-between mb-8">
            <div>
              <h1 className="text-2xl font-bold text-white">Privacy Score</h1>
              <LastUpdated />
            </div>
            <button
              onClick={() => setExportOpen(true)}
              className="
                flex items-center gap-2
                min-h-[44px] px-5
                bg-indigo-600 hover:bg-indigo-500
                text-white font-semibold text-sm
                rounded-xl transition-colors
              "
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-4 h-4"
              >
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Export Report
            </button>
          </div>

          {/* ── Mobile page heading ── */}
          <div className="md:hidden mb-1">
            <LastUpdated />
          </div>

          {/* ── Score + Breakdown Grid ── */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">

            {/* Gauge card */}
            <div className="bg-gray-800 border border-gray-700 rounded-2xl p-6 flex flex-col items-center">
              <h2 className="text-gray-300 text-sm font-semibold uppercase tracking-widest mb-4">
                Overall Privacy Score
              </h2>
              <PrivacyGauge score={OVERALL_SCORE} />
              <p className="text-center text-gray-400 text-sm mt-4 max-w-xs">
                Your privacy health is <strong className="text-amber-400">Good</strong>. Complete the
                recommendations below to reach <strong className="text-green-400">Excellent</strong>.
              </p>
            </div>

            {/* Category breakdown card */}
            <div className="bg-gray-800 border border-gray-700 rounded-2xl p-6">
              <h2 className="text-gray-300 text-sm font-semibold uppercase tracking-widest mb-5">
                Score Breakdown
              </h2>
              <div className="flex flex-col gap-5">
                {CATEGORIES.map((cat) => (
                  <CategoryBar key={cat.label} category={cat} />
                ))}
              </div>
            </div>
          </div>

          {/* ── Recommendations ── */}
          <section aria-labelledby="recommendations-heading" className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <h2
                id="recommendations-heading"
                className="text-lg font-semibold text-white"
              >
                Recommendations
              </h2>
              <span className="text-xs text-gray-400 bg-gray-800 border border-gray-700 rounded-full px-3 py-1">
                {RECOMMENDATIONS.length} items
              </span>
            </div>
            <div className="flex flex-col gap-4">
              {RECOMMENDATIONS.map((rec) => (
                <RecommendationCard key={rec.id} rec={rec} />
              ))}
            </div>
          </section>

          {/* ── Full-width Export Button (mobile) ── */}
          <div className="md:hidden">
            <button
              onClick={() => setExportOpen(true)}
              className="
                w-full min-h-[52px]
                flex items-center justify-center gap-2
                bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700
                text-white font-semibold text-base
                rounded-2xl transition-colors
                shadow-lg shadow-indigo-900/30
              "
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-5 h-5"
              >
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Export Privacy Report
            </button>
          </div>

          {/* ── Data Sources Footer ── */}
          <div className="mt-8 pt-6 border-t border-gray-800">
            <p className="text-xs text-gray-500 text-center">
              Score computed from your 6 connected data sources across 3 active personas.{' '}
              <Link href="/settings" className="text-indigo-400 hover:text-indigo-300 underline-offset-2 hover:underline">
                Manage data sources
              </Link>
            </p>
          </div>
        </div>
      </main>

      {/* Export Modal */}
      <ExportModal isOpen={exportOpen} onClose={() => setExportOpen(false)} />
    </>
  );
}