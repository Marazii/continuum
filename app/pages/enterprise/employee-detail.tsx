app/pages/enterprise/employee-detail.tsx
import React, { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import {
  fetchEmployeeDetail,
  enrollEmployee,
  fetchSnapshots,
} from '../../lib/api/enterprise';
import type { EmployeeDetail, ContextElement, Snapshot } from '../../types/enterprise';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const DIMENSION_LABELS: Record<ContextElement['dimension'], string> = {
  factual_profile: 'Factual Profile',
  reasoning_style: 'Reasoning Style',
  communication_profile: 'Communication Profile',
  knowledge_graph: 'Knowledge Graph',
  emotional_fingerprint: 'Emotional Fingerprint',
};

const DIMENSION_ORDER: ContextElement['dimension'][] = [
  'factual_profile',
  'reasoning_style',
  'communication_profile',
  'knowledge_graph',
  'emotional_fingerprint',
];

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

interface StatusBadgeProps {
  status: EmployeeDetail['profileStatus'];
}

function StatusBadge({ status }: StatusBadgeProps) {
  const config: Record<
    EmployeeDetail['profileStatus'],
    { label: string; classes: string }
  > = {
    enrolled: {
      label: 'Enrolled',
      classes: 'bg-green-100 text-green-800 border border-green-200',
    },
    pending: {
      label: 'Pending',
      classes: 'bg-yellow-100 text-yellow-800 border border-yellow-200',
    },
    not_enrolled: {
      label: 'Not Enrolled',
      classes: 'bg-gray-100 text-gray-600 border border-gray-200',
    },
  };

  const { label, classes } = config[status];
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${classes}`}
    >
      {label}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Context Accordion
// ---------------------------------------------------------------------------

interface AccordionSectionProps {
  dimension: ContextElement['dimension'];
  elements: ContextElement[];
}

function AccordionSection({ dimension, elements }: AccordionSectionProps) {
  const [open, setOpen] = useState(false);
  const label = DIMENSION_LABELS[dimension];

  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between px-5 py-4 bg-white hover:bg-gray-50 transition-colors text-left"
        aria-expanded={open}
      >
        <div className="flex items-center gap-3">
          <span className="font-medium text-gray-800">{label}</span>
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 text-xs font-semibold">
            {elements.length}
          </span>
        </div>
        <svg
          className={`w-5 h-5 text-gray-400 transform transition-transform duration-200 ${
            open ? 'rotate-180' : 'rotate-0'
          }`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="border-t border-gray-200 bg-gray-50">
          {elements.length === 0 ? (
            <p className="px-5 py-4 text-sm text-gray-500 italic">
              No context elements in this dimension.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-100 text-gray-600 text-xs uppercase tracking-wide">
                    <th className="px-5 py-2 text-left font-medium">Key</th>
                    <th className="px-5 py-2 text-left font-medium">Value</th>
                    <th className="px-5 py-2 text-left font-medium">Source Model</th>
                    <th className="px-5 py-2 text-left font-medium">Captured At</th>
                    <th className="px-5 py-2 text-left font-medium">Sensitive</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {elements.map((el) => (
                    <tr key={el.id} className="hover:bg-white transition-colors">
                      <td className="px-5 py-3 font-mono text-gray-700 whitespace-nowrap">
                        {el.key}
                      </td>
                      <td className="px-5 py-3 text-gray-700 max-w-xs truncate">
                        {el.value}
                      </td>
                      <td className="px-5 py-3 text-gray-500 whitespace-nowrap">
                        {el.sourceModel}
                      </td>
                      <td className="px-5 py-3 text-gray-500 whitespace-nowrap">
                        {formatDate(el.capturedAt)}
                      </td>
                      <td className="px-5 py-3">
                        {el.sensitivityFlag ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-700">
                            Sensitive
                          </span>
                        ) : (
                          <span className="text-gray-400 text-xs">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Snapshots panel
// ---------------------------------------------------------------------------

interface SnapshotsPanelProps {
  employeeId: string;
  snapshots: Snapshot[];
  loading: boolean;
  error: string | null;
}

function SnapshotsPanel({ employeeId, snapshots, loading, error }: SnapshotsPanelProps) {
  if (loading) {
    return (
      <div className="space-y-2">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-12 bg-gray-100 rounded animate-pulse" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded px-4 py-3">
        {error}
      </p>
    );
  }

  if (snapshots.length === 0) {
    return (
      <p className="text-sm text-gray-500 italic">
        No snapshots found for this employee.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-gray-100 text-gray-600 text-xs uppercase tracking-wide">
            <th className="px-4 py-2 text-left font-medium">Label</th>
            <th className="px-4 py-2 text-left font-medium">Created</th>
            <th className="px-4 py-2 text-left font-medium">Size</th>
            <th className="px-4 py-2 text-left font-medium">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200">
          {snapshots.map((snap) => (
            <tr key={snap.id} className="hover:bg-gray-50 transition-colors">
              <td className="px-4 py-3 text-gray-700">
                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-indigo-50 text-indigo-700">
                  {snap.label}
                </span>
              </td>
              <td className="px-4 py-3 text-gray-500 whitespace-nowrap">
                {formatDate(snap.createdAt)}
              </td>
              <td className="px-4 py-3 text-gray-500 whitespace-nowrap">
                {formatBytes(snap.sizeBytes)}
              </td>
              <td className="px-4 py-3">
                <Link
                  href={`/enterprise/recovery-flow?employeeId=${employeeId}&snapshotId=${snap.id}`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800 underline underline-offset-2"
                >
                  Restore this snapshot
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Loading skeleton
// ---------------------------------------------------------------------------

function LoadingSkeleton() {
  return (
    <div className="animate-pulse space-y-6">
      {/* Profile header skeleton */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-start gap-6">
          <div className="w-16 h-16 rounded-full bg-gray-200" />
          <div className="flex-1 space-y-3">
            <div className="h-6 bg-gray-200 rounded w-48" />
            <div className="h-4 bg-gray-200 rounded w-64" />
            <div className="flex gap-4">
              <div className="h-4 bg-gray-200 rounded w-28" />
              <div className="h-4 bg-gray-200 rounded w-24" />
            </div>
          </div>
        </div>
      </div>

      {/* Accordion skeleton */}
      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-14 bg-gray-100 rounded-lg" />
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Page
// ---------------------------------------------------------------------------

export default function EmployeeDetailPage() {
  const router = useRouter();

  // Support both ?id= and /[id] routing patterns
  const employeeId = (router.query.id as string) || null;

  const [employee, setEmployee] = useState<EmployeeDetail | null>(null);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [snapshotsLoading, setSnapshotsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [snapshotsError, setSnapshotsError] = useState<string | null>(null);
  const [enrolling, setEnrolling] = useState(false);
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [enrollSuccess, setEnrollSuccess] = useState(false);

  const loadEmployee = useCallback(async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchEmployeeDetail(id);
      setEmployee(data);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to load employee details.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSnapshots = useCallback(async (id: string) => {
    setSnapshotsLoading(true);
    setSnapshotsError(null);
    try {
      const data = await fetchSnapshots(id);
      setSnapshots(data);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to load snapshots.';
      setSnapshotsError(message);
    } finally {
      setSnapshotsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!router.isReady) return;
    if (!employeeId) {
      setError('No employee ID provided.');
      setLoading(false);
      return;
    }
    loadEmployee(employeeId);
    loadSnapshots(employeeId);
  }, [router.isReady, employeeId, loadEmployee, loadSnapshots]);

  const handleEnroll = async () => {
    if (!employeeId) return;
    setEnrolling(true);
    setEnrollError(null);
    setEnrollSuccess(false);
    try {
      const updated = await enrollEmployee(employeeId);
      setEmployee((prev) =>
        prev ? { ...prev, profileStatus: updated.profileStatus, enrolledAt: updated.enrolledAt } : prev
      );
      setEnrollSuccess(true);
      setTimeout(() => setEnrollSuccess(false), 4000);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to enroll employee.';
      setEnrollError(message);
    } finally {
      setEnrolling(false);
    }
  };

  // Group context elements by dimension
  const contextByDimension = employee
    ? DIMENSION_ORDER.reduce<Record<ContextElement['dimension'], ContextElement[]>>(
        (acc, dim) => {
          acc[dim] = (employee.contextInventory || []).filter(
            (el) => el.dimension === dim
          );
          return acc;
        },
        {} as Record<ContextElement['dimension'], ContextElement[]>
      )
    : null;

  const totalContextElements = employee?.contextInventory?.length ?? 0;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Top nav breadcrumb */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <nav className="flex items-center gap-2 text-sm text-gray-500">
            <Link href="/enterprise/employee-list" className="hover:text-gray-700 transition-colors">
              Employees
            </Link>
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
            <span className="text-gray-800 font-medium truncate max-w-xs">
              {employee ? employee.name : employeeId ?? 'Employee Detail'}
            </span>
          </nav>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Error state */}
        {error && !loading && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center">
            <svg
              className="w-10 h-10 text-red-400 mx-auto mb-3"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
              />
            </svg>
            <p className="text-red-700 font-medium">{error}</p>
            {employeeId && (
              <button
                type="button"
                onClick={() => loadEmployee(employeeId)}
                className="mt-3 text-sm text-red-600 underline hover:text-red-800"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {/* Loading skeleton */}
        {loading && <LoadingSkeleton />}

        {/* Main content */}
        {!loading && !error && employee && (
          <>
            {/* ----------------------------------------------------------------
                Profile Header Card
            ---------------------------------------------------------------- */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              {/* Colored top strip based on status */}
              <div
                className={`h-1.5 ${
                  employee.profileStatus === 'enrolled'
                    ? 'bg-green-400'
                    : employee.profileStatus === 'pending'
                    ? 'bg-yellow-400'
                    : 'bg-gray-300'
                }`}
              />

              <div className="p-6">
                <div className="flex flex-col sm:flex-row sm:items-start gap-5">
                  {/* Avatar */}
                  <div className="flex-shrink-0">
                    <div className="w-16 h-16 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 text-xl font-bold select-none">
                      {employee.name
                        .split(' ')
                        .map((n) => n[0])
                        .slice(0, 2)
                        .join('')
                        .toUpperCase()}
                    </div>
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-3 mb-1">
                      <h1 className="text-2xl font-bold text-gray-900 truncate">
                        {employee.name}
                      </h1>
                      <StatusBadge status={employee.profileStatus} />
                    </div>

                    <p className="text-gray-500 text-sm mb-4 truncate">{employee.email}</p>

                    <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      <div>
                        <dt className="text-xs text-gray-400 uppercase tracking-wide font-medium mb-0.5">
                          Department
                        </dt>
                        <dd className="text-sm text-gray-700 font-medium">
                          {employee.department || '—'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-gray-400 uppercase tracking-wide font-medium mb-0.5">
                          Enrolled At
                        </dt>
                        <dd className="text-sm text-gray-700">
                          {formatDate(employee.enrolledAt)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-gray-400 uppercase tracking-wide font-medium mb-0.5">
                          Last Activity
                        </dt>
                        <dd className="text-sm text-gray-700">
                          {formatDate(employee.lastActivityAt)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-gray-400 uppercase tracking-wide font-medium mb-0.5">
                          Connected Models
                        </dt>
                        <dd className="text-sm text-gray-700">
                          {employee.connectedModels && employee.connectedModels.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {employee.connectedModels.map((model) => (
                                <span
                                  key={model}
                                  className="inline-flex items-center px-1.5 py-0.5 rounded text-xs bg-gray-100 text-gray-600"
                                >
                                  {model}
                                </span>
                              ))}
                            </div>
                          ) : (
                            '—'
                          )}
                        </dd>
                      </div>
                    </dl>

                    {employee.baselineComputedAt && (
                      <p className="mt-3 text-xs text-gray-400">
                        Baseline computed:{' '}
                        <span className="text-gray-600">
                          {formatDate(employee.baselineComputedAt)}
                        </span>
                      </p>
                    )}
                  </div>

                  {/* Actions column */}
                  <div className="flex flex-col gap-3 flex-shrink-0 sm:items-end">
                    {/* Recovery link */}
                    <Link
                      href={`/enterprise/recovery-flow?employeeId=${employee.id}`}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg shadow-sm transition-colors"
                    >
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                        />
                      </svg>
                      Start Recovery
                    </Link>

                    {/* Enroll button (if not enrolled) */}
                    {employee.profileStatus !== 'enrolled' && (
                      <button
                        type="button"
                        onClick={handleEnroll}
                        disabled={enrolling}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 text-sm font-medium rounded-lg shadow-sm transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {enrolling ? (
                          <>
                            <svg
                              className="w-4 h-4 animate-spin text-gray-500"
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
                            Enrolling…
                          </>
                        ) : (
                          'Enroll Employee'
                        )}
                      </button>
                    )}

                    {/* Anomalies link */}
                    <Link
                      href={`/enterprise/anomaly-alerts?employeeId=${employee.id}`}
                      className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-700 underline underline-offset-2 transition-colors"
                    >
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                        />
                      </svg>
                      View Anomaly Alerts
                    </Link>
                  </div>
                </div>

                {/* Enroll feedback */}
                {enrollSuccess && (
                  <div className="mt-4 flex items-center gap-2 text-sm text-green-700 bg-green-50 border border-green-200 rounded-lg px-4 py-2">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                    Employee enrolled successfully.
                  </div>
                )}
                {enrollError && (
                  <div className="mt-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-2">
                    {enrollError}
                  </div>
                )}
              </div>
            </div>

            {/* ----------------------------------------------------------------
                Context Inventory Accordion
            ---------------------------------------------------------------- */}
            <section>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">Context Inventory</h2>
                  <p className="text-sm text-gray-500 mt-0.5">
                    {totalContextElements} element{totalContextElements !== 1 ? 's' : ''} captured
                    across {DIMENSION_ORDER.length} dimensions
                  </p>
                </div>
              </div>

              {totalContextElements === 0 ? (
                <div className="bg-white border border-gray-200 rounded-xl p-10 text-center">
                  <svg
                    className="w-12 h-12 text-gray-300 mx-auto mb-3"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={1}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
                    />
                  </svg>
                  <p className="text-gray-500 font-medium">No context data available</p>
                  <p className="text-gray-400 text-sm mt-1">
                    Context elements will appear here once the employee has been enrolled and
                    activity has been captured.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {contextByDimension &&
                    DIMENSION_ORDER.map((dim) => (
                      <AccordionSection
                        key={dim}
                        dimension={dim}
                        elements={contextByDimension[dim]}
                      />
                    ))}
                </div>
              )}
            </section>

            {/* ----------------------------------------------------------------
                Snapshots / Recovery Section
            ---------------------------------------------------------------- */}
            <section>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">Backup Snapshots</h2>
                  <p className="text-sm text-gray-500 mt-0.5">
                    Available point-in-time recovery snapshots for this employee.
                  </p>
                </div>
                <Link
                  href={`/enterprise/recovery-flow?employeeId=${employee.id}`}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-800 transition-colors"
                >
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                    />
                  </svg>
                  Open Recovery Wizard
                </Link>
              </div>

              <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="p-5">
                  <SnapshotsPanel
                    employeeId={employee.id}
                    snapshots={snapshots}
                    loading={snapshotsLoading}
                    error={snapshotsError}
                  />
                </div>
              </div>
            </section>

            {/* ----------------------------------------------------------------
                Quick links footer
            ---------------------------------------------------------------- */}
            <div className="flex flex-wrap gap-4 pt-2 border-t border-gray-200">
              <Link
                href="/enterprise/employee-list"
                className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 transition-colors"
              >
                <svg
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
                Back to Employee List
              </Link>

              <Link
                href="/enterprise/backup-settings"
                className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 transition-colors"
              >
                <svg
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                  />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                Backup Settings
              </Link>

              <Link
                href="/enterprise/anomaly-alerts"
                className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 transition-colors"
              >
                <svg
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                  />
                </svg>
                Anomaly Alerts
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}