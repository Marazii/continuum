"use client";

import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import ScoreGauge from "./ScoreGauge";
import CategoryBreakdownChart from "./CategoryBreakdownChart";
import RecommendationList from "./RecommendationList";
import type { PrivacyScoreResult } from "../types/privacy";

interface PrivacyScoreWidgetProps {
  className?: string;
}

async function fetchPrivacyScore(): Promise<PrivacyScoreResult> {
  const res = await fetch("/api/privacy-score", {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
  });

  if (!res.ok) {
    const errorText = await res.text().catch(() => "Unknown error");
    throw new Error(`Failed to fetch privacy score: ${res.status} ${errorText}`);
  }

  return res.json() as Promise<PrivacyScoreResult>;
}

function LoadingSkeleton(): JSX.Element {
  return (
    <div className="animate-pulse space-y-6" aria-label="Loading privacy score">
      {/* Score gauge skeleton */}
      <div className="flex flex-col items-center gap-3">
        <div className="w-48 h-48 rounded-full bg-gray-200 dark:bg-gray-700" />
        <div className="h-4 w-32 rounded bg-gray-200 dark:bg-gray-700" />
        <div className="h-3 w-48 rounded bg-gray-200 dark:bg-gray-700" />
      </div>

      {/* Category breakdown skeleton */}
      <div className="space-y-2">
        <div className="h-4 w-40 rounded bg-gray-200 dark:bg-gray-700" />
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-8 rounded bg-gray-200 dark:bg-gray-700" />
        ))}
      </div>

      {/* Recommendations skeleton */}
      <div className="space-y-2">
        <div className="h-4 w-48 rounded bg-gray-200 dark:bg-gray-700" />
        {[1, 2].map((i) => (
          <div key={i} className="h-16 rounded bg-gray-200 dark:bg-gray-700" />
        ))}
      </div>
    </div>
  );
}

function ErrorState({
  error,
  onRetry,
}: {
  error: Error;
  onRetry: () => void;
}): JSX.Element {
  return (
    <div
      className="flex flex-col items-center justify-center gap-4 py-12 text-center"
      role="alert"
      aria-live="assertive"
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/30">
        <svg
          className="h-6 w-6 text-red-600 dark:text-red-400"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
          />
        </svg>
      </div>
      <div>
        <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
          Failed to load privacy score
        </p>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
          {error.message}
        </p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 transition-colors"
        aria-label="Retry loading privacy score"
      >
        <svg
          className="h-4 w-4"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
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
  );
}

export default function PrivacyScoreWidget({
  className = "",
}: PrivacyScoreWidgetProps): JSX.Element {
  const queryClient = useQueryClient();

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<PrivacyScoreResult, Error>({
    queryKey: ["privacy-score"],
    queryFn: fetchPrivacyScore,
    staleTime: 1000 * 60 * 5, // 5 minutes
    retry: 2,
  });

  // Listen for context-updated custom event to re-fetch the privacy score
  useEffect(() => {
    function handleContextUpdated(): void {
      queryClient.invalidateQueries({ queryKey: ["privacy-score"] });
    }

    window.addEventListener("context-updated", handleContextUpdated);

    return () => {
      window.removeEventListener("context-updated", handleContextUpdated);
    };
  }, [queryClient]);

  function handleRefresh(): void {
    queryClient.invalidateQueries({ queryKey: ["privacy-score"] });
  }

  function handleRetry(): void {
    refetch();
  }

  return (
    <div
      className={`rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900 ${className}`}
    >
      {/* Widget header */}
      <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4 dark:border-gray-700">
        <div className="flex items-center gap-2">
          <svg
            className="h-5 w-5 text-indigo-600 dark:text-indigo-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
            />
          </svg>
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
            Privacy Score
          </h2>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 transition-colors dark:border-gray-600 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          aria-label="Refresh privacy score"
        >
          <svg
            className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>
          Refresh
        </button>
      </div>

      {/* Widget body */}
      <div className="px-6 py-6">
        {isLoading && <LoadingSkeleton />}

        {isError && error && (
          <ErrorState error={error} onRetry={handleRetry} />
        )}

        {!isLoading && !isError && data && (
          <div className="space-y-8">
            {/* Score Gauge */}
            <section aria-labelledby="score-gauge-heading">
              <h3 id="score-gauge-heading" className="sr-only">
                Exposure Score Gauge
              </h3>
              <ScoreGauge score={data.score} computedAt={data.computed_at} />
            </section>

            {/* Category Breakdown Chart */}
            <section aria-labelledby="category-breakdown-heading">
              <h3
                id="category-breakdown-heading"
                className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400"
              >
                Category Breakdown
              </h3>
              <CategoryBreakdownChart breakdown={data.category_breakdown} />
            </section>

            {/* Recommendations */}
            <section aria-labelledby="recommendations-heading">
              <h3
                id="recommendations-heading"
                className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400"
              >
                Recommendations
              </h3>
              <RecommendationList recommendations={data.recommendations} />
            </section>
          </div>
        )}
      </div>
    </div>
  );
}