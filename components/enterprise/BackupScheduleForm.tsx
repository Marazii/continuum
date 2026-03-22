'use client';

import React, { useState, useEffect } from 'react';
import type { BackupSchedule } from '../../types/enterprise';

interface BackupScheduleFormProps {
  initialSchedule: BackupSchedule;
  onSave: (schedule: Partial<BackupSchedule>) => Promise<void>;
}

type FrequencyOption = 'hourly' | 'daily' | 'weekly' | 'monthly';

interface FormValues {
  enabled: boolean;
  frequency: FrequencyOption;
  retentionDays: number | string;
}

interface FormErrors {
  frequency?: string;
  retentionDays?: string;
}

function formatTimestamp(ts: string | null): string {
  if (!ts) return 'N/A';
  const date = new Date(ts);
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function StatusBadge({ status }: { status: BackupSchedule['lastRunStatus'] }) {
  if (!status) {
    return <span className="text-gray-400 text-sm">No runs yet</span>;
  }

  const config = {
    success: { bg: 'bg-green-100', text: 'text-green-800', label: 'Success' },
    failed: { bg: 'bg-red-100', text: 'text-red-800', label: 'Failed' },
    running: { bg: 'bg-blue-100', text: 'text-blue-800', label: 'Running' },
  };

  const { bg, text, label } = config[status];

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${bg} ${text}`}>
      {status === 'running' && (
        <svg
          className="animate-spin -ml-0.5 mr-1.5 h-3 w-3"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          />
        </svg>
      )}
      {label}
    </span>
  );
}

function Toast({
  message,
  type,
  onClose,
}: {
  message: string;
  type: 'success' | 'error';
  onClose: () => void;
}) {
  useEffect(() => {
    const timer = setTimeout(onClose, 4000);
    return () => clearTimeout(timer);
  }, [onClose]);

  const config = {
    success: {
      container: 'bg-green-50 border-green-200',
      icon: 'text-green-400',
      text: 'text-green-800',
    },
    error: {
      container: 'bg-red-50 border-red-200',
      icon: 'text-red-400',
      text: 'text-red-800',
    },
  };

  const { container, icon, text } = config[type];

  return (
    <div
      className={`fixed top-4 right-4 z-50 flex items-start gap-3 p-4 rounded-lg border shadow-lg max-w-sm ${container}`}
      role="alert"
    >
      <div className={`flex-shrink-0 ${icon}`}>
        {type === 'success' ? (
          <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
            <path
              fillRule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
              clipRule="evenodd"
            />
          </svg>
        ) : (
          <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
            <path
              fillRule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
              clipRule="evenodd"
            />
          </svg>
        )}
      </div>
      <p className={`text-sm font-medium flex-1 ${text}`}>{message}</p>
      <button
        onClick={onClose}
        className={`flex-shrink-0 ${icon} hover:opacity-70 transition-opacity`}
        aria-label="Close notification"
      >
        <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
          <path
            fillRule="evenodd"
            d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
            clipRule="evenodd"
          />
        </svg>
      </button>
    </div>
  );
}

export default function BackupScheduleForm({
  initialSchedule,
  onSave,
}: BackupScheduleFormProps) {
  const [values, setValues] = useState<FormValues>({
    enabled: initialSchedule.enabled,
    frequency: initialSchedule.frequency,
    retentionDays: initialSchedule.retentionDays,
  });

  const [errors, setErrors] = useState<FormErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  const frequencyOptions: { value: FrequencyOption; label: string }[] = [
    { value: 'hourly', label: 'Hourly' },
    { value: 'daily', label: 'Daily' },
    { value: 'weekly', label: 'Weekly' },
    { value: 'monthly', label: 'Monthly' },
  ];

  function validate(vals: FormValues): FormErrors {
    const errs: FormErrors = {};

    if (vals.enabled && !vals.frequency) {
      errs.frequency = 'Frequency is required when backups are enabled.';
    }

    const days = Number(vals.retentionDays);
    if (vals.retentionDays === '' || vals.retentionDays === null) {
      errs.retentionDays = 'Retention period is required.';
    } else if (!Number.isInteger(days) || isNaN(days)) {
      errs.retentionDays = 'Retention period must be a whole number.';
    } else if (days < 1 || days > 365) {
      errs.retentionDays = 'Retention period must be between 1 and 365 days.';
    }

    return errs;
  }

  function handleEnabledToggle() {
    setValues((prev) => ({ ...prev, enabled: !prev.enabled }));
    setIsDirty(true);
    setErrors({});
  }

  function handleFrequencyChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const val = e.target.value as FrequencyOption;
    setValues((prev) => ({ ...prev, frequency: val }));
    setIsDirty(true);
    if (errors.frequency) {
      setErrors((prev) => ({ ...prev, frequency: undefined }));
    }
  }

  function handleRetentionChange(e: React.ChangeEvent<HTMLInputElement>) {
    const raw = e.target.value;
    setValues((prev) => ({ ...prev, retentionDays: raw }));
    setIsDirty(true);
    if (errors.retentionDays) {
      setErrors((prev) => ({ ...prev, retentionDays: undefined }));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const validationErrors = validate(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    setIsSaving(true);

    try {
      const payload: Partial<BackupSchedule> = {
        enabled: values.enabled,
        frequency: values.frequency,
        retentionDays: Number(values.retentionDays),
      };

      await onSave(payload);
      setToast({ message: 'Backup schedule saved successfully.', type: 'success' });
      setIsDirty(false);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to save backup schedule. Please try again.';
      setToast({ message, type: 'error' });
    } finally {
      setIsSaving(false);
    }
  }

  const fieldsDisabled = !values.enabled;

  return (
    <>
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}

      <form onSubmit={handleSubmit} noValidate aria-label="Backup Schedule Configuration">
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          {/* Header */}
          <div className="px-6 py-5 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Backup Schedule</h2>
                <p className="mt-1 text-sm text-gray-500">
                  Configure automatic context snapshot frequency and retention policy for your organization.
                </p>
              </div>
              {/* Enable Toggle */}
              <div className="flex items-center gap-3 flex-shrink-0">
                <span className="text-sm font-medium text-gray-700">
                  {values.enabled ? 'Enabled' : 'Disabled'}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={values.enabled}
                  aria-label="Enable scheduled backups"
                  onClick={handleEnabledToggle}
                  className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 ${
                    values.enabled ? 'bg-indigo-600' : 'bg-gray-200'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                      values.enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* Form Fields */}
          <div className="px-6 py-6 space-y-6">
            {/* Frequency Select */}
            <div>
              <label
                htmlFor="frequency"
                className={`block text-sm font-medium mb-1.5 ${
                  fieldsDisabled ? 'text-gray-400' : 'text-gray-700'
                }`}
              >
                Backup Frequency
              </label>
              <select
                id="frequency"
                name="frequency"
                value={values.frequency}
                onChange={handleFrequencyChange}
                disabled={fieldsDisabled || isSaving}
                aria-invalid={!!errors.frequency}
                aria-describedby={errors.frequency ? 'frequency-error' : undefined}
                className={`block w-full rounded-lg border px-3 py-2.5 text-sm shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 ${
                  fieldsDisabled || isSaving
                    ? 'bg-gray-50 border-gray-200 text-gray-400 cursor-not-allowed'
                    : errors.frequency
                    ? 'border-red-300 bg-white text-gray-900'
                    : 'border-gray-300 bg-white text-gray-900'
                }`}
              >
                {frequencyOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {errors.frequency && (
                <p id="frequency-error" className="mt-1.5 text-sm text-red-600" role="alert">
                  {errors.frequency}
                </p>
              )}
              <p className={`mt-1.5 text-xs ${fieldsDisabled ? 'text-gray-400' : 'text-gray-500'}`}>
                How often context snapshots are automatically captured for all enrolled employees.
              </p>
            </div>

            {/* Retention Days Input */}
            <div>
              <label
                htmlFor="retentionDays"
                className={`block text-sm font-medium mb-1.5 ${
                  fieldsDisabled ? 'text-gray-400' : 'text-gray-700'
                }`}
              >
                Retention Period
              </label>
              <div className="flex items-center gap-3">
                <div className="relative">
                  <input
                    id="retentionDays"
                    name="retentionDays"
                    type="number"
                    min={1}
                    max={365}
                    step={1}
                    value={values.retentionDays}
                    onChange={handleRetentionChange}
                    disabled={fieldsDisabled || isSaving}
                    aria-invalid={!!errors.retentionDays}
                    aria-describedby={errors.retentionDays ? 'retention-error' : 'retention-hint'}
                    placeholder="30"
                    className={`block w-28 rounded-lg border px-3 py-2.5 text-sm shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 ${
                      fieldsDisabled || isSaving
                        ? 'bg-gray-50 border-gray-200 text-gray-400 cursor-not-allowed'
                        : errors.retentionDays
                        ? 'border-red-300 bg-white text-gray-900'
                        : 'border-gray-300 bg-white text-gray-900'
                    }`}
                  />
                </div>
                <span className={`text-sm ${fieldsDisabled ? 'text-gray-400' : 'text-gray-600'}`}>
                  days
                </span>
              </div>
              {errors.retentionDays ? (
                <p id="retention-error" className="mt-1.5 text-sm text-red-600" role="alert">
                  {errors.retentionDays}
                </p>
              ) : (
                <p
                  id="retention-hint"
                  className={`mt-1.5 text-xs ${fieldsDisabled ? 'text-gray-400' : 'text-gray-500'}`}
                >
                  Snapshots older than this will be automatically deleted. Range: 1–365 days.
                </p>
              )}
            </div>

            {/* Disabled state notice */}
            {!values.enabled && (
              <div className="flex items-start gap-3 rounded-lg bg-amber-50 border border-amber-200 px-4 py-3">
                <svg
                  className="h-5 w-5 text-amber-500 flex-shrink-0 mt-0.5"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path
                    fillRule="evenodd"
                    d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 5a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 5zm0 9a1 1 0 100-2 1 1 0 000 2z"
                    clipRule="evenodd"
                  />
                </svg>
                <p className="text-sm text-amber-700">
                  Scheduled backups are currently <strong>disabled</strong>. Enable the toggle above
                  to activate automatic snapshots for your organization.
                </p>
              </div>
            )}
          </div>

          {/* Status Section */}
          <div className="px-6 py-5 bg-gray-50 border-t border-gray-200">
            <h3 className="text-sm font-medium text-gray-700 mb-4">Backup Status</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-white rounded-lg border border-gray-200 px-4 py-3">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                    Last Run
                  </span>
                  <StatusBadge status={initialSchedule.lastRunStatus} />
                </div>
                <p className="text-sm font-medium text-gray-900">
                  {formatTimestamp(initialSchedule.lastRunAt)}
                </p>
              </div>

              <div className="bg-white rounded-lg border border-gray-200 px-4 py-3">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                    Next Scheduled Run
                  </span>
                  {values.enabled ? (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800">
                      Active
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600">
                      Paused
                    </span>
                  )}
                </div>
                <p className="text-sm font-medium text-gray-900">
                  {values.enabled ? formatTimestamp(initialSchedule.nextRunAt) : '—'}
                </p>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-between bg-white">
            <div>
              {isDirty && !isSaving && (
                <p className="text-xs text-amber-600 flex items-center gap-1">
                  <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                    <path
                      fillRule="evenodd"
                      d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z"
                      clipRule="evenodd"
                    />
                  </svg>
                  You have unsaved changes
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSaving}
              aria-busy={isSaving}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 ${
                isSaving
                  ? 'bg-indigo-400 cursor-not-allowed text-white'
                  : 'bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white shadow-sm'
              }`}
            >
              {isSaving && (
                <svg
                  className="animate-spin h-4 w-4 text-white"
                  xmlns="http://www.w3.org/2000/svg"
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
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
              )}
              {isSaving ? 'Saving…' : 'Save Schedule'}
            </button>
          </div>
        </div>
      </form>
    </>
  );
}