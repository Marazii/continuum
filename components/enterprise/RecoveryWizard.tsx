'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { fetchSnapshots, initiateRestore, fetchRestoreStatus } from '@/lib/api/enterprise';
import type { Snapshot, RestoreJobStatus } from '@/types/enterprise';

// ─── Step Definitions ────────────────────────────────────────────────────────

type WizardStep = 'select_snapshot' | 'confirm' | 'restoring' | 'complete' | 'error';

// ─── Sub-component: Step Indicator ───────────────────────────────────────────

interface StepIndicatorProps {
  currentStep: WizardStep;
}

const STEPS: { key: WizardStep; label: string }[] = [
  { key: 'select_snapshot', label: 'Select Snapshot' },
  { key: 'confirm', label: 'Confirm' },
  { key: 'restoring', label: 'Restoring' },
  { key: 'complete', label: 'Complete' },
];

function StepIndicator({ currentStep }: StepIndicatorProps) {
  const stepIndex = STEPS.findIndex((s) => s.key === currentStep);
  const displayIndex = currentStep === 'error' ? stepIndex : stepIndex;

  return (
    <nav aria-label="Recovery progress" className="mb-8">
      <ol className="flex items-center">
        {STEPS.map((step, idx) => {
          const isCompleted = displayIndex > idx;
          const isCurrent =
            step.key === currentStep ||
            (currentStep === 'error' && idx === Math.max(displayIndex, 0));
          const isError = currentStep === 'error' && idx === displayIndex;

          return (
            <li key={step.key} className={`flex items-center ${idx < STEPS.length - 1 ? 'flex-1' : ''}`}>
              <div className="flex flex-col items-center">
                <div
                  className={`
                    w-9 h-9 rounded-full flex items-center justify-center font-semibold text-sm border-2 transition-colors
                    ${isError
                      ? 'bg-red-100 border-red-500 text-red-700'
                      : isCompleted
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : isCurrent
                      ? 'bg-white border-indigo-600 text-indigo-600'
                      : 'bg-white border-gray-300 text-gray-400'}
                  `}
                  aria-current={isCurrent ? 'step' : undefined}
                >
                  {isCompleted && !isError ? (
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  ) : isError ? (
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  ) : (
                    <span>{idx + 1}</span>
                  )}
                </div>
                <span
                  className={`mt-1.5 text-xs font-medium whitespace-nowrap ${
                    isError
                      ? 'text-red-600'
                      : isCompleted || isCurrent
                      ? 'text-indigo-700'
                      : 'text-gray-400'
                  }`}
                >
                  {step.label}
                </span>
              </div>

              {idx < STEPS.length - 1 && (
                <div
                  className={`flex-1 h-0.5 mx-2 mt-[-18px] transition-colors ${
                    displayIndex > idx ? 'bg-indigo-600' : 'bg-gray-200'
                  }`}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// ─── Sub-component: Snapshot Card ────────────────────────────────────────────

interface SnapshotCardProps {
  snapshot: Snapshot;
  selected: boolean;
  onSelect: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function formatDate(isoString: string): string {
  const date = new Date(isoString);
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(date);
}

function timeAgo(isoString: string): string {
  const now = new Date();
  const then = new Date(isoString);
  const diffMs = now.getTime() - then.getTime();
  const diffSeconds = Math.floor(diffMs / 1000);
  const diffMinutes = Math.floor(diffSeconds / 60);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffDays > 0) return `${diffDays}d ago`;
  if (diffHours > 0) return `${diffHours}h ago`;
  if (diffMinutes > 0) return `${diffMinutes}m ago`;
  return 'just now';
}

function SnapshotCard({ snapshot, selected, onSelect }: SnapshotCardProps) {
  const labelColorMap: Record<string, string> = {
    'auto-daily': 'bg-blue-100 text-blue-700',
    'auto-hourly': 'bg-purple-100 text-purple-700',
    'auto-weekly': 'bg-green-100 text-green-700',
    'auto-monthly': 'bg-teal-100 text-teal-700',
    manual: 'bg-gray-100 text-gray-600',
  };
  const labelColor = labelColorMap[snapshot.label] ?? 'bg-gray-100 text-gray-600';

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`
        w-full text-left p-4 rounded-lg border-2 transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1
        ${selected
          ? 'border-indigo-600 bg-indigo-50 shadow-sm'
          : 'border-gray-200 bg-white hover:border-indigo-300 hover:bg-indigo-50/30'}
      `}
      aria-pressed={selected}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`mt-0.5 w-4 h-4 rounded-full border-2 flex-shrink-0 transition-colors ${
              selected ? 'border-indigo-600 bg-indigo-600' : 'border-gray-400 bg-white'
            }`}
          >
            {selected && (
              <svg className="w-3 h-3 text-white m-auto" fill="currentColor" viewBox="0 0 8 8">
                <circle cx="4" cy="4" r="3" />
              </svg>
            )}
          </div>
          <div className="min-w-0">
            <p className="font-medium text-gray-900 text-sm truncate">
              {formatDate(snapshot.createdAt)}
            </p>
            <p className="text-xs text-gray-500 mt-0.5">{timeAgo(snapshot.createdAt)}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${labelColor}`}>
            {snapshot.label}
          </span>
          <span className="text-xs text-gray-400">{formatBytes(snapshot.sizeBytes)}</span>
        </div>
      </div>
      <p className="text-xs text-gray-400 mt-2 ml-7">ID: {snapshot.id}</p>
    </button>
  );
}

// ─── Sub-component: Restore Progress ─────────────────────────────────────────

interface RestoreProgressProps {
  status: RestoreJobStatus | null;
  elapsedSeconds: number;
}

function RestoreProgress({ status, elapsedSeconds }: RestoreProgressProps) {
  const statusMessages: Record<string, string> = {
    pending: 'Queued — waiting for restore worker...',
    running: 'Restore in progress — rebuilding context inventory...',
    completed: 'Restore completed successfully.',
    failed: 'Restore failed.',
  };

  const currentStatus = status?.status ?? 'pending';
  const message = statusMessages[currentStatus] ?? 'Processing...';
  const isRunning = currentStatus === 'pending' || currentStatus === 'running';

  return (
    <div className="space-y-6">
      {/* Animated spinner / status icon */}
      <div className="flex flex-col items-center py-6">
        {isRunning ? (
          <div className="relative w-16 h-16">
            <svg
              className="animate-spin w-16 h-16 text-indigo-600"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
          </div>
        ) : currentStatus === 'completed' ? (
          <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center">
            <svg className="w-9 h-9 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
        ) : (
          <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center">
            <svg className="w-9 h-9 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
        )}

        <p className="mt-4 text-sm font-medium text-gray-700 text-center">{message}</p>
        {isRunning && (
          <p className="mt-1 text-xs text-gray-400">Elapsed: {elapsedSeconds}s</p>
        )}
      </div>

      {/* Status details */}
      {status && (
        <div className="bg-gray-50 rounded-lg p-4 space-y-2 text-xs text-gray-600 border border-gray-200">
          <div className="flex justify-between">
            <span className="font-medium text-gray-500">Job ID</span>
            <span className="font-mono text-gray-700">{status.jobId}</span>
          </div>
          <div className="flex justify-between">
            <span className="font-medium text-gray-500">Status</span>
            <span
              className={`font-semibold ${
                currentStatus === 'completed'
                  ? 'text-green-600'
                  : currentStatus === 'failed'
                  ? 'text-red-600'
                  : 'text-indigo-600'
              }`}
            >
              {currentStatus.charAt(0).toUpperCase() + currentStatus.slice(1)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="font-medium text-gray-500">Started At</span>
            <span>{formatDate(status.startedAt)}</span>
          </div>
          {status.completedAt && (
            <div className="flex justify-between">
              <span className="font-medium text-gray-500">Completed At</span>
              <span>{formatDate(status.completedAt)}</span>
            </div>
          )}
          {status.error && (
            <div className="mt-2 p-2 bg-red-50 border border-red-200 rounded text-red-700">
              <span className="font-medium">Error:</span> {status.error}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export interface RecoveryWizardProps {
  employeeId: string;
  employeeName?: string;
  onComplete?: (jobId: string) => void;
  onCancel?: () => void;
}

export default function RecoveryWizard({
  employeeId,
  employeeName,
  onComplete,
  onCancel,
}: RecoveryWizardProps) {
  // ── State ──────────────────────────────────────────────────────────────────
  const [step, setStep] = useState<WizardStep>('select_snapshot');
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [snapshotsLoading, setSnapshotsLoading] = useState(true);
  const [snapshotsError, setSnapshotsError] = useState<string | null>(null);
  const [selectedSnapshot, setSelectedSnapshot] = useState<Snapshot | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterLabel, setFilterLabel] = useState<string>('all');

  const [jobId, setJobId] = useState<string | null>(null);
  const [restoreStatus, setRestoreStatus] = useState<RestoreJobStatus | null>(null);
  const [initiatingRestore, setInitiatingRestore] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const pollingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const elapsedIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── Load Snapshots ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!employeeId) return;
    let cancelled = false;

    async function load() {
      setSnapshotsLoading(true);
      setSnapshotsError(null);
      try {
        const data = await fetchSnapshots(employeeId);
        if (!cancelled) {
          // Sort newest first
          const sorted = [...data].sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
          setSnapshots(sorted);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          const message =
            err instanceof Error ? err.message : 'Failed to load snapshots.';
          setSnapshotsError(message);
        }
      } finally {
        if (!cancelled) setSnapshotsLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [employeeId]);

  // ── Polling ────────────────────────────────────────────────────────────────
  const stopPolling = useCallback(() => {
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
    }
    if (elapsedIntervalRef.current) {
      clearInterval(elapsedIntervalRef.current);
      elapsedIntervalRef.current = null;
    }
  }, []);

  const startPolling = useCallback(
    (id: string) => {
      // Elapsed timer
      elapsedIntervalRef.current = setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);

      // Status polling every 3 seconds
      pollingIntervalRef.current = setInterval(async () => {
        try {
          const status = await fetchRestoreStatus(id);
          setRestoreStatus(status);

          if (status.status === 'completed') {
            stopPolling();
            setStep('complete');
          } else if (status.status === 'failed') {
            stopPolling();
            setRestoreError(status.error ?? 'Restore job failed.');
            setStep('error');
          }
        } catch (err: unknown) {
          // Don't stop polling on transient errors, but log
          console.warn('Polling error:', err);
        }
      }, 3000);
    },
    [stopPolling]
  );

  useEffect(() => {
    return () => {
      stopPolling();
    };
  }, [stopPolling]);

  // ── Handlers ───────────────────────────────────────────────────────────────
  const handleProceedToConfirm = () => {
    if (!selectedSnapshot) return;
    setStep('confirm');
  };

  const handleBackToSelect = () => {
    setStep('select_snapshot');
  };

  const handleInitiateRestore = async () => {
    if (!selectedSnapshot) return;

    setInitiatingRestore(true);
    setRestoreError(null);

    try {
      const { jobId: newJobId } = await initiateRestore(employeeId, selectedSnapshot.id);
      setJobId(newJobId);
      setElapsedSeconds(0);
      setStep('restoring');
      startPolling(newJobId);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to initiate restore.';
      setRestoreError(message);
      setStep('error');
    } finally {
      setInitiatingRestore(false);
    }
  };

  const handleRetry = () => {
    stopPolling();
    setRestoreError(null);
    setJobId(null);
    setRestoreStatus(null);
    setElapsedSeconds(0);
    setStep('select_snapshot');
  };

  const handleDone = () => {
    if (onComplete && jobId) {
      onComplete(jobId);
    }
  };

  // ── Filtered snapshots ─────────────────────────────────────────────────────
  const uniqueLabels = Array.from(new Set(snapshots.map((s) => s.label)));

  const filteredSnapshots = snapshots.filter((s) => {
    const matchesLabel = filterLabel === 'all' || s.label === filterLabel;
    const matchesSearch =
      searchQuery === '' ||
      s.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
      formatDate(s.createdAt).toLowerCase().includes(searchQuery.toLowerCase());
    return matchesLabel && matchesSearch;
  });

  // ── Render Helpers ─────────────────────────────────────────────────────────
  const renderSelectSnapshot = () => (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">Select a Snapshot</h2>
        <p className="text-sm text-gray-500 mt-1">
          Choose a point-in-time snapshot to restore
          {employeeName ? ` for ${employeeName}` : ''}.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <svg
            className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z" />
          </svg>
          <input
            type="text"
            placeholder="Search snapshots..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>
        <select
          value={filterLabel}
          onChange={(e) => setFilterLabel(e.target.value)}
          className="sm:w-44 px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
        >
          <option value="all">All types</option>
          {uniqueLabels.map((label) => (
            <option key={label} value={label}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {/* Snapshot list */}
      {snapshotsLoading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="animate-pulse h-20 bg-gray-100 rounded-lg" />
          ))}
        </div>
      ) : snapshotsError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 flex items-start gap-2">
          <svg className="w-5 h-5 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
          </svg>
          <div>
            <p className="font-medium">Failed to load snapshots</p>
            <p className="mt-0.5">{snapshotsError}</p>
            <button
              type="button"
              onClick={() => {
                setSnapshotsError(null);
                setSnapshotsLoading(true);
                fetchSnapshots(employeeId)
                  .then((data) => {
                    const sorted = [...data].sort(
                      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
                    );
                    setSnapshots(sorted);
                  })
                  .catch((err: unknown) =>
                    setSnapshotsError(err instanceof Error ? err.message : 'Failed to load')
                  )
                  .finally(() => setSnapshotsLoading(false));
              }}
              className="mt-2 text-red-700 underline text-xs hover:text-red-900"
            >
              Retry
            </button>
          </div>
        </div>
      ) : filteredSnapshots.length === 0 ? (
        <div className="rounded-lg border-2 border-dashed border-gray-200 p-8 text-center">
          <svg className="w-10 h-10 text-gray-300 mx-auto mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0v10l-8 4-8-4V7m8 4v10" />
          </svg>
          <p className="text-sm font-medium text-gray-500">No snapshots found</p>
          <p className="text-xs text-gray-400 mt-1">
            {snapshots.length === 0
              ? 'No snapshots have been created for this employee yet.'
              : 'Try adjusting your search or filter.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1 -mr-1">
          {filteredSnapshots.map((snapshot) => (
            <SnapshotCard
              key={snapshot.id}
              snapshot={snapshot}
              selected={selectedSnapshot?.id === snapshot.id}
              onSelect={() => setSelectedSnapshot(snapshot)}
            />
          ))}
        </div>
      )}

      {/* Snapshot count */}
      {!snapshotsLoading && !snapshotsError && snapshots.length > 0 && (
        <p className="text-xs text-gray-400">
          Showing {filteredSnapshots.length} of {snapshots.length} snapshots
        </p>
      )}

      {/* Actions */}
      <div className="flex justify-between pt-2 border-t border-gray-100">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors"
          >
            Cancel
          </button>
        )}
        <button
          type="button"
          onClick={handleProceedToConfirm}
          disabled={!selectedSnapshot}
          className={`ml-auto px-5 py-2 text-sm font-medium rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors ${
            selectedSnapshot
              ? 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm'
              : 'bg-indigo-200 text-indigo-400 cursor-not-allowed'
          }`}
        >
          Continue
        </button>
      </div>
    </div>
  );

  const renderConfirm = () => (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">Confirm Restore</h2>
        <p className="text-sm text-gray-500 mt-1">
          Please review the details before initiating the restore operation.
        </p>
      </div>

      {/* Warning banner */}
      <div className="rounded-lg bg-amber-50 border border-amber-200 p-4 flex gap-3">
        <svg
          className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
        </svg>
        <div className="text-sm text-amber-800">
          <p className="font-semibold">This action will overwrite the current context</p>
          <p className="mt-0.5">
            Restoring a snapshot will replace the employee's active context inventory with the selected
            snapshot. This cannot be undone automatically — consider creating a new snapshot first if needed.
          </p>
        </div>
      </div>

      {/* Summary card */}
      <div className="rounded-lg border border-gray-200 bg-gray-50 divide-y divide-gray-200">
        <div className="px-4 py-3 flex justify-between items-center">
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Employee</span>
          <span className="text-sm font-medium text-gray-900">{employeeName ?? employeeId}</span>
        </div>
        <div className="px-4 py-3 flex justify-between items-center">
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Snapshot ID</span>
          <span className="text-sm font-mono text-gray-700">{selectedSnapshot?.id}</span>
        </div>
        <div className="px-4 py-3 flex justify-between items-center">
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Snapshot Date</span>
          <span className="text-sm text-gray-700">
            {selectedSnapshot ? formatDate(selectedSnapshot.createdAt) : '—'}
          </span>
        </div>
        <div className="px-4 py-3 flex justify-between items-center">
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Type</span>
          <span className="text-sm text-gray-700">{selectedSnapshot?.label}</span>
        </div>
        <div className="px-4 py-3 flex justify-between items-center">
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Size</span>
          <span className="text-sm text-gray-700">
            {selectedSnapshot ? formatBytes(selectedSnapshot.sizeBytes) : '—'}
          </span>
        </div>
      </div>

      {restoreError && step === 'confirm' && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {restoreError}
        </div>
      )}

      {/* Actions */}
      <div className="flex justify-between pt-2 border-t border-gray-100">
        <button
          type="button"
          onClick={handleBackToSelect}
          disabled={initiatingRestore}
          className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors disabled:opacity-50"
        >
          ← Back
        </button>
        <button
          type="button"
          onClick={handleInitiateRestore}
          disabled={initiatingRestore}
          className="flex items-center gap-2 px-5 py-2 text-sm font-medium bg-red-600 text-white rounded-lg hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 transition-colors disabled:opacity-60 shadow-sm"
        >
          {initiatingRestore ? (
            <>
              <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Initiating...
            </>
          ) : (
            <>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              Restore Snapshot
            </>
          )}
        </button>
      </div>
    </div>
  );

  const renderRestoring = () => (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">Restore in Progress</h2>
        <p className="text-sm text-gray-500 mt-1">
          Your restore job has been initiated. Please wait while the context is being recovered.
        </p>
      </div>

      <RestoreProgress status={restoreStatus} elapsedSeconds={elapsedSeconds} />

      <p className="text-xs text-center text-gray-400">
        Do not close this window. This page will update automatically.
      </p>
    </div>
  );

  const renderComplete = () => (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">Restore Complete</h2>
        <p className="text-sm text-gray-500 mt-1">
          The context inventory has been successfully restored.
        </p>
      </div>

      {/* Success illustration */}
      <div className="flex flex-col items-center py-8 gap-3">
        <div className="w-20 h-20 rounded-full bg-green-100 flex items-center justify-center shadow-inner">
          <svg className="w-11 h-11 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <p className="text-base font-semibold text-green-700">Restore Successful</p>
        <p className="text-sm text-gray-500 text-center max-w-xs">
          {employeeName
            ? `${employeeName}'s context inventory`
            : 'The context inventory'}{' '}
          has been restored to the snapshot from{' '}
          {selectedSnapshot ? formatDate(selectedSnapshot.createdAt) : 'the selected point in time'}.
        </p>
      </div>

      {/* Summary */}
      {restoreStatus && (
        <div className="bg-gray-50 rounded-lg p-4 space-y-2 text-xs text-gray-600 border border-gray-200">
          <div className="flex justify-between">
            <span className="font-medium text-gray-500">Job ID</span>
            <span className="font-mono text-gray-700">{restoreStatus.jobId}</span>
          </div>
          <div className="flex justify-between">
            <span className="font-medium text-gray-500">Completed At</span>
            <span>{restoreStatus.completedAt ? formatDate(restoreStatus.completedAt) : '—'}</span>
          </div>
          <div className="flex justify-between">
            <span className="font-medium text-gray-500">Duration</span>
            <span>
              {restoreStatus.completedAt
                ? `${Math.round(
                    (new Date(restoreStatus.completedAt).getTime() -
                      new Date(restoreStatus.startedAt).getTime()) /
                      1000
                  )}s`
                : `${elapsedSeconds}s`}
            </span>
          </div>
        </div>
      )}

      <div className="flex justify-end pt-2 border-t border-gray-100">
        <button
          type="button"
          onClick={handleDone}
          className="px-5 py-2 text-sm font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors shadow-sm"
        >
          Done
        </button>
      </div>
    </div>
  );

  const renderError = () => (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">Restore Failed</h2>
        <p className="text-sm text-gray-500 mt-1">
          An error occurred while restoring the snapshot. You can retry or contact support.
        </p>
      </div>

      {/* Error illustration */}
      <div className="flex flex-col items-center py-6 gap-3">
        <div className="w-20 h-20 rounded-full bg-red-100 flex items-center justify-center">
          <svg className="w-11 h-11 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
          </svg>
        </div>
        <p className="text-base font-semibold text-red-700">Restore Failed</p>
      </div>

      {restoreError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p className="font-medium mb-1">Error Details</p>
          <p className="font-mono text-xs break-all">{restoreError}</p>
        </div>
      )}

      {restoreStatus && (
        <div className="bg-gray-50 rounded-lg p-4 space-y-2 text-xs text-gray-600 border border-gray-200">
          <div className="flex justify-between">
            <span className="font-medium text-gray-500">Job ID</span>
            <span className="font-mono text-gray-700">{restoreStatus.jobId}</span>
          </div>
          {restoreStatus.error && (
            <div className="flex justify-between">
              <span className="font-medium text-gray-500">Server Error</span>
              <span className="text-red-600 text-right max-w-xs break-all">{restoreStatus.error}</span>
            </div>
          )}
        </div>
      )}

      <div className="flex justify-between pt-2 border-t border-gray-100">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors"
          >
            Cancel
          </button>
        )}
        <button
          type="button"
          onClick={handleRetry}
          className="ml-auto flex items-center gap-2 px-5 py-2 text-sm font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors shadow-sm"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          Try Again
        </button>
      </div>
    </div>
  );

  // ── Main Render ────────────────────────────────────────────────────────────
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      {/* Header */}
      <div className="px-6 pt-6 pb-4 border-b border-gray-100">
        <div className="flex items-center gap-3 mb-1">
          <div className="w-9 h-9 rounded-lg bg-indigo-100 flex items-center justify-center flex-shrink-0">
            <svg className="w-5 h-5 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </div>
          <div>
            <h1 className="text-lg font-semibold text-gray-900">Context Recovery</h1>
            {employeeName && (
              <p className="text-sm text-gray-500">
                Restoring context for <span className="font-medium text-gray-700">{employeeName}</span>
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Step Indicator */}
      <div className="px-6 pt-5">
        <StepIndicator currentStep={step} />
      </div>

      {/* Step Content */}
      <div className="px-6 pb-6">
        {step === 'select_snapshot' && renderSelectSnapshot()}
        {step === 'confirm' && renderConfirm()}
        {step === 'restoring' && renderRestoring()}
        {step === 'complete' && renderComplete()}
        {step === 'error' && renderError()}
      </div>
    </div>
  );
}