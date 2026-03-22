'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ContextElement {
  id: string;
  dimension: LMEFDimension;
  label: string;
  value: string;
  source: string;
  sensitivity: 'low' | 'medium' | 'high' | 'critical';
  redacted: boolean;
  timestamp: string;
}

type LMEFDimension = 'linguistic' | 'memory' | 'environmental' | 'functional';

interface DashboardStats {
  totalElements: number;
  redactedCount: number;
  highSensitivityCount: number;
  lastScanTime: string;
}

// ---------------------------------------------------------------------------
// Mock data
// ---------------------------------------------------------------------------

const MOCK_ELEMENTS: ContextElement[] = [
  {
    id: '1',
    dimension: 'linguistic',
    label: 'Writing Style',
    value: 'Formal, technical, prefers bullet points',
    source: 'ChatGPT conversation history',
    sensitivity: 'low',
    redacted: false,
    timestamp: '2024-01-15T10:30:00Z',
  },
  {
    id: '2',
    dimension: 'linguistic',
    label: 'Language Preference',
    value: 'English (US)',
    source: 'Account settings',
    sensitivity: 'low',
    redacted: false,
    timestamp: '2024-01-14T08:00:00Z',
  },
  {
    id: '3',
    dimension: 'memory',
    label: 'Project Context',
    value: 'Working on Continuum AI migration tool',
    source: 'Claude conversation',
    sensitivity: 'medium',
    redacted: false,
    timestamp: '2024-01-15T09:15:00Z',
  },
  {
    id: '4',
    dimension: 'memory',
    label: 'Previous Decisions',
    value: 'Chose Next.js over Remix for App Router benefits',
    source: 'ChatGPT conversation history',
    sensitivity: 'medium',
    redacted: false,
    timestamp: '2024-01-13T14:20:00Z',
  },
  {
    id: '5',
    dimension: 'environmental',
    label: 'Location',
    value: 'San Francisco, CA, USA',
    source: 'Browser geolocation',
    sensitivity: 'high',
    redacted: false,
    timestamp: '2024-01-15T10:00:00Z',
  },
  {
    id: '6',
    dimension: 'environmental',
    label: 'Device Type',
    value: 'MacBook Pro M3, macOS 14.2',
    source: 'User-Agent header',
    sensitivity: 'medium',
    redacted: false,
    timestamp: '2024-01-15T10:00:00Z',
  },
  {
    id: '7',
    dimension: 'environmental',
    label: 'IP Address',
    value: '192.168.1.100',
    source: 'Network metadata',
    sensitivity: 'critical',
    redacted: true,
    timestamp: '2024-01-15T10:00:00Z',
  },
  {
    id: '8',
    dimension: 'functional',
    label: 'Task Preferences',
    value: 'Prefers step-by-step explanations with code examples',
    source: 'Gemini usage patterns',
    sensitivity: 'low',
    redacted: false,
    timestamp: '2024-01-12T16:45:00Z',
  },
  {
    id: '9',
    dimension: 'functional',
    label: 'Tool Integrations',
    value: 'VS Code, GitHub, Vercel, Linear',
    source: 'Connected accounts',
    sensitivity: 'medium',
    redacted: false,
    timestamp: '2024-01-10T11:00:00Z',
  },
  {
    id: '10',
    dimension: 'functional',
    label: 'API Keys',
    value: 'sk-••••••••••••••••',
    source: 'Stored credentials',
    sensitivity: 'critical',
    redacted: true,
    timestamp: '2024-01-08T09:30:00Z',
  },
];

const MOCK_STATS: DashboardStats = {
  totalElements: MOCK_ELEMENTS.length,
  redactedCount: MOCK_ELEMENTS.filter((e) => e.redacted).length,
  highSensitivityCount: MOCK_ELEMENTS.filter(
    (e) => e.sensitivity === 'high' || e.sensitivity === 'critical'
  ).length,
  lastScanTime: '2024-01-15T10:30:00Z',
};

// ---------------------------------------------------------------------------
// Helper utilities
// ---------------------------------------------------------------------------

const DIMENSION_LABELS: Record<LMEFDimension, string> = {
  linguistic: 'Linguistic',
  memory: 'Memory',
  environmental: 'Environmental',
  functional: 'Functional',
};

const SENSITIVITY_STYLES: Record<string, string> = {
  low: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300',
  medium: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300',
  high: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300',
  critical: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
};

