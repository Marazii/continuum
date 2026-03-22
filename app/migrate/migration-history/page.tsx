"use client";

import { useState, useEffect, useCallback } from "react";
import { fetchMigrationHistory } from "@/lib/migrate/api";
import { MigrationHistoryTable } from "@/components/migrate/MigrationHistoryTable";
import type { MigrationRecord } from "@/types/migrate";

type SortField = keyof MigrationRecord;
type SortDirection = "asc" | "desc";

export default function MigrationHistoryPage() {
  const [records, setRecords] = useState<MigrationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sortField, setSortField] = useState<SortField>("createdAt");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");

  const loadHistory = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchMigrationHistory();
      setRecords(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load migration history. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleSort = useCallback(
    (field: SortField) => {
      setSortField((prev) => {
        if (prev === field) {
          setSortDirection((d) => (d === "asc" ? "desc" : "asc"));
          return prev;
        }
        setSortDirection("desc");
        return field;
      });
    },
    []
  );

  const sortedRecords = [...records].sort((a, b) => {
    const aVal = a[sortField];
    const bVal = b[sortField];

    if (aVal === null || aVal === undefined) return sortDirection === "asc" ? -1 : 1;
    if (bVal === null || bVal === undefined) return sortDirection === "asc" ? 1 : -1;

    let comparison = 0;
    if (typeof aVal === "string" && typeof bVal === "string") {
      comparison = aVal.localeCompare(bVal);
    } else if (typeof aVal === "number" && typeof bVal === "number") {
      comparison = aVal - bVal;
    } else {
      comparison = String(aVal).localeCompare(String(bVal));
    }

    return sortDirection === "asc" ? comparison : -comparison;
  });

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {/* Page Header */}
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Migration History</h1>
            <p className="mt-1 text-sm text-gray-500">
              View and track all past and ongoing model migrations.
            </p>
          </div>
          <a
            href="/migrate/select-target"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-colors"
          >
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={2}
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            New Migration
          </a>
        </div>

        {/* Error Banner */}
        {error && (
          <div className="mb-6 flex items-start gap-3 rounded-lg border border-red-300 bg-red-50 p-4 text-red-700">
            <svg
              className="mt-0.5 h-5 w-5 flex-shrink-0 text-red-500"
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path
                fillRule="evenodd"
                d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.28 7.22a.75.75 0 00-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 101.06 1.06L10 11.06l1.72 1.72a.75.75 0 101.06-1.06L11.06 10l1.72-1.72a.75.75 0 00-1.06-1.06L10 8.94 8.28 7.22z"
                clipRule="evenodd"
              />
            </svg>
            <div className="flex-1">
              <p className="font-medium">Error loading migration history</p>
              <p className="mt-0.5 text-sm">{error}</p>
            </div>
            <button
              onClick={loadHistory}
              className="ml-auto flex-shrink-0 rounded bg-red-100 px-3 py-1 text-sm font-medium text-red-700 hover:bg-red-200 transition-colors"
            >
              Retry
            </button>
          </div>
        )}

        {/* Loading Skeleton */}
        {loading && (
          <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
            {/* Table Header Skeleton */}
            <div className="border-b border-gray-200 bg-gray-50 px-6 py-3">
              <div className="flex gap-4">
                {[160, 140, 100, 120, 120, 120, 80].map((w, i) => (
                  <div
                    key={i}
                    className="h-4 rounded bg-gray-200 animate-pulse"
                    style={{ width: w }}
                  />
                ))}
              </div>
            </div>
            {/* Row Skeletons */}
            {Array.from({ length: 5 }).map((_, rowIdx) => (
              <div
                key={rowIdx}
                className="flex items-center gap-4 border-b border-gray-100 px-6 py-4 last:border-0"
              >
                {[160, 140, 80, 100, 120, 120, 80].map((w, colIdx) => (
                  <div
                    key={colIdx}
                    className="h-4 rounded bg-gray-100 animate-pulse"
                    style={{ width: w, animationDelay: `${rowIdx * 60 + colIdx * 20}ms` }}
                  />
                ))}
              </div>
            ))}
          </div>
        )}

        {/* Migration History Table */}
        {!loading && !error && (
          <>
            {/* Summary Stats */}
            {records.length > 0 && (
              <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
                <StatCard
                  label="Total Migrations"
                  value={records.length}
                  color="text-gray-900"
                />
                <StatCard
                  label="Completed"
                  value={records.filter((r) => r.status === "completed").length}
                  color="text-green-600"
                />
                <StatCard
                  label="Failed"
                  value={records.filter((r) => r.status === "failed").length}
                  color="text-red-600"
                />
                <StatCard
                  label="In Progress"
                  value={
                    records.filter(
                      (r) => r.status === "running" || r.status === "pending"
                    ).length
                  }
                  color="text-blue-600"
                />
              </div>
            )}

            <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
              <MigrationHistoryTable
                records={sortedRecords}
                onSort={handleSort}
                sortField={sortField}
                sortDirection={sortDirection}
              />
            </div>

            {/* Pagination placeholder — future enhancement */}
            {records.length > 0 && (
              <div className="mt-4 flex items-center justify-between text-sm text-gray-500">
                <p>
                  Showing{" "}
                  <span className="font-medium text-gray-700">{records.length}</span>{" "}
                  migration{records.length !== 1 ? "s" : ""}
                </p>
                <button
                  onClick={loadHistory}
                  className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors"
                >
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={2}
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99"
                    />
                  </svg>
                  Refresh
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

interface StatCardProps {
  label: string;
  value: number;
  color: string;
}

function StatCard({ label, value, color }: StatCardProps) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white px-4 py-3 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${color}`}>{value}</p>
    </div>
  );
}