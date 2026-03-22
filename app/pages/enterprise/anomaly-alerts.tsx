app/pages/enterprise/anomaly-alerts.tsx
import React, { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import { fetchAnomalyAlerts, dismissAlert } from '../../lib/api/enterprise';
import AnomalyAlertCard from '../../components/enterprise/AnomalyAlertCard';
import type { AnomalyAlert } from '../../types/enterprise';

type TabStatus = 'active' | 'dismissed';

const PAGE_SIZE = 10;

export default function AnomalyAlertsPage() {
  const [activeTab, setActiveTab] = useState<TabStatus>('active');
  const [alerts, setAlerts] = useState<AnomalyAlert[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dismissingIds, setDismissingIds] = useState<Set<string>>(new Set());

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const loadAlerts = useCallback(
    async (status: TabStatus, currentPage: number) => {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchAnomalyAlerts({
          page: currentPage,
          pageSize: PAGE_SIZE,
          status,
        });
        setAlerts(data.alerts);
        setTotal(data.total);
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Failed to load anomaly alerts.';
        setError(message);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    loadAlerts(activeTab, page);
  }, [activeTab, page, loadAlerts]);

  const handleTabChange = (tab: TabStatus) => {
    if (tab === activeTab) return;
    setActiveTab(tab);
    setPage(1);
    setAlerts([]);
    setTotal(0);
  };

  const handleDismiss = async (alertId: string) => {
    setDismissingIds((prev) => new Set(prev).add(alertId));
    try {
      await dismissAlert(alertId);
      // After dismissing, refresh the list. If we're on the active tab, remove it;
      // otherwise just reload.
      if (activeTab === 'active') {
        setAlerts((prev) => prev.filter((a) => a.id !== alertId));
        setTotal((prev) => Math.max(0, prev - 1));
      } else {
        await loadAlerts(activeTab, page);
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to dismiss alert.';
      setError(message);
    } finally {
      setDismissingIds((prev) => {
        const next = new Set(prev);
        next.delete(alertId);
        return next;
      });
    }
  };

  const handlePrevPage = () => {
    if (page > 1) setPage((p) => p - 1);
  };

  const handleNextPage = () => {
    if (page < totalPages) setPage((p) => p + 1);
  };

  return (
    <>
      <Head>
        <title>Anomaly Alerts — EnterpriseShield</title>
      </Head>

      <div className="min-h-screen bg-gray-50">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* Page Header */}
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-gray-900">Anomaly Alerts</h1>
            <p className="mt-1 text-sm text-gray-500">
              Monitor and manage detected anomalies across your organization's AI
              usage.
            </p>
          </div>

          {/* Tab Toggle */}
          <div className="flex space-x-1 bg-white border border-gray-200 rounded-lg p-1 w-fit mb-6 shadow-sm">
            <button
              onClick={() => handleTabChange('active')}
              className={`px-5 py-2 text-sm font-medium rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1 ${
                activeTab === 'active'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
              }`}
            >
              Active
              {activeTab === 'active' && total > 0 && (
                <span className="ml-2 inline-flex items-center justify-center px-2 py-0.5 text-xs font-semibold rounded-full bg-indigo-500 text-white">
                  {total}
                </span>
              )}
            </button>
            <button
              onClick={() => handleTabChange('dismissed')}
              className={`px-5 py-2 text-sm font-medium rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1 ${
                activeTab === 'dismissed'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
              }`}
            >
              Dismissed
              {activeTab === 'dismissed' && total > 0 && (
                <span className="ml-2 inline-flex items-center justify-center px-2 py-0.5 text-xs font-semibold rounded-full bg-indigo-500 text-white">
                  {total}
                </span>
              )}
            </button>
          </div>

          {/* Error Banner */}
          {error && (
            <div className="mb-4 flex items-start gap-3 rounded-md bg-red-50 border border-red-200 px-4 py-3">
              <svg
                className="h-5 w-5 text-red-500 flex-shrink-0 mt-0.5"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path
                  fillRule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                  clipRule="evenodd"
                />
              </svg>
              <div className="flex-1">
                <p className="text-sm text-red-700">{error}</p>
              </div>
              <button
                onClick={() => setError(null)}
                className="text-red-400 hover:text-red-600 focus:outline-none"
              >
                <svg
                  className="h-4 w-4"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path
                    fillRule="evenodd"
                    d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                    clipRule="evenodd"
                  />
                </svg>
              </button>
            </div>
          )}

          {/* Content */}
          {loading ? (
            <LoadingSkeleton />
          ) : alerts.length === 0 ? (
            <EmptyState status={activeTab} />
          ) : (
            <div className="space-y-4">
              {alerts.map((alert) => (
                <AnomalyAlertCard
                  key={alert.id}
                  alert={alert}
                  onDismiss={handleDismiss}
                />
              ))}
            </div>
          )}

          {/* Pagination */}
          {!loading && alerts.length > 0 && (
            <div className="mt-6 flex items-center justify-between">
              <p className="text-sm text-gray-600">
                Showing{' '}
                <span className="font-medium">
                  {(page - 1) * PAGE_SIZE + 1}
                </span>{' '}
                –{' '}
                <span className="font-medium">
                  {Math.min(page * PAGE_SIZE, total)}
                </span>{' '}
                of <span className="font-medium">{total}</span> alerts
              </p>
              <div className="flex items-center gap-2">
                <button
                  onClick={handlePrevPage}
                  disabled={page <= 1}
                  className="inline-flex items-center px-3 py-1.5 text-sm font-medium rounded-md border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <svg
                    className="h-4 w-4 mr-1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path
                      fillRule="evenodd"
                      d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z"
                      clipRule="evenodd"
                    />
                  </svg>
                  Previous
                </button>
                <span className="px-3 py-1.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md">
                  Page {page} of {totalPages}
                </span>
                <button
                  onClick={handleNextPage}
                  disabled={page >= totalPages}
                  className="inline-flex items-center px-3 py-1.5 text-sm font-medium rounded-md border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  Next
                  <svg
                    className="h-4 w-4 ml-1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path
                      fillRule="evenodd"
                      d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z"
                      clipRule="evenodd"
                    />
                  </svg>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Loading Skeleton
// ---------------------------------------------------------------------------

function LoadingSkeleton() {
  return (
    <div className="space-y-4" aria-label="Loading alerts">
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className="bg-white rounded-lg border border-gray-200 shadow-sm p-5 animate-pulse"
        >
          <div className="flex items-start justify-between mb-3">
            <div className="flex items-center gap-3">
              <div className="h-4 w-32 bg-gray-200 rounded" />
              <div className="h-5 w-24 bg-gray-200 rounded-full" />
            </div>
            <div className="h-4 w-20 bg-gray-200 rounded" />
          </div>
          <div className="h-3 w-full bg-gray-200 rounded mb-2" />
          <div className="h-3 w-3/4 bg-gray-200 rounded mb-4" />
          <div className="h-3 w-full bg-gray-200 rounded" />
          <div className="mt-4 flex justify-between items-center">
            <div className="h-4 w-28 bg-gray-200 rounded" />
            <div className="h-8 w-20 bg-gray-200 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Empty State
// ---------------------------------------------------------------------------

interface EmptyStateProps {
  status: TabStatus;
}

function EmptyState({ status }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gray-100">
        {status === 'active' ? (
          <svg
            className="h-8 w-8 text-gray-400"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
        ) : (
          <svg
            className="h-8 w-8 text-gray-400"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M5 13l4 4L19 7"
            />
          </svg>
        )}
      </div>
      <h3 className="text-base font-semibold text-gray-900 mb-1">
        {status === 'active'
          ? 'No active alerts'
          : 'No dismissed alerts'}
      </h3>
      <p className="text-sm text-gray-500 max-w-xs">
        {status === 'active'
          ? "Great news — there are no active anomaly alerts for your organization right now."
          : "You haven't dismissed any anomaly alerts yet."}
      </p>
    </div>
  );
}