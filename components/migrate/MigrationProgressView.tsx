"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import type { MigrationProgressEvent } from "@/types/migrate";
import { createMigrationStatusSSE, fetchMigrationStatus } from "@/lib/migrate/api";

interface MigrationProgressViewProps {
  migrationId: string;
  initialStatus?: MigrationProgressEvent;
}

const KNOWN_STEPS = [
  "Validating profile",
  "Extracting profile",
  "Packaging LMEF",
  "Injecting context",
  "Verifying injection",
];

function StepIcon({ state }: { state: "completed" | "current" | "pending" | "failed" }) {
  if (state === "completed") {
    return (
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-green-100 ring-1 ring-green-500">
        <svg
          className="h-4 w-4 text-green-600"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2.5}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
        </svg>
      </span>
    );
  }

  if (state === "failed") {
    return (
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-red-100 ring-1 ring-red-500">
        <svg
          className="h-4 w-4 text-red-600"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2.5}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </span>
    );
  }

  if (state === "current") {
    return (
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-100 ring-1 ring-blue-500">
        <svg
          className="h-4 w-4 animate-spin text-blue-600"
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
            d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
          />
        </svg>
      </span>
    );
  }

  // pending
  return (
    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gray-100 ring-1 ring-gray-300">
      <span className="h-2.5 w-2.5 rounded-full bg-gray-300" />
    </span>
  );
}

function StatusBadge({ status }: { status: MigrationProgressEvent["status"] }) {
  if (status === "running") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-sm font-medium text-blue-700">
        <svg className="h-3.5 w-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
        </svg>
        Running
      </span>
    );
  }

  if (status === "completed") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-green-100 px-3 py-1 text-sm font-medium text-green-700">
        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
        </svg>
        Completed
      </span>
    );
  }

  if (status === "failed") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-sm font-medium text-red-700">
        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
        Failed
      </span>
    );
  }

  return null;
}

function getStepState(
  stepName: string,
  currentStep: string,
  status: MigrationProgressEvent["status"],
  stepIndex: number,
  currentStepIndex: number
): "completed" | "current" | "pending" | "failed" {
  if (status === "completed") {
    return "completed";
  }

  if (status === "failed") {
    if (stepIndex < currentStepIndex) return "completed";
    if (stepIndex === currentStepIndex) return "failed";
    return "pending";
  }

  // running
  if (stepIndex < currentStepIndex) return "completed";
  if (stepIndex === currentStepIndex) return "current";
  return "pending";
}

