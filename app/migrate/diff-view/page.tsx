"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { useEffect, useState, Suspense } from "react";
import { fetchMigrationDiff, executeMigration } from "@/lib/migrate/api";
import { DiffView } from "@/components/migrate/DiffView";
import type { MigrationDiff } from "@/types/migrate";

function DiffViewContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const sourceProfileId = searchParams.get("sourceProfileId") ?? "";
  const targetModel = searchParams.get("targetModel") ?? "";

  const [diff, setDiff] = useState<MigrationDiff | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  useEffect(() => {
    if (!sourceProfileId || !targetModel) {
      setError("Missing sourceProfileId or targetModel parameters.");
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function loadDiff() {
      try {
        setLoading(true);
        setError(null);
        const data = await fetchMigrationDiff(sourceProfileId, targetModel);
        if (!cancelled) {
          setDiff(data);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load migration diff."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadDiff();

    return () => {
      cancelled = true;
    };
  }, [sourceProfileId, targetModel]);

  async function handleConfirm() {
    if (!sourceProfileId || !targetModel) return;

    try {
      setIsConfirming(true);
      setConfirmError(null);
      const result = await executeMigration(sourceProfileId, targetModel);
      router.push(`/migrate/migration-progress/${result.migrationId}`);
    } catch (err) {
      setConfirmError(
        err instanceof Error ? err.message : "Failed to execute migration."
      );
      setIsConfirming(false);
    }
  }

  function handleCancel() {
    router.push("/migrate/select-target");
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 p-8">
        <div className="max-w-4xl mx-auto">
          <div className="mb-6">
            <div className="h-8 bg-gray-200 rounded w-48 animate-pulse mb-2" />
            <div className="h-4 bg-gray-200 rounded w-72 animate-pulse" />
          </div>

          {/* Summary bar skeleton */}
          <div className="h-12 bg-gray-200 rounded-lg animate-pulse mb-6" />

          {/* Diff sections skeleton */}
          {[1, 2, 3].map((i) => (
            <div key={i} className="mb-4">
              <div className="h-6 bg-gray-200 rounded w-32 animate-pulse mb-3" />
              {[1, 2].map((j) => (
                <div
                  key={j}
                  className="h-16 bg-gray-200 rounded-lg animate-pulse mb-2"
                />
              ))}
            </div>
          ))}

          {/* Buttons skeleton */}
          <div className="flex gap-3 mt-8">
            <div className="h-10 bg-gray-200 rounded w-40 animate-pulse" />
            <div className="h-10 bg-gray-200 rounded w-24 animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 p-8">
        <div className="max-w-4xl mx-auto">
          <div className="bg-red-50 border border-red-300 text-red-700 p-4 rounded-lg mb-6">
            <div className="flex items-center gap-2">
              <svg
                className="w-5 h-5 flex-shrink-0"
                fill="currentColor"
                viewBox="0 0 20 20"
              >
                <path
                  fillRule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                  clipRule="evenodd"
                />
              </svg>
              <span className="font-medium">Error loading diff</span>
            </div>
            <p className="mt-1 text-sm">{error}</p>
          </div>
          <button
            onClick={handleCancel}
            className="px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors text-sm font-medium"
          >
            ← Back to Model Selection
          </button>
        </div>
      </div>
    );
  }

  if (!diff) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-4xl mx-auto">
        {/* Page header */}
        <div className="mb-6">
          <button
            onClick={handleCancel}
            className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700 mb-4 transition-colors"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 19l-7-7 7-7"
              />
            </svg>
            Back to Model Selection
          </button>
          <h1 className="text-2xl font-bold text-gray-900">Migration Diff</h1>
          <p className="text-gray-500 mt-1 text-sm">
            Review the changes that will be applied when migrating your profile
            to{" "}
            <span className="font-medium text-gray-700">{targetModel}</span>.
          </p>
        </div>

        {/* Migration params info bar */}
        <div className="bg-white border border-gray-200 rounded-lg px-4 py-3 mb-6 flex flex-wrap gap-4 text-sm">
          <div className="flex items-center gap-2">
            <span className="text-gray-500">Source Profile:</span>
            <span className="font-mono text-gray-800 bg-gray-100 px-2 py-0.5 rounded text-xs">
              {sourceProfileId}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-gray-500">Target Model:</span>
            <span className="font-medium text-gray-800">{targetModel}</span>
          </div>
        </div>

        {/* Confirm error banner */}
        {confirmError && (
          <div className="bg-red-50 border border-red-300 text-red-700 p-3 rounded mb-4 flex items-start gap-2">
            <svg
              className="w-5 h-5 flex-shrink-0 mt-0.5"
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path
                fillRule="evenodd"
                d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                clipRule="evenodd"
              />
            </svg>
            <div>
              <p className="font-medium text-sm">Failed to start migration</p>
              <p className="text-sm mt-0.5">{confirmError}</p>
            </div>
          </div>
        )}

        {/* Diff view component */}
        <DiffView
          diff={diff}
          onConfirm={handleConfirm}
          onCancel={handleCancel}
          isConfirming={isConfirming}
        />
      </div>
    </div>
  );
}

export default function DiffViewPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gray-50 p-8">
          <div className="max-w-4xl mx-auto">
            <div className="mb-6">
              <div className="h-8 bg-gray-200 rounded w-48 animate-pulse mb-2" />
              <div className="h-4 bg-gray-200 rounded w-72 animate-pulse" />
            </div>
            <div className="h-12 bg-gray-200 rounded-lg animate-pulse mb-6" />
            {[1, 2, 3].map((i) => (
              <div key={i} className="mb-4">
                <div className="h-6 bg-gray-200 rounded w-32 animate-pulse mb-3" />
                {[1, 2].map((j) => (
                  <div
                    key={j}
                    className="h-16 bg-gray-200 rounded-lg animate-pulse mb-2"
                  />
                ))}
              </div>
            ))}
            <div className="flex gap-3 mt-8">
              <div className="h-10 bg-gray-200 rounded w-40 animate-pulse" />
              <div className="h-10 bg-gray-200 rounded w-24 animate-pulse" />
            </div>
          </div>
        </div>
      }
    >
      <DiffViewContent />
    </Suspense>
  );
}