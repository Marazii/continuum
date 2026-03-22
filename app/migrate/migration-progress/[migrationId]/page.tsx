"use client";

import { useEffect, useState, useRef } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import type { MigrationProgressEvent } from "@/types/migrate";
import { fetchMigrationStatus, createMigrationStatusSSE } from "@/lib/migrate/api";

const KNOWN_STEPS = [
  "Validating profile",
  "Extracting profile",
  "Packaging LMEF",
  "Injecting context",
  "Verifying injection",
];

function StepIcon({ state }: { state: "completed" | "current" | "pending" }) {
  if (state === "completed") {
    return (
      <span className="flex items-center justify-center w-7 h-7 rounded-full bg-green-100 text-green-600">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
        </svg>
      </span>
    );
  }
  if (state === "current") {
    return (
      <span className="flex items-center justify-center w-7 h-7 rounded-full bg-blue-100 text-blue-600">
        <svg
          className="w-4 h-4 animate-spin"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 3v3m6.364 1.636l-2.121 2.121M21 12h-3m-1.636 6.364l-2.121-2.121M12 21v-3m-6.364-1.636l2.121-2.121M3 12h3m1.636-6.364l2.121 2.121"
          />
        </svg>
      </span>
    );
  }
  return (
    <span className="flex items-center justify-center w-7 h-7 rounded-full bg-gray-100 text-gray-400">
      <span className="w-2 h-2 rounded-full bg-gray-300" />
    </span>
  );
}

