'use client';

import { useState } from 'react';
import Link from 'next/link';
import { MobileTopBar } from '@/components/MobileTopBar';

interface DiffItem {
  id: string;
  field: string;
  sourceValue: string;
  targetValue: string;
  status: 'match' | 'conflict' | 'new' | 'missing';
  selected: boolean;
}

interface MigrationHistory {
  id: string;
  date: string;
  source: string;
  target: string;
  status: 'completed' | 'failed' | 'in-progress';
  itemCount: number;
}

const MOCK_DIFF_ITEMS: DiffItem[] = [
  {
    id: '1',
    field: 'Name',
    sourceValue: 'John Doe',
    targetValue: 'John Doe',
    status: 'match',
    selected: true,
  },
  {
    id: '2',
    field: 'Email',
    sourceValue: 'john@example.com',
    targetValue: 'johndoe@example.com',
    status: 'conflict',
    selected: true,
  },
  {
    id: '3',
    field: 'Preferences',
    sourceValue: '{"theme":"dark","lang":"en"}',
    targetValue: '{"theme":"light"}',
    status: 'conflict',
    selected: true,
  },
  {
    id: '4',
    field: 'API Keys',
    sourceValue: 'sk-abc123...',
    targetValue: '',
    status: 'missing',
    selected: false,
  },
  {
    id: '5',
    field: 'Context Profile',
    sourceValue: '',
    targetValue: 'Professional / Engineering',
    status: 'new',
    selected: true,
  },
  {
    id: '6',
    field: 'History',
    sourceValue: '1,243 conversations',
    targetValue: '1,243 conversations',
    status: 'match',
    selected: true,
  },
];

const MOCK_HISTORY: MigrationHistory[] = [
  {
    id: 'h1',
    date: '2024-01-15',
    source: 'ChatGPT',
    target: 'Continuum',
    status: 'completed',
    itemCount: 6,
  },
  {
    id: 'h2',
    date: '2024-01-10',
    source: 'Claude',
    target: 'Continuum',
    status: 'completed',
    itemCount: 4,
  },
  {
    id: 'h3',
    date: '2024-01-08',
    source: 'Gemini',
    target: 'Continuum',
    status: 'failed',
    itemCount: 2,
  },
];

const statusColors: Record<DiffItem['status'], string> = {
  match: 'bg-green-100 text-green-800',
  conflict: 'bg-yellow-100 text-yellow-800',
  new: 'bg-blue-100 text-blue-800',
  missing: 'bg-red-100 text-red-800',
};

const statusLabels: Record<DiffItem['status'], string> = {
  match: 'Match',
  conflict: 'Conflict',
  new: 'New',
  missing: 'Missing',
};

const historyStatusColors: Record<MigrationHistory['status'], string> = {
  completed: 'bg-green-100 text-green-800',
  failed: 'bg-red-100 text-red-800',
  'in-progress': 'bg-blue-100 text-blue-800',
};