const SENSITIVITY_DOT: Record<string, string> = {
  low: 'bg-green-500',
  medium: 'bg-yellow-500',
  high: 'bg-orange-500',
  critical: 'bg-red-500',
};

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

// MobileTopBar (inlined to keep single file)
function MobileTopBar({
  title,
  showBack,
  backHref,
  actions,
}: {
  title: string;
  showBack?: boolean;
  backHref?: string;
  actions?: React.ReactNode;
}) {
  const router = useRouter();
  return (
    <header
      className="
        md:hidden fixed top-0 left-0 right-0 z-40
        flex items-center h-14 px-4
        bg-white dark:bg-gray-900
        border-b border-gray-200 dark:border-gray-700
        shadow-sm
      "
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      {/* Left: back button */}
      <div className="flex items-center w-10">
        {showBack && (
          <button
            onClick={() => (backHref ? router.push(backHref) : router.back())}
            aria-label="Go back"
            className="flex items-center justify-center w-11 h-11 -ml-2 rounded-full text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 active:bg-gray-200 transition-colors"
          >
            {/* Chevron left */}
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
          </button>
        )}
      </div>

      {/* Center: title */}
      <h1 className="flex-1 text-center text-base font-semibold text-gray-900 dark:text-white truncate px-2">
        {title}
      </h1>

      {/* Right: optional actions */}
      <div className="flex items-center justify-end w-10">
        {actions ?? null}
      </div>
    </header>
  );
}

// Stat card
function StatCard({
  label,
  value,
  sublabel,
  accent,
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  accent?: string;
}) {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 flex flex-col gap-1 shadow-sm">
      <span className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide">
        {label}
      </span>
      <span className={`text-2xl font-bold ${accent ?? 'text-gray-900 dark:text-white'}`}>
        {value}
      </span>
      {sublabel && (
        <span className="text-xs text-gray-400 dark:text-gray-500">{sublabel}</span>
      )}
    </div>
  );
}

// Source attribution with tap-to-show on mobile
function SourceAttribution({ source }: { source: string }) {
  const [visible, setVisible] = useState(false);

  return (
    <span className="relative inline-flex items-center">
      <button
        onClick={() => setVisible((v) => !v)}
        aria-label={`Source: ${source}`}
        className="
          inline-flex items-center gap-1
          text-xs text-indigo-600 dark:text-indigo-400
          underline decoration-dotted
          min-h-[44px] min-w-[44px] px-1
          rounded focus:outline-none focus:ring-2 focus:ring-indigo-500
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
          className="w-3.5 h-3.5 shrink-0"
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
        <span className="hidden sm:inline">Source</span>
      </button>

      {visible && (
        <>
          {/* Backdrop */}
          <span
            className="fixed inset-0 z-10"
            onClick={() => setVisible(false)}
            aria-hidden
          />
          {/* Tooltip */}
          <span
            className="
              absolute bottom-full left-0 mb-2 z-20
              w-56 max-w-[calc(100vw-2rem)]
              bg-gray-900 dark:bg-gray-700
              text-white text-xs rounded-lg px-3 py-2 shadow-lg
              pointer-events-none
            "
          >
            {source}
          </span>
        </>
      )}
    </span>
  );
}