function StatusBadge({ status }: { status: MigrationProgressEvent["status"] }) {
  const styles: Record<MigrationProgressEvent["status"], string> = {
    running: "bg-blue-100 text-blue-700 border border-blue-200",
    completed: "bg-green-100 text-green-700 border border-green-200",
    failed: "bg-red-100 text-red-700 border border-red-200",
  };
  const labels: Record<MigrationProgressEvent["status"], string> = {
    running: "Running",
    completed: "Completed",
    failed: "Failed",
  };
  return (
    <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${styles[status]}`}>
      {status === "running" && (
        <svg className="w-3 h-3 mr-1.5 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v3m6.364 1.636l-2.121 2.121M21 12h-3m-1.636 6.364l-2.121-2.121M12 21v-3m-6.364-1.636l2.121-2.121M3 12h3m1.636-6.364l2.121 2.121" />
        </svg>
      )}
      {status === "completed" && (
        <svg className="w-3 h-3 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
        </svg>
      )}
      {status === "failed" && (
        <svg className="w-3 h-3 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      )}
      {labels[status]}
    </span>
  );
}

function MigrationProgressView({
  migrationId,
  initialStatus,
}: {
  migrationId: string;
  initialStatus?: MigrationProgressEvent;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [progress, setProgress] = useState<MigrationProgressEvent | null>(initialStatus ?? null);
  const [error, setError] = useState<string | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cleanupSseRef = useRef<(() => void) | null>(null);

  const sourceProfileId = searchParams.get("sourceProfileId");
  const targetModel = searchParams.get("targetModel");

  const retryUrl =
    sourceProfileId && targetModel
      ? `/migrate/diff-view?sourceProfileId=${encodeURIComponent(sourceProfileId)}&targetModel=${encodeURIComponent(targetModel)}`
      : "/migrate/select-target";

  const stopPolling = () => {
    if (pollingRef.current !== null) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
  };

  const startPolling = () => {
    pollingRef.current = setInterval(async () => {
      try {
        const status = await fetchMigrationStatus(migrationId);
        setProgress(status);
        if (status.status === "completed" || status.status === "failed") {
          stopPolling();
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to fetch migration status";
        setError(message);
        stopPolling();
      }
    }, 2000);
  };

  useEffect(() => {
    let sseCleanup: (() => void) | null = null;
    let sseSucceeded = false;

    try {
      sseCleanup = createMigrationStatusSSE(
        migrationId,
        (event) => {
          sseSucceeded = true;
          setSseConnected(true);
          setProgress(event);
          if (event.status === "completed" || event.status === "failed") {
            if (sseCleanup) sseCleanup();
          }
        },
        (_err) => {
          if (!sseSucceeded) {
            setSseConnected(false);
            startPolling();
          }
        }
      );
      cleanupSseRef.current = sseCleanup;

      const sseTimeout = setTimeout(() => {
        if (!sseSucceeded) {
          if (sseCleanup) sseCleanup();
          startPolling();
        }
      }, 3000);

      return () => {
        clearTimeout(sseTimeout);
        if (sseCleanup) sseCleanup();
        stopPolling();
      };
    } catch {
      startPolling();
      return () => {
        stopPolling();
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [migrationId]);

  const currentStepIndex = progress
    ? KNOWN_STEPS.findIndex(
        (s) => s.toLowerCase() === progress.step.toLowerCase()
      )
    : -1;

  const effectiveStepIndex =
    currentStepIndex === -1 && progress
      ? KNOWN_STEPS.length - 1
      : currentStepIndex;

  const percentComplete = progress?.percentComplete ?? 0;
  const status = progress?.status ?? "running";

  return (
    <div className="space-y-6">
      {/* Status header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Migration Progress</h2>
          <p className="text-sm text-gray-500 mt-0.5">
            Migration ID:{" "}
            <span className="font-mono text-xs text-gray-600">{migrationId}</span>
          </p>
        </div>
        <StatusBadge status={status} />
      </div>

      {/* SSE connection indicator */}
      {sseConnected && status === "running" && (
        <div className="flex items-center gap-1.5 text-xs text-blue-600">
          <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
          Live updates connected
        </div>
      )}

      {/* Error banner */}
      {error && (
        <div className="bg-red-50 border border-red-300 text-red-700 p-3 rounded text-sm">
          {error}
        </div>
      )}

      {/* Progress bar */}
      <div>
        <div className="flex justify-between text-sm text-gray-600 mb-1.5">
          <span>{progress?.step ?? "Initializing..."}</span>
          <span className="font-medium">{percentComplete}%</span>
        </div>
        <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              status === "failed"
                ? "bg-red-500"
                : status === "completed"
                ? "bg-green-500"
                : "bg-blue-500"
            }`}
            style={{ width: `${percentComplete}%` }}
          />
        </div>
      </div>

      {/* Step list */}
      <div className="space-y-3">
        <h3 className="text-sm font-medium text-gray-700">Steps</h3>
        <ol className="space-y-2">
          {KNOWN_STEPS.map((step, idx) => {
            let stepState: "completed" | "current" | "pending";
            if (status === "completed") {
              stepState = "completed";
            } else if (status === "failed") {
              if (idx < effectiveStepIndex) stepState = "completed";
              else if (idx === effectiveStepIndex) stepState = "current";
              else stepState = "pending";
            } else {
              if (idx < effectiveStepIndex) stepState = "completed";
              else if (idx === effectiveStepIndex) stepState = "current";
              else stepState = "pending";
            }

            return (
              <li key={step} className="flex items-center gap-3">
                <StepIcon state={stepState} />
                <span
                  className={`text-sm ${
                    stepState === "pending"
                      ? "text-gray-400"
                      : stepState === "current"
                      ? "text-blue-700 font-medium"
                      : "text-gray-700"
                  }`}
                >
                  {step}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Completion state */}
      {status === "completed" && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-5 text-center space-y-3">
          <div className="flex justify-center">
            <span className="flex items-center justify-center w-12 h-12 rounded-full bg-green-100 text-green-600">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </span>
          </div>
          <div>
            <p className="text-green-800 font-semibold text-base">Migration completed successfully!</p>
            <p className="text-green-600 text-sm mt-1">
              Your profile has been migrated to the target model.
            </p>
          </div>
          <div className="flex gap-3 justify-center">
            <Link
              href="/migrate/migration-history"
              className="inline-flex items-center px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 transition-colors"
            >
              View History
            </Link>
            <Link
              href="/migrate/select-target"
              className="inline-flex items-center px-4 py-2 bg-white text-gray-700 text-sm font-medium rounded-lg border border-gray-300 hover:bg-gray-50 transition-colors"
            >
              New Migration
            </Link>
          </div>
        </div>
      )}

      {/* Failed state */}
      {status === "failed" && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-5 text-center space-y-3">
          <div className="flex justify-center">
            <span className="flex items-center justify-center w-12 h-12 rounded-full bg-red-100 text-red-600">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
              </svg>
            </span>
          </div>
          <div>
            <p className="text-red-800 font-semibold text-base">Migration failed</p>
            {progress?.errorMessage && (
              <p className="text-red-600 text-sm mt-1">{progress.errorMessage}</p>
            )}
          </div>
          <div className="flex gap-3 justify-center">
            <button
              onClick={() => router.push(retryUrl)}
              className="inline-flex items-center px-4 py-2 bg-red-600 text-white text-sm font-medium rounded-lg hover:bg-red-700 transition-colors"
            >
              Retry Migration
            </button>
            <Link
              href="/migrate/migration-history"
              className="inline-flex items-center px-4 py-2 bg-white text-gray-700 text-sm font-medium rounded-lg border border-gray-300 hover:bg-gray-50 transition-colors"
            >
              View History
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export default function MigrationProgressPage() {
  const params = useParams();
  const migrationId = Array.isArray(params.migrationId)
    ? params.migrationId[0]
    : params.migrationId;

  const [initialStatus, setInitialStatus] = useState<MigrationProgressEvent | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!migrationId) return;
    fetchMigrationStatus(migrationId)
      .then((status) => {
        setInitialStatus(status);
      })
      .catch((err) => {
        const message = err instanceof Error ? err.message : "Failed to load migration status";
        setLoadError(message);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [migrationId]);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-2xl mx-auto px-4 py-10">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-sm text-gray-500 mb-8">
          <Link href="/migrate/select-target" className="hover:text-gray-700 transition-colors">
            Migrate
          </Link>
          <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
          <span className="text-gray-700 font-medium">Migration Progress</span>
        </nav>

        {/* Card */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 md:p-8">
          {isLoading ? (
            <div className="space-y-6 animate-pulse">
              <div className="flex items-center justify-between">
                <div className="space-y-2">
                  <div className="h-5 w-40 bg-gray-200 rounded" />
                  <div className="h-3 w-60 bg-gray-100 rounded" />
                </div>
                <div className="h-7 w-20 bg-gray-200 rounded-full" />
              </div>
              <div>
                <div className="h-3 w-32 bg-gray-200 rounded mb-2" />
                <div className="h-3 w-full bg-gray-100 rounded-full" />
              </div>
              <div className="space-y-3">
                {KNOWN_STEPS.map((step) => (
                  <div key={step} className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-full bg-gray-100" />
                    <div className="h-3 w-36 bg-gray-100 rounded" />
                  </div>
                ))}
              </div>
            </div>
          ) : loadError ? (
            <div className="space-y-4">
              <div className="bg-red-50 border border-red-300 text-red-700 p-3 rounded text-sm">
                {loadError}
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => window.location.reload()}
                  className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Retry
                </button>
                <Link
                  href="/migrate/select-target"
                  className="px-4 py-2 bg-white text-gray-700 text-sm font-medium rounded-lg border border-gray-300 hover:bg-gray-50 transition-colors"
                >
                  Back to Start
                </Link>
              </div>
            </div>
          ) : (
            <MigrationProgressView
              migrationId={migrationId ?? ""}
              initialStatus={initialStatus}
            />
          )}
        </div>

        {/* Footer links */}
        <div className="mt-6 flex justify-center gap-6 text-sm text-gray-500">
          <Link
            href="/migrate/migration-history"
            className="hover:text-gray-700 transition-colors"
          >
            View all migrations
          </Link>
          <Link
            href="/migrate/select-target"
            className="hover:text-gray-700 transition-colors"
          >
            Start new migration
          </Link>
        </div>
      </div>
    </div>
  );
}