export function MigrationProgressView({
  migrationId,
  initialStatus,
}: MigrationProgressViewProps): JSX.Element {
  const router = useRouter();

  const [progressEvent, setProgressEvent] = useState<MigrationProgressEvent | null>(
    initialStatus ?? null
  );
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [sseSupported, setSseSupported] = useState(true);

  const pollingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cleanupSseRef = useRef<(() => void) | null>(null);

  const handleEvent = useCallback((event: MigrationProgressEvent) => {
    setProgressEvent(event);
    setConnectionError(null);

    if (event.status === "completed" || event.status === "failed") {
      // Stop polling / SSE once terminal state reached
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = null;
      }
      if (cleanupSseRef.current) {
        cleanupSseRef.current();
        cleanupSseRef.current = null;
      }
    }
  }, []);

  const startPolling = useCallback(() => {
    if (pollingIntervalRef.current) return;

    const poll = async () => {
      try {
        const event = await fetchMigrationStatus(migrationId);
        handleEvent(event);
        if (event.status === "completed" || event.status === "failed") {
          if (pollingIntervalRef.current) {
            clearInterval(pollingIntervalRef.current);
            pollingIntervalRef.current = null;
          }
        }
      } catch {
        // silently ignore polling errors; don't set connection error to avoid noise
      }
    };

    poll();
    pollingIntervalRef.current = setInterval(poll, 2000);
  }, [migrationId, handleEvent]);

  useEffect(() => {
    // If already in terminal state from initialStatus, don't connect
    if (
      initialStatus &&
      (initialStatus.status === "completed" || initialStatus.status === "failed")
    ) {
      return;
    }

    let usedSSE = false;

    if (typeof EventSource !== "undefined") {
      try {
        const cleanup = createMigrationStatusSSE(
          migrationId,
          (event) => {
            usedSSE = true;
            handleEvent(event);
          },
          (err) => {
            console.warn("SSE error, falling back to polling:", err);
            setSseSupported(false);
            if (cleanupSseRef.current) {
              cleanupSseRef.current();
              cleanupSseRef.current = null;
            }
            startPolling();
          }
        );
        cleanupSseRef.current = cleanup;

        // If SSE doesn't fire within 3s, fall back to polling
        const sseTimeoutId = setTimeout(() => {
          if (!usedSSE) {
            setSseSupported(false);
            if (cleanupSseRef.current) {
              cleanupSseRef.current();
              cleanupSseRef.current = null;
            }
            startPolling();
          }
        }, 3000);

        return () => {
          clearTimeout(sseTimeoutId);
          if (cleanupSseRef.current) {
            cleanupSseRef.current();
            cleanupSseRef.current = null;
          }
          if (pollingIntervalRef.current) {
            clearInterval(pollingIntervalRef.current);
            pollingIntervalRef.current = null;
          }
        };
      } catch {
        setSseSupported(false);
        startPolling();
      }
    } else {
      setSseSupported(false);
      startPolling();
    }

    return () => {
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = null;
      }
    };
  }, [migrationId, initialStatus, handleEvent, startPolling]);

  const percentComplete = progressEvent?.percentComplete ?? 0;
  const currentStep = progressEvent?.step ?? KNOWN_STEPS[0];
  const status = progressEvent?.status ?? "running";
  const errorMessage = progressEvent?.errorMessage;

  const currentStepIndex = KNOWN_STEPS.findIndex(
    (s) => s.toLowerCase() === currentStep.toLowerCase()
  );
  const resolvedCurrentStepIndex =
    currentStepIndex === -1 ? 0 : currentStepIndex;

  const handleViewHistory = () => {
    router.push("/migrate/migration-history");
  };

  const handleRetry = () => {
    router.back();
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-gray-900">Migration Progress</h2>
          <p className="mt-0.5 text-sm text-gray-500">
            Migration ID:{" "}
            <span className="font-mono text-xs text-gray-600">{migrationId}</span>
          </p>
        </div>
        <StatusBadge status={status} />
      </div>

      {/* Connection mode indicator */}
      {!sseSupported && status === "running" && (
        <div className="flex items-center gap-2 rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-700">
          <svg className="h-4 w-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          Using polling fallback — updates every 2 seconds
        </div>
      )}

      {/* Error banner */}
      {connectionError && (
        <div className="rounded bg-red-50 border border-red-300 text-red-700 p-3 text-sm">
          {connectionError}
        </div>
      )}

      {/* Progress bar card */}
      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-sm font-medium text-gray-700">
            {status === "completed"
              ? "Migration complete"
              : status === "failed"
              ? "Migration failed"
              : currentStep}
          </span>
          <span className="text-sm font-semibold text-gray-900">{percentComplete}%</span>
        </div>

        {/* Outer track */}
        <div className="h-3 w-full overflow-hidden rounded-full bg-gray-100">
          <div
            className={[
              "h-3 rounded-full transition-all duration-500",
              status === "completed"
                ? "bg-green-500"
                : status === "failed"
                ? "bg-red-500"
                : "bg-blue-500",
            ].join(" ")}
            style={{ width: `${percentComplete}%` }}
          />
        </div>
      </div>

      {/* Step list */}
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-100 px-6 py-3">
          <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">
            Steps
          </h3>
        </div>
        <ul className="divide-y divide-gray-50">
          {KNOWN_STEPS.map((step, index) => {
            const stepState = getStepState(
              step,
              currentStep,
              status,
              index,
              resolvedCurrentStepIndex
            );
            return (
              <li
                key={step}
                className={[
                  "flex items-center gap-4 px-6 py-3.5 transition-colors",
                  stepState === "current" ? "bg-blue-50" : "",
                  stepState === "pending" ? "opacity-50" : "",
                ].join(" ")}
              >
                <StepIcon state={stepState} />
                <div className="flex-1 min-w-0">
                  <span
                    className={[
                      "text-sm font-medium",
                      stepState === "completed"
                        ? "text-green-700"
                        : stepState === "current"
                        ? "text-blue-700"
                        : stepState === "failed"
                        ? "text-red-700"
                        : "text-gray-400",
                    ].join(" ")}
                  >
                    {step}
                  </span>
                </div>
                {stepState === "completed" && (
                  <span className="text-xs text-green-600 font-medium">Done</span>
                )}
                {stepState === "current" && status === "running" && (
                  <span className="text-xs text-blue-600 font-medium animate-pulse">
                    In progress…
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {/* Completion / failure state */}
      {status === "completed" && (
        <div className="rounded-xl border border-green-200 bg-green-50 p-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-green-100">
            <svg
              className="h-6 w-6 text-green-600"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h3 className="text-base font-semibold text-green-800">
            Migration completed successfully!
          </h3>
          <p className="mt-1 text-sm text-green-700">
            Your profile has been migrated to the target model.
          </p>
          <button
            type="button"
            onClick={handleViewHistory}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-green-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2 transition-colors"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            View Migration History
          </button>
        </div>
      )}

      {status === "failed" && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-100">
            <svg
              className="h-6 w-6 text-red-600"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
          <h3 className="text-base font-semibold text-red-800">Migration failed</h3>
          {errorMessage && (
            <p className="mt-1 text-sm text-red-700">{errorMessage}</p>
          )}
          {!errorMessage && (
            <p className="mt-1 text-sm text-red-700">
              An unexpected error occurred during migration.
            </p>
          )}
          <div className="mt-4 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 transition-colors"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              Retry Migration
            </button>
            <button
              type="button"
              onClick={handleViewHistory}
              className="inline-flex items-center gap-2 rounded-lg border border-red-300 bg-white px-5 py-2.5 text-sm font-semibold text-red-700 shadow-sm hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 transition-colors"
            >
              View History
            </button>
          </div>
        </div>
      )}

      {/* Running state — no extra action, just waiting */}
      {status === "running" && !progressEvent && (
        <div className="rounded-xl border border-gray-200 bg-gray-50 p-6 text-center">
          <p className="text-sm text-gray-500">Connecting to migration service…</p>
        </div>
      )}
    </div>
  );
}