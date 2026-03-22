app/pages/enterprise/backup-settings.tsx
import React, { useEffect, useState, useCallback } from 'react';
import Head from 'next/head';
import { fetchBackupSchedule, updateBackupSchedule } from '../../lib/api/enterprise';
import { BackupSchedule } from '../../types/enterprise';
import BackupScheduleForm from '../../components/enterprise/BackupScheduleForm';

type PageState = 'loading' | 'error' | 'ready';

const BackupSettingsPage: React.FC = () => {
  const [pageState, setPageState] = useState<PageState>('loading');
  const [schedule, setSchedule] = useState<BackupSchedule | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const loadSchedule = useCallback(async () => {
    setPageState('loading');
    setFetchError(null);
    try {
      const data = await fetchBackupSchedule();
      setSchedule(data);
      setPageState('ready');
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to load backup schedule.';
      setFetchError(message);
      setPageState('error');
    }
  }, []);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule]);

  const handleSave = useCallback(
    async (partial: Partial<BackupSchedule>) => {
      setSaveSuccess(false);
      setSaveError(null);
      try {
        const updated = await updateBackupSchedule(partial);
        setSchedule(updated);
        setSaveSuccess(true);
        // Auto-hide success message after 4 seconds
        setTimeout(() => setSaveSuccess(false), 4000);
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Failed to save backup schedule.';
        setSaveError(message);
        throw err; // re-throw so the form component knows the save failed
      }
    },
    []
  );

  const formatLastRunStatus = (status: BackupSchedule['lastRunStatus']): string => {
    if (!status) return 'Unknown';
    switch (status) {
      case 'success':
        return 'Success';
      case 'failed':
        return 'Failed';
      case 'running':
        return 'Running';
      default:
        return String(status);
    }
  };

  const lastRunStatusColor = (status: BackupSchedule['lastRunStatus']): string => {
    switch (status) {
      case 'success':
        return 'text-green-600 bg-green-50 border-green-200';
      case 'failed':
        return 'text-red-600 bg-red-50 border-red-200';
      case 'running':
        return 'text-blue-600 bg-blue-50 border-blue-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const formatDate = (iso: string | null): string => {
    if (!iso) return '—';
    try {
      return new Intl.DateTimeFormat('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  return (
    <>
      <Head>
        <title>Backup Settings — EnterpriseShield</title>
        <meta
          name="description"
          content="Configure backup schedules and retention policies for your organization."
        />
      </Head>

      <div className="min-h-screen bg-gray-50">
        {/* Page header */}
        <div className="bg-white border-b border-gray-200">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Backup Settings</h1>
                <p className="mt-1 text-sm text-gray-500">
                  Configure your organization's context backup schedule and snapshot retention policy.
                </p>
              </div>
              <div className="flex items-center space-x-2">
                <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">
                  <svg
                    className="mr-1.5 h-3 w-3"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                    aria-hidden="true"
                  >
                    <path
                      fillRule="evenodd"
                      d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z"
                      clipRule="evenodd"
                    />
                  </svg>
                  Enterprise Admin
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* Global save success toast */}
          {saveSuccess && (
            <div
              className="mb-6 flex items-center p-4 rounded-lg bg-green-50 border border-green-200 text-green-800 shadow-sm"
              role="alert"
              aria-live="polite"
            >
              <svg
                className="h-5 w-5 mr-3 flex-shrink-0 text-green-500"
                fill="currentColor"
                viewBox="0 0 20 20"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                  clipRule="evenodd"
                />
              </svg>
              <span className="font-medium">Backup schedule saved successfully.</span>
            </div>
          )}

          {/* Global save error banner */}
          {saveError && (
            <div
              className="mb-6 flex items-start p-4 rounded-lg bg-red-50 border border-red-200 text-red-800 shadow-sm"
              role="alert"
              aria-live="assertive"
            >
              <svg
                className="h-5 w-5 mr-3 flex-shrink-0 text-red-500 mt-0.5"
                fill="currentColor"
                viewBox="0 0 20 20"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                  clipRule="evenodd"
                />
              </svg>
              <div>
                <p className="font-medium">Failed to save backup schedule</p>
                <p className="mt-1 text-sm text-red-700">{saveError}</p>
              </div>
              <button
                onClick={() => setSaveError(null)}
                className="ml-auto pl-4 text-red-400 hover:text-red-600 transition-colors"
                aria-label="Dismiss error"
              >
                <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                  <path
                    fillRule="evenodd"
                    d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                    clipRule="evenodd"
                  />
                </svg>
              </button>
            </div>
          )}

          {/* Loading state */}
          {pageState === 'loading' && (
            <div className="space-y-6">
              {/* Status card skeleton */}
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 animate-pulse">
                <div className="h-5 bg-gray-200 rounded w-40 mb-4" />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="bg-gray-50 rounded-lg p-4">
                      <div className="h-3 bg-gray-200 rounded w-24 mb-2" />
                      <div className="h-5 bg-gray-200 rounded w-32" />
                    </div>
                  ))}
                </div>
              </div>
              {/* Form skeleton */}
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 animate-pulse space-y-6">
                <div className="h-5 bg-gray-200 rounded w-48" />
                <div className="space-y-4">
                  {[1, 2, 3].map((i) => (
                    <div key={i}>
                      <div className="h-3 bg-gray-200 rounded w-32 mb-2" />
                      <div className="h-10 bg-gray-200 rounded w-full" />
                    </div>
                  ))}
                </div>
                <div className="h-10 bg-gray-200 rounded w-28" />
              </div>
            </div>
          )}

          {/* Error state */}
          {pageState === 'error' && (
            <div className="bg-white rounded-xl border border-red-200 shadow-sm p-8 text-center">
              <div className="flex justify-center mb-4">
                <div className="h-14 w-14 rounded-full bg-red-50 flex items-center justify-center">
                  <svg
                    className="h-7 w-7 text-red-500"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.072 16.5c-.77.833.192 2.5 1.732 2.5z"
                    />
                  </svg>
                </div>
              </div>
              <h2 className="text-lg font-semibold text-gray-900 mb-2">
                Failed to load backup settings
              </h2>
              <p className="text-sm text-gray-500 mb-6 max-w-md mx-auto">{fetchError}</p>
              <button
                onClick={loadSchedule}
                className="inline-flex items-center px-5 py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 transition-colors"
              >
                <svg
                  className="mr-2 h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                  />
                </svg>
                Retry
              </button>
            </div>
          )}

          {/* Ready state */}
          {pageState === 'ready' && schedule !== null && (
            <div className="space-y-6">
              {/* Current Status Card */}
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-gray-900">Current Backup Status</h2>
                  {schedule.enabled ? (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700">
                      <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-green-500 inline-block" />
                      Scheduled backups enabled
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600">
                      <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-gray-400 inline-block" />
                      Scheduled backups disabled
                    </span>
                  )}
                </div>
                <div className="px-6 py-5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {/* Last run */}
                    <div className="bg-gray-50 rounded-lg p-4">
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                        Last Backup
                      </p>
                      <p className="text-sm font-semibold text-gray-900">
                        {formatDate(schedule.lastRunAt)}
                      </p>
                      {schedule.lastRunStatus && (
                        <span
                          className={`mt-2 inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${lastRunStatusColor(
                            schedule.lastRunStatus
                          )}`}
                        >
                          {formatLastRunStatus(schedule.lastRunStatus)}
                        </span>
                      )}
                    </div>
                    {/* Next run */}
                    <div className="bg-gray-50 rounded-lg p-4">
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                        Next Scheduled Backup
                      </p>
                      <p className="text-sm font-semibold text-gray-900">
                        {schedule.enabled ? formatDate(schedule.nextRunAt) : '—'}
                      </p>
                      {!schedule.enabled && (
                        <p className="mt-1 text-xs text-gray-400">Enable scheduling to see next run</p>
                      )}
                    </div>
                    {/* Frequency & retention */}
                    <div className="bg-gray-50 rounded-lg p-4">
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                        Schedule
                      </p>
                      <p className="text-sm font-semibold text-gray-900 capitalize">
                        {schedule.frequency}
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        Retain for {schedule.retentionDays} day
                        {schedule.retentionDays !== 1 ? 's' : ''}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Backup Schedule Form */}
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-100">
                  <h2 className="text-base font-semibold text-gray-900">Configure Schedule</h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Set how often context snapshots are created and how long they're retained.
                  </p>
                </div>
                <div className="px-6 py-6">
                  <BackupScheduleForm
                    initialSchedule={schedule}
                    onSave={handleSave}
                  />
                </div>
              </div>

              {/* Info section */}
              <div className="bg-indigo-50 rounded-xl border border-indigo-100 p-5">
                <div className="flex items-start space-x-3">
                  <div className="flex-shrink-0 mt-0.5">
                    <svg
                      className="h-5 w-5 text-indigo-500"
                      fill="currentColor"
                      viewBox="0 0 20 20"
                      aria-hidden="true"
                    >
                      <path
                        fillRule="evenodd"
                        d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z"
                        clipRule="evenodd"
                      />
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-indigo-800">About context backups</h3>
                    <p className="mt-1 text-sm text-indigo-700">
                      Context snapshots capture each enrolled employee's full LMEF profile at a point
                      in time, including factual profiles, reasoning style, communication patterns, and
                      knowledge graph entries. Snapshots can be used to restore an employee's context
                      state via the{' '}
                      <a
                        href="/enterprise/recovery-flow"
                        className="underline underline-offset-2 hover:text-indigo-900 font-medium transition-colors"
                      >
                        Recovery Flow
                      </a>
                      .
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default BackupSettingsPage;