// Context element card
function ContextCard({
  element,
  onRedact,
  onDelete,
  onEdit,
}: {
  element: ContextElement;
  onRedact: (id: string) => void;
  onDelete: (id: string) => void;
  onEdit: (id: string) => void;
}) {
  return (
    <div
      className={`
        bg-white dark:bg-gray-800 rounded-xl
        border border-gray-200 dark:border-gray-700
        p-4 shadow-sm w-full
        ${element.redacted ? 'opacity-60' : ''}
      `}
    >
      {/* Top row: label + sensitivity */}
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`shrink-0 inline-block w-2 h-2 rounded-full mt-1 ${SENSITIVITY_DOT[element.sensitivity]}`}
            aria-hidden
          />
          <span className="text-sm font-semibold text-gray-900 dark:text-white truncate">
            {element.label}
          </span>
          {element.redacted && (
            <span className="shrink-0 text-xs bg-gray-200 dark:bg-gray-700 text-gray-500 dark:text-gray-400 px-2 py-0.5 rounded-full">
              Redacted
            </span>
          )}
        </div>

        <span
          className={`shrink-0 text-xs font-medium px-2 py-1 rounded-full ${SENSITIVITY_STYLES[element.sensitivity]}`}
        >
          {element.sensitivity}
        </span>
      </div>

      {/* Value */}
      <p className="mt-2 text-sm text-gray-700 dark:text-gray-300 break-words">
        {element.redacted ? '••••••••••••••••' : element.value}
      </p>

      {/* Source + timestamp row */}
      <div className="mt-2 flex items-center gap-3 flex-wrap">
        <SourceAttribution source={element.source} />
        <span className="text-xs text-gray-400 dark:text-gray-500">
          {formatDate(element.timestamp)}
        </span>
      </div>

      {/* Action buttons */}
      <div className="mt-3 flex items-center gap-2 flex-wrap border-t border-gray-100 dark:border-gray-700 pt-3">
        <button
          onClick={() => onEdit(element.id)}
          aria-label="Edit element"
          className="
            flex items-center justify-center gap-1.5
            min-h-[44px] min-w-[44px] px-3
            text-xs font-medium
            text-gray-600 dark:text-gray-300
            bg-gray-100 dark:bg-gray-700
            hover:bg-gray-200 dark:hover:bg-gray-600
            active:bg-gray-300 dark:active:bg-gray-500
            rounded-lg transition-colors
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
            className="w-3.5 h-3.5"
          >
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
          </svg>
          Edit
        </button>

        <button
          onClick={() => onRedact(element.id)}
          aria-label={element.redacted ? 'Unredact element' : 'Redact element'}
          className="
            flex items-center justify-center gap-1.5
            min-h-[44px] min-w-[44px] px-3
            text-xs font-medium
            text-amber-700 dark:text-amber-400
            bg-amber-50 dark:bg-amber-900/30
            hover:bg-amber-100 dark:hover:bg-amber-900/50
            active:bg-amber-200 dark:active:bg-amber-900/70
            rounded-lg transition-colors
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
            className="w-3.5 h-3.5"
          >
            {element.redacted ? (
              <>
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
              </>
            ) : (
              <>
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                <line x1="1" y1="1" x2="23" y2="23" />
              </>
            )}
          </svg>
          {element.redacted ? 'Unredact' : 'Redact'}
        </button>

        <button
          onClick={() => onDelete(element.id)}
          aria-label="Delete element"
          className="
            flex items-center justify-center gap-1.5
            min-h-[44px] min-w-[44px] px-3
            text-xs font-medium
            text-red-600 dark:text-red-400
            bg-red-50 dark:bg-red-900/30
            hover:bg-red-100 dark:hover:bg-red-900/50
            active:bg-red-200 dark:active:bg-red-900/70
            rounded-lg transition-colors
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
            className="w-3.5 h-3.5"
          >
            <polyline points="3 6 5 6 21 6" />
            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
            <path d="M10 11v6M14 11v6" />
            <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
          </svg>
          Delete
        </button>
      </div>
    </div>
  );
}

// Dimension pill tab
function DimensionPill({
  dimension,
  active,
  count,
  onClick,
}: {
  dimension: LMEFDimension | 'all';
  active: boolean;
  count: number;
  onClick: () => void;
}) {
  const label = dimension === 'all' ? 'All' : DIMENSION_LABELS[dimension];
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`
        shrink-0
        inline-flex items-center gap-1.5
        min-h-[44px] px-4 py-2
        rounded-full text-sm font-medium
        whitespace-nowrap
        transition-colors
        focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1
        ${
          active
            ? 'bg-indigo-600 text-white shadow-sm'
            : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 active:bg-gray-300 dark:active:bg-gray-600'
        }
      `}
    >
      {label}
      <span
        className={`
          inline-flex items-center justify-center
          text-xs font-semibold
          w-5 h-5 rounded-full
          ${active ? 'bg-indigo-400 text-white' : 'bg-gray-300 dark:bg-gray-600 text-gray-700 dark:text-gray-200'}
        `}
      >
        {count}
      </span>
    </button>
  );
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

