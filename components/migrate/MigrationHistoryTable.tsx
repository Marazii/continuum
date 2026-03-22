"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { MigrationRecord } from "@/types/migrate";

interface MigrationHistoryTableProps {
  records: MigrationRecord[];
  onSort?: (field: keyof MigrationRecord) => void;
  sortField?: keyof MigrationRecord;
  sortDirection?: "asc" | "desc";
}

type SortableField = keyof MigrationRecord;

function StatusBadge({ status }: { status: MigrationRecord["status"] }) {
  switch (status) {
    case "pending":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-600 border border-gray-200">
          <span className="w-1.5 h-1.5 rounded-full bg-gray-400 inline-block" />
          Pending
        </span>
      );
    case "running":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
          <svg
            className="w-3 h-3 animate-spin"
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
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
            />
          </svg>
          Running
        </span>
      );
    case "completed":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-green-50 text-green-700 border border-green-200">
          <svg
            className="w-3 h-3"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
              clipRule="evenodd"
            />
          </svg>
          Completed
        </span>
      );
    case "failed":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-red-50 text-red-700 border border-red-200">
          <svg
            className="w-3 h-3"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
              clipRule="evenodd"
            />
          </svg>
          Failed
        </span>
      );
    default:
      return null;
  }
}

function SuccessRateBar({ rate }: { rate: number | null }) {
  if (rate === null) {
    return <span className="text-gray-400 text-sm">—</span>;
  }

  const clampedRate = Math.min(100, Math.max(0, rate));
  const color =
    clampedRate >= 80
      ? "bg-green-500"
      : clampedRate >= 50
      ? "bg-amber-500"
      : "bg-red-500";

  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 min-w-[60px] bg-gray-100 rounded-full h-1.5 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${color}`}
          style={{ width: `${clampedRate}%` }}
          role="progressbar"
          aria-valuenow={clampedRate}
          aria-valuemin={0}
          aria-valuemax={100}
        />
      </div>
      <span className="text-xs font-medium text-gray-600 tabular-nums w-8 text-right">
        {clampedRate}%
      </span>
    </div>
  );
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "MMM d, yyyy HH:mm");
  } catch {
    return "Invalid date";
  }
}

function SortIcon({
  field,
  sortField,
  sortDirection,
}: {
  field: SortableField;
  sortField?: SortableField;
  sortDirection?: "asc" | "desc";
}) {
  const isActive = field === sortField;

  if (!isActive) {
    return (
      <svg
        className="w-4 h-4 text-gray-300 ml-1 flex-shrink-0"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
      >
        <path
          fillRule="evenodd"
          d="M10 3a1 1 0 01.707.293l4 4a1 1 0 01-1.414 1.414L10 5.414 6.707 8.707a1 1 0 01-1.414-1.414l4-4A1 1 0 0110 3zM10 17a1 1 0 01-.707-.293l-4-4a1 1 0 011.414-1.414L10 14.586l3.293-3.293a1 1 0 011.414 1.414l-4 4A1 1 0 0110 17z"
          clipRule="evenodd"
        />
      </svg>
    );
  }

  if (sortDirection === "asc") {
    return (
      <svg
        className="w-4 h-4 text-blue-500 ml-1 flex-shrink-0"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
      >
        <path
          fillRule="evenodd"
          d="M14.707 12.707a1 1 0 01-1.414 0L10 9.414l-3.293 3.293a1 1 0 01-1.414-1.414l4-4a1 1 0 011.414 0l4 4a1 1 0 010 1.414z"
          clipRule="evenodd"
        />
      </svg>
    );
  }

  return (
    <svg
      className="w-4 h-4 text-blue-500 ml-1 flex-shrink-0"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"
        clipRule="evenodd"
      />
    </svg>
  );
}

export function MigrationHistoryTable({
  records,
  onSort,
  sortField,
  sortDirection,
}: MigrationHistoryTableProps): JSX.Element {
  const [internalSortField, setInternalSortField] =
    useState<SortableField>("createdAt");
  const [internalSortDirection, setInternalSortDirection] = useState<
    "asc" | "desc"
  >("desc");

  const activeSortField = sortField ?? internalSortField;
  const activeSortDirection = sortDirection ?? internalSortDirection;

  const handleSort = (field: SortableField) => {
    if (onSort) {
      onSort(field);
    } else {
      if (internalSortField === field) {
        setInternalSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
      } else {
        setInternalSortField(field);
        setInternalSortDirection("desc");
      }
    }
  };

  const sortedRecords = useMemo(() => {
    if (onSort) {
      return records;
    }

    return [...records].sort((a, b) => {
      const aVal = a[internalSortField];
      const bVal = b[internalSortField];

      if (aVal === null || aVal === undefined) return 1;
      if (bVal === null || bVal === undefined) return -1;

      let comparison = 0;

      if (typeof aVal === "string" && typeof bVal === "string") {
        comparison = aVal.localeCompare(bVal);
      } else if (typeof aVal === "number" && typeof bVal === "number") {
        comparison = aVal - bVal;
      } else {
        comparison = String(aVal).localeCompare(String(bVal));
      }

      return internalSortDirection === "asc" ? comparison : -comparison;
    });
  }, [records, internalSortField, internalSortDirection, onSort]);

  if (records.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
        <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mb-4">
          <svg
            className="w-8 h-8 text-gray-400"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
            />
          </svg>
        </div>
        <p className="text-gray-900 font-medium text-base mb-1">
          No migrations yet.
        </p>
        <p className="text-gray-500 text-sm">
          Start your first migration.
        </p>
        <Link
          href="/migrate/select-target"
          className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
        >
          <svg
            className="w-4 h-4"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z"
              clipRule="evenodd"
            />
          </svg>
          New Migration
        </Link>
      </div>
    );
  }

  const columns: Array<{
    label: string;
    field?: SortableField;
    sortable: boolean;
    className: string;
  }> = [
    {
      label: "Source Model",
      field: "sourceModel",
      sortable: false,
      className: "w-36",
    },
    {
      label: "Target Model",
      field: "targetModel",
      sortable: false,
      className: "w-36",
    },
    {
      label: "Status",
      field: "status",
      sortable: false,
      className: "w-32",
    },
    {
      label: "Success Rate",
      field: "successRate",
      sortable: false,
      className: "w-36",
    },
    {
      label: "Started",
      field: "createdAt",
      sortable: true,
      className: "w-40",
    },
    {
      label: "Completed",
      field: "completedAt",
      sortable: false,
      className: "w-40",
    },
    {
      label: "Actions",
      field: undefined,
      sortable: false,
      className: "w-28",
    },
  ];

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 shadow-sm">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.label}
                  scope="col"
                  className={`px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider ${col.className} ${
                    col.sortable
                      ? "cursor-pointer select-none hover:bg-gray-100 transition-colors"
                      : ""
                  }`}
                  onClick={
                    col.sortable && col.field
                      ? () => handleSort(col.field!)
                      : undefined
                  }
                  aria-sort={
                    col.sortable && col.field
                      ? activeSortField === col.field
                        ? activeSortDirection === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                      : undefined
                  }
                >
                  <span className="inline-flex items-center">
                    {col.label}
                    {col.sortable && col.field && (
                      <SortIcon
                        field={col.field}
                        sortField={activeSortField}
                        sortDirection={activeSortDirection}
                      />
                    )}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-100">
            {sortedRecords.map((record, index) => (
              <tr
                key={record.id}
                className={`transition-colors hover:bg-gray-50 ${
                  index % 2 === 0 ? "bg-white" : "bg-gray-50/30"
                }`}
              >
                {/* Source Model */}
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
                      style={{
                        backgroundColor: stringToColor(record.sourceModel),
                      }}
                      aria-hidden="true"
                    >
                      {record.sourceModel.charAt(0).toUpperCase()}
                    </span>
                    <span className="text-sm font-medium text-gray-900 truncate max-w-[100px]">
                      {record.sourceModel}
                    </span>
                  </div>
                </td>

                {/* Target Model */}
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
                      style={{
                        backgroundColor: stringToColor(record.targetModel),
                      }}
                      aria-hidden="true"
                    >
                      {record.targetModel.charAt(0).toUpperCase()}
                    </span>
                    <span className="text-sm font-medium text-gray-900 truncate max-w-[100px]">
                      {record.targetModel}
                    </span>
                  </div>
                </td>

                {/* Status */}
                <td className="px-4 py-3">
                  <StatusBadge status={record.status} />
                  {record.status === "failed" && record.errorMessage && (
                    <p
                      className="text-xs text-red-500 mt-1 truncate max-w-[120px]"
                      title={record.errorMessage}
                    >
                      {record.errorMessage}
                    </p>
                  )}
                </td>

                {/* Success Rate */}
                <td className="px-4 py-3">
                  <SuccessRateBar rate={record.successRate} />
                </td>

                {/* Started */}
                <td className="px-4 py-3">
                  <time
                    dateTime={record.createdAt}
                    className="text-sm text-gray-600 tabular-nums whitespace-nowrap"
                  >
                    {formatTimestamp(record.createdAt)}
                  </time>
                </td>

                {/* Completed */}
                <td className="px-4 py-3">
                  <time
                    dateTime={record.completedAt ?? undefined}
                    className="text-sm text-gray-600 tabular-nums whitespace-nowrap"
                  >
                    {formatTimestamp(record.completedAt)}
                  </time>
                </td>

                {/* Actions */}
                <td className="px-4 py-3">
                  <Link
                    href={`/migrate/migration-progress/${record.id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-600 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 hover:text-blue-700 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 whitespace-nowrap"
                  >
                    <svg
                      className="w-3.5 h-3.5"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M10 12a2 2 0 100-4 2 2 0 000 4z" />
                      <path
                        fillRule="evenodd"
                        d="M.458 10C1.732 5.943 5.522 3 10 3s8.268 2.943 9.542 7c-1.274 4.057-5.064 7-9.542 7S1.732 14.057.458 10zM14 10a4 4 0 11-8 0 4 4 0 018 0z"
                        clipRule="evenodd"
                      />
                    </svg>
                    View Details
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Table footer with record count */}
      <div className="bg-gray-50 px-4 py-2.5 border-t border-gray-200">
        <p className="text-xs text-gray-500">
          {sortedRecords.length === 1
            ? "1 migration record"
            : `${sortedRecords.length} migration records`}
        </p>
      </div>
    </div>
  );
}

/**
 * Deterministically converts a string to a hex color for avatar backgrounds.
 */
function stringToColor(str: string): string {
  const palette = [
    "#6366f1", // indigo
    "#8b5cf6", // violet
    "#ec4899", // pink
    "#f59e0b", // amber
    "#10b981", // emerald
    "#3b82f6", // blue
    "#ef4444", // red
    "#14b8a6", // teal
    "#f97316", // orange
    "#84cc16", // lime
  ];

  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
    hash = hash & hash;
  }

  const index = Math.abs(hash) % palette.length;
  return palette[index];
}