export default function MigrationPage() {
  const [diffItems, setDiffItems] = useState<DiffItem[]>(MOCK_DIFF_ITEMS);
  const [isMigrating, setIsMigrating] = useState(false);
  const [migrationProgress, setMigrationProgress] = useState(0);
  const [migrationComplete, setMigrationComplete] = useState(false);
  const [expandedItem, setExpandedItem] = useState<string | null>(null);
  const [sourceModel, setSourceModel] = useState<'chatgpt' | 'claude' | 'gemini'>('chatgpt');
  const [activeTab, setActiveTab] = useState<'diff' | 'history'>('diff');

  const selectedCount = diffItems.filter((item) => item.selected).length;

  const toggleItem = (id: string) => {
    setDiffItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, selected: !item.selected } : item
      )
    );
  };

  const toggleExpand = (id: string) => {
    setExpandedItem((prev) => (prev === id ? null : id));
  };

  const handleSelectAll = () => {
    const allSelected = diffItems.every((item) => item.selected);
    setDiffItems((prev) =>
      prev.map((item) => ({ ...item, selected: !allSelected }))
    );
  };

  const handleMigrate = async () => {
    setIsMigrating(true);
    setMigrationProgress(0);

    const steps = [10, 25, 40, 60, 75, 90, 100];
    for (const step of steps) {
      await new Promise<void>((resolve) => setTimeout(resolve, 400));
      setMigrationProgress(step);
    }

    setIsMigrating(false);
    setMigrationComplete(true);
  };

  const handleReset = () => {
    setMigrationComplete(false);
    setMigrationProgress(0);
    setDiffItems(MOCK_DIFF_ITEMS);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Mobile Top Bar */}
      <MobileTopBar
        title="Migration"
        showBack
        backHref="/dashboard"
      />

      {/* Page Header — desktop */}
      <div className="hidden md:block bg-white border-b border-gray-200 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="text-gray-500 hover:text-gray-700 transition-colors"
              aria-label="Back to dashboard"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </Link>
            <div>
              <h1 className="text-xl font-semibold text-gray-900">BridgeAI Migration</h1>
              <p className="text-sm text-gray-500">One-click context migration from other AI platforms</p>
            </div>
          </div>
        </div>
      </div>

      {/* Migration Progress Overlay */}
      {isMigrating && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-sm mx-auto">
            <div className="text-center mb-6">
              <div className="w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg
                  className="w-8 h-8 text-indigo-600 animate-spin"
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
              </div>
              <h2 className="text-lg font-semibold text-gray-900">Migrating your data…</h2>
              <p className="text-sm text-gray-500 mt-1">Please don't close this window</p>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-3 mb-2">
              <div
                className="bg-indigo-600 h-3 rounded-full transition-all duration-300"
                style={{ width: `${migrationProgress}%` }}
              />
            </div>
            <p className="text-sm text-center text-gray-600">{migrationProgress}%</p>
          </div>
        </div>
      )}

      {/* Migration Success Overlay */}
      {migrationComplete && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-sm mx-auto text-center">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h2 className="text-lg font-semibold text-gray-900 mb-2">Migration Complete!</h2>
            <p className="text-sm text-gray-500 mb-6">
              {selectedCount} item{selectedCount !== 1 ? 's' : ''} successfully migrated to Continuum.
            </p>
            <div className="flex flex-col gap-3">
              <Link
                href="/dashboard"
                className="w-full min-h-[44px] bg-indigo-600 text-white rounded-xl font-medium flex items-center justify-center hover:bg-indigo-700 transition-colors"
              >
                Go to Dashboard
              </Link>
              <button
                onClick={handleReset}
                className="w-full min-h-[44px] border border-gray-300 text-gray-700 rounded-xl font-medium flex items-center justify-center hover:bg-gray-50 transition-colors"
              >
                Migrate Again
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="max-w-5xl mx-auto px-4 py-6 pb-24 md:pb-6 mobile-page-body md:pt-6">

        {/* Source Model Selector */}
        <section className="mb-6">
          <h2 className="text-sm font-medium text-gray-700 mb-3">Source AI Platform</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(
              [
                {
                  id: 'chatgpt',
                  label: 'ChatGPT',
                  description: 'OpenAI GPT-4 / GPT-3.5',
                  emoji: '🤖',
                },
                {
                  id: 'claude',
                  label: 'Claude',
                  description: 'Anthropic Claude 3',
                  emoji: '🧠',
                },
                {
                  id: 'gemini',
                  label: 'Gemini',
                  description: 'Google Gemini Pro',
                  emoji: '✨',
                },
              ] as const
            ).map((model) => (
              <button
                key={model.id}
                onClick={() => setSourceModel(model.id)}
                className={`w-full min-h-[44px] flex items-center gap-3 p-4 rounded-xl border-2 transition-colors text-left ${
                  sourceModel === model.id
                    ? 'border-indigo-500 bg-indigo-50'
                    : 'border-gray-200 bg-white hover:border-gray-300'
                }`}
              >
                <span className="text-2xl">{model.emoji}</span>
                <div>
                  <p
                    className={`font-medium text-sm ${
                      sourceModel === model.id ? 'text-indigo-700' : 'text-gray-900'
                    }`}
                  >
                    {model.label}
                  </p>
                  <p className="text-xs text-gray-500">{model.description}</p>
                </div>
                {sourceModel === model.id && (
                  <svg
                    className="w-5 h-5 text-indigo-600 ml-auto flex-shrink-0"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                  >
                    <path
                      fillRule="evenodd"
                      d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                      clipRule="evenodd"
                    />
                  </svg>
                )}
              </button>
            ))}
          </div>
        </section>

        {/* Tabs */}
        <div className="flex gap-1 mb-6 bg-gray-100 rounded-xl p-1">
          <button
            onClick={() => setActiveTab('diff')}
            className={`flex-1 min-h-[44px] rounded-lg text-sm font-medium transition-colors ${
              activeTab === 'diff'
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Data Diff
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`flex-1 min-h-[44px] rounded-lg text-sm font-medium transition-colors ${
              activeTab === 'history'
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            History
          </button>
        </div>

        {activeTab === 'diff' && (
          <>
            {/* Diff Header */}
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden mb-4">
              {/* Diff Table Header — desktop */}
              <div className="hidden md:grid md:grid-cols-2 gap-4 px-4 py-3 bg-gray-50 border-b border-gray-200">
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5" />
                  <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Field
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Source ({sourceModel === 'chatgpt' ? 'ChatGPT' : sourceModel === 'claude' ? 'Claude' : 'Gemini'})
                  </span>
                  <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Target (Continuum)
                  </span>
                </div>
              </div>

              {/* Select All */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                <button
                  onClick={handleSelectAll}
                  className="flex items-center gap-2 min-h-[44px] text-sm text-indigo-600 hover:text-indigo-700 font-medium"
                >
                  <div
                    className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
                      diffItems.every((i) => i.selected)
                        ? 'bg-indigo-600 border-indigo-600'
                        : diffItems.some((i) => i.selected)
                        ? 'bg-indigo-200 border-indigo-400'
                        : 'border-gray-300'
                    }`}
                  >
                    {diffItems.every((i) => i.selected) && (
                      <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                    {!diffItems.every((i) => i.selected) && diffItems.some((i) => i.selected) && (
                      <div className="w-2 h-2 bg-indigo-600 rounded-sm" />
                    )}
                  </div>
                  Select All
                </button>
                <span className="text-sm text-gray-500">
                  {selectedCount} of {diffItems.length} selected
                </span>
              </div>

              {/* Diff Rows */}
              <div className="divide-y divide-gray-100">
                {diffItems.map((item) => (
                  <div key={item.id} className="w-full">
                    {/* Mobile: stacked layout */}
                    <div className="md:hidden">
                      <button
                        onClick={() => toggleExpand(item.id)}
                        className="w-full flex items-center gap-3 px-4 py-3 min-h-[44px] text-left hover:bg-gray-50 transition-colors"
                      >
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleItem(item.id);
                          }}
                          className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
                            item.selected
                              ? 'bg-indigo-600 border-indigo-600'
                              : 'border-gray-300'
                          }`}
                        >
                          {item.selected && (
                            <svg
                              className="w-3 h-3 text-white"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={3}
                                d="M5 13l4 4L19 7"
                              />
                            </svg>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium text-sm text-gray-900">{item.field}</span>
                            <span
                              className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusColors[item.status]}`}
                            >
                              {statusLabels[item.status]}
                            </span>
                          </div>
                        </div>
                        <svg
                          className={`w-4 h-4 text-gray-400 flex-shrink-0 transition-transform ${
                            expandedItem === item.id ? 'rotate-180' : ''
                          }`}
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>
                      {expandedItem === item.id && (
                        <div className="px-4 pb-4 bg-gray-50 grid grid-cols-1 gap-3">
                          <div>
                            <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                              Source
                            </p>
                            <p className="text-sm text-gray-800 break-all font-mono bg-white rounded-lg px-3 py-2 border border-gray-200">
                              {item.sourceValue || (
                                <span className="text-gray-400 italic">empty</span>
                              )}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                              Target
                            </p>
                            <p className="text-sm text-gray-800 break-all font-mono bg-white rounded-lg px-3 py-2 border border-gray-200">
                              {item.targetValue || (
                                <span className="text-gray-400 italic">empty</span>
                              )}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Desktop: side-by-side grid layout */}
                    <div className="hidden md:grid md:grid-cols-2 gap-4 px-4 py-3 min-h-[44px] hover:bg-gray-50 transition-colors items-start">
                      <div className="flex items-start gap-3 pt-0.5">
                        <button
                          onClick={() => toggleItem(item.id)}
                          className="w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 mt-0.5 transition-colors touch-target"
                          aria-label={`${item.selected ? 'Deselect' : 'Select'} ${item.field}`}
                          style={{ minWidth: 20, minHeight: 20 }}
                        >
                          <div
                            className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${
                              item.selected
                                ? 'bg-indigo-600 border-indigo-600'
                                : 'border-gray-300'
                            }`}
                          >
                            {item.selected && (
                              <svg
                                className="w-3 h-3 text-white"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={3}
                                  d="M5 13l4 4L19 7"
                                />
                              </svg>
                            )}
                          </div>
                        </button>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium text-sm text-gray-900">{item.field}</span>
                            <span
                              className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusColors[item.status]}`}
                            >
                              {statusLabels[item.status]}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <p className="text-sm text-gray-700 break-all font-mono bg-gray-50 rounded px-2 py-1">
                          {item.sourceValue || <span className="text-gray-400 italic">empty</span>}
                        </p>
                        <p className="text-sm text-gray-700 break-all font-mono bg-gray-50 rounded px-2 py-1">
                          {item.targetValue || <span className="text-gray-400 italic">empty</span>}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* CTA Section */}
            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-gray-900">
                    Ready to migrate {selectedCount} item{selectedCount !== 1 ? 's' : ''}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    This will merge selected data into your Continuum profile
                  </p>
                </div>
                <div className="flex flex-col md:flex-row gap-3 md:flex-shrink-0">
                  <button
                    disabled={selectedCount === 0}
                    className="w-full md:w-auto min-h-[44px] px-6 border border-gray-300 text-gray-700 rounded-xl text-sm font-medium hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    onClick={() => setDiffItems(MOCK_DIFF_ITEMS)}
                  >
                    Reset
                  </button>
                  <button
                    onClick={handleMigrate}
                    disabled={selectedCount === 0}
                    className="w-full md:w-auto min-h-[44px] px-6 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"
                      />
                    </svg>
                    Migrate Now
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        {activeTab === 'history' && (
          <div className="space-y-4">
            {MOCK_HISTORY.length === 0 ? (
              <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
                <p className="text-gray-500 text-sm">No migration history yet.</p>
              </div>
            ) : (
              MOCK_HISTORY.map((entry) => (
                <div
                  key={entry.id}
                  className="w-full bg-white rounded-xl border border-gray-200 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center flex-shrink-0">
                      <svg
                        className="w-5 h-5 text-indigo-600"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"
                        />
                      </svg>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-900">
                        {entry.source} → {entry.target}
                      </p>
                      <p className="text-xs text-gray-500">
                        {new Date(entry.date).toLocaleDateString('en-US', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}{' '}
                        · {entry.itemCount} items
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs px-2.5 py-1 rounded-full font-medium ${
                        historyStatusColors[entry.status]
                      }`}
                    >
                      {entry.status.charAt(0).toUpperCase() + entry.status.slice(1)}
                    </span>
                    {entry.status === 'failed' && (
                      <button className="min-h-[44px] min-w-[44px] flex items-center justify-center text-indigo-600 hover:text-indigo-700 text-sm font-medium">
                        Retry
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </main>
    </div>
  );
}