export default function DashboardPage() {
  const [elements, setElements] = useState<ContextElement[]>(MOCK_ELEMENTS);
  const [activeDimension, setActiveDimension] = useState<LMEFDimension | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  // Derived counts
  const counts: Record<LMEFDimension | 'all', number> = {
    all: elements.length,
    linguistic: elements.filter((e) => e.dimension === 'linguistic').length,
    memory: elements.filter((e) => e.dimension === 'memory').length,
    environmental: elements.filter((e) => e.dimension === 'environmental').length,
    functional: elements.filter((e) => e.dimension === 'functional').length,
  };

  // Stats derived from state
  const stats: DashboardStats = {
    totalElements: elements.length,
    redactedCount: elements.filter((e) => e.redacted).length,
    highSensitivityCount: elements.filter(
      (e) => e.sensitivity === 'high' || e.sensitivity === 'critical'
    ).length,
    lastScanTime: MOCK_STATS.lastScanTime,
  };

  // Filtered list
  const filtered = elements.filter((el) => {
    const dimMatch = activeDimension === 'all' || el.dimension === activeDimension;
    const query = searchQuery.toLowerCase();
    const searchMatch =
      !query ||
      el.label.toLowerCase().includes(query) ||
      el.value.toLowerCase().includes(query) ||
      el.source.toLowerCase().includes(query);
    return dimMatch && searchMatch;
  });

  // Handlers
  const handleRedact = (id: string) => {
    setElements((prev) =>
      prev.map((el) => (el.id === id ? { ...el, redacted: !el.redacted } : el))
    );
  };

  const handleDelete = (id: string) => {
    setElements((prev) => prev.filter((el) => el.id !== id));
  };

  const handleEdit = (id: string) => {
    const el = elements.find((e) => e.id === id);
    if (!el) return;
    setEditingId(id);
    setEditValue(el.value);
  };

  const handleEditSave = () => {
    if (!editingId) return;
    setElements((prev) =>
      prev.map((el) => (el.id === editingId ? { ...el, value: editValue } : el))
    );
    setEditingId(null);
    setEditValue('');
  };

  const handleEditCancel = () => {
    setEditingId(null);
    setEditValue('');
  };

  const dimensions: Array<LMEFDimension | 'all'> = [
    'all',
    'linguistic',
    'memory',
    'environmental',
    'functional',
  ];

  return (
    <>
      {/* Mobile top bar — visible only on <md */}
      <MobileTopBar
        title="ContextGuard"
        actions={
          <Link
            href="/privacy"
            aria-label="View privacy score"
            className="flex items-center justify-center w-11 h-11 rounded-full text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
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
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
          </Link>
        }
      />

      {/* Desktop top bar — visible only on md+ */}
      <header className="hidden md:flex items-center justify-between mb-6 px-6 pt-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            ContextGuard Dashboard
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Manage and protect your AI context elements
          </p>
        </div>
        <Link
          href="/privacy"
          className="
            inline-flex items-center gap-2
            px-4 py-2 min-h-[44px]
            bg-indigo-600 hover:bg-indigo-700
            text-white text-sm font-medium
            rounded-lg transition-colors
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
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
          Privacy Score
        </Link>
      </header>

      {/*
        Main page body.
        - On mobile: pt-14 (MobileTopBar 56px) pb-16 (MobileNav ~64px)
        - On md+: normal padding
      */}
      <main className="pt-14 pb-20 md:pt-0 md:pb-0 md:px-6 px-4 min-h-screen bg-gray-50 dark:bg-gray-950 overflow-x-hidden">

        {/* Stats grid */}
        <section className="mt-4 md:mt-0 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatCard
            label="Total Elements"
            value={stats.totalElements}
            sublabel="tracked"
          />
          <StatCard
            label="Redacted"
            value={stats.redactedCount}
            sublabel="protected"
            accent="text-amber-600 dark:text-amber-400"
          />
          <StatCard
            label="High Risk"
            value={stats.highSensitivityCount}
            sublabel="high/critical"
            accent="text-red-600 dark:text-red-400"
          />
          <StatCard
            label="Last Scan"
            value={formatDate(stats.lastScanTime)}
            sublabel="auto-scan"
          />
        </section>

        {/* Search bar */}
        <section className="mt-4">
          <label htmlFor="context-search" className="sr-only">
            Search context elements
          </label>
          <div className="relative w-full">
            <span className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-gray-400">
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
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </span>
            <input
              id="context-search"
              type="search"
              placeholder="Search context elements…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="
                w-full pl-10 pr-4 min-h-[44px]
                text-base sm:text-sm
                bg-white dark:bg-gray-800
                border border-gray-200 dark:border-gray-700
                rounded-xl
                text-gray-900 dark:text-white
                placeholder-gray-400 dark:placeholder-gray-500
                focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent
                transition
              "
            />
          </div>
        </section>

        {/*
          LMEF Dimension tabs
          Mobile: horizontal scrollable pill row (overflow-x-auto, -webkit-overflow-scrolling: touch)
          Desktop: same row but doesn't need scroll
        */}
        <section className="mt-4">
          <div
            className="
              flex gap-2 pb-2
              overflow-x-auto
              scroll-smooth
              [-webkit-overflow-scrolling:touch]
              scrollbar-hide
              snap-x
            "
            role="tablist"
            aria-label="Filter by LMEF dimension"
          >
            {dimensions.map((dim) => (
              <DimensionPill
                key={dim}
                dimension={dim}
                active={activeDimension === dim}
                count={counts[dim]}
                onClick={() => setActiveDimension(dim)}
              />
            ))}
          </div>
        </section>

        {/* Context element list */}
        <section className="mt-4 pb-4">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-12 h-12 text-gray-300 dark:text-gray-600 mb-4"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <p className="text-gray-500 dark:text-gray-400 text-sm font-medium">
                No context elements found
              </p>
              <p className="text-gray-400 dark:text-gray-500 text-xs mt-1">
                Try adjusting your search or filter
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {filtered.map((element) => {
                if (editingId === element.id) {
                  return (
                    <div
                      key={element.id}
                      className="bg-white dark:bg-gray-800 rounded-xl border-2 border-indigo-500 p-4 shadow-sm w-full"
                    >
                      <label
                        htmlFor={`edit-${element.id}`}
                        className="block text-sm font-semibold text-gray-900 dark:text-white mb-2"
                      >
                        Edit: {element.label}
                      </label>
                      <textarea
                        id={`edit-${element.id}`}
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        rows={3}
                        className="
                          w-full text-base sm:text-sm
                          bg-gray-50 dark:bg-gray-700
                          border border-gray-200 dark:border-gray-600
                          rounded-lg px-3 py-2
                          text-gray-900 dark:text-white
                          focus:outline-none focus:ring-2 focus:ring-indigo-500
                          resize-none
                        "
                      />
                      <div className="mt-3 flex gap-2">
                        <button
                          onClick={handleEditSave}
                          className="
                            flex-1 min-h-[44px]
                            bg-indigo-600 hover:bg-indigo-700
                            text-white text-sm font-medium
                            rounded-lg transition-colors
                          "
                        >
                          Save
                        </button>
                        <button
                          onClick={handleEditCancel}
                          className="
                            flex-1 min-h-[44px]
                            bg-gray-100 dark:bg-gray-700
                            hover:bg-gray-200 dark:hover:bg-gray-600
                            text-gray-700 dark:text-gray-300 text-sm font-medium
                            rounded-lg transition-colors
                          "
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <ContextCard
                    key={element.id}
                    element={element}
                    onRedact={handleRedact}
                    onDelete={handleDelete}
                    onEdit={handleEdit}
                  />
                );
              })}
            </div>
          )}
        </section>

        {/* Desktop sidebar hint */}
        <aside className="hidden md:block mt-6 bg-indigo-50 dark:bg-indigo-900/20 rounded-xl p-4 border border-indigo-100 dark:border-indigo-800">
          <h2 className="text-sm font-semibold text-indigo-900 dark:text-indigo-300 mb-1">
            About LMEF Dimensions
          </h2>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 mt-2 text-sm">
            {(Object.entries(DIMENSION_LABELS) as [LMEFDimension, string][]).map(([key, label]) => (
              <div key={key}>
                <dt className="font-medium text-indigo-800 dark:text-indigo-300">{label}</dt>
                <dd className="text-indigo-600 dark:text-indigo-400 text-xs mt-0.5">
                  {key === 'linguistic' && 'Language patterns, writing style, vocabulary'}
                  {key === 'memory' && 'Past decisions, project history, preferences'}
                  {key === 'environmental' && 'Location, device, network, time context'}
                  {key === 'functional' && 'Tools, integrations, task workflows'}
                </dd>
              </div>
            ))}
          </dl>
        </aside>
      </main>
    </>
  );
}