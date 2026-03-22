"use client";

import React, { useState } from "react";
import type { MigrationDiff, DiffItem } from "@/types/migrate";

interface DiffViewProps {
  diff: MigrationDiff;
  onConfirm: () => void;
  onCancel: () => void;
  isConfirming: boolean;
}

const LMEF_DIMENSIONS = [
  "factual_profile",
  "reasoning_style",
  "emotional_profile",
  "behavioral_patterns",
  "contextual_memory",
];

const DIMENSION_LABELS: Record<string, string> = {
  factual_profile: "Factual Profile",
  reasoning_style: "Reasoning Style",
  emotional_profile: "Emotional Profile",
  behavioral_patterns: "Behavioral Patterns",
  contextual_memory: "Contextual Memory",
};

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") return JSON.stringify(value, null, 2);
  return String(value);
}

function DiffItemRow({
  item,
  changeType,
}: {
  item: DiffItem;
  changeType: "addition" | "modification" | "deletion";
}) {
  const bgClass =
    changeType === "addition"
      ? "bg-green-50 border-green-300"
      : changeType === "modification"
      ? "bg-amber-50 border-amber-300"
      : "bg-red-50 border-red-300";

  const prefixClass =
    changeType === "addition"
      ? "text-green-600 font-bold"
      : changeType === "modification"
      ? "text-amber-600 font-bold"
      : "text-red-600 font-bold";

  const prefix =
    changeType === "addition" ? "+" : changeType === "modification" ? "~" : "−";

  const dimensionBadgeClass =
    changeType === "addition"
      ? "bg-green-100 text-green-700 border-green-200"
      : changeType === "modification"
      ? "bg-amber-100 text-amber-700 border-amber-200"
      : "bg-red-100 text-red-700 border-red-200";

  return (
    <div className={`border rounded-md p-3 mb-2 ${bgClass}`}>
      <div className="flex items-start gap-2">
        <span className={`text-sm mt-0.5 w-4 flex-shrink-0 ${prefixClass}`}>
          {prefix}
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className="text-sm font-medium text-gray-800">
              {item.label}
            </span>
            <span
              className={`text-xs px-1.5 py-0.5 rounded border font-medium ${dimensionBadgeClass}`}
            >
              {DIMENSION_LABELS[item.dimension] ?? item.dimension}
            </span>
          </div>
          <div className="text-xs text-gray-500 mb-1 font-mono">{item.field}</div>
          {changeType === "addition" && (
            <div className="flex items-center gap-1">
              <span className="text-xs text-gray-500">Value:</span>
              <span className="text-sm font-mono text-green-800 bg-green-100 px-1.5 py-0.5 rounded break-all">
                {formatValue(item.targetValue)}
              </span>
            </div>
          )}
          {changeType === "deletion" && (
            <div className="flex items-center gap-1">
              <span className="text-xs text-gray-500">Was:</span>
              <span className="text-sm font-mono text-red-800 bg-red-100 px-1.5 py-0.5 rounded break-all">
                {formatValue(item.sourceValue)}
              </span>
            </div>
          )}
          {changeType === "modification" && (
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-1 flex-wrap">
                <span className="text-xs text-gray-500 flex-shrink-0">From:</span>
                <span className="text-sm font-mono text-red-700 bg-red-100 px-1.5 py-0.5 rounded line-through break-all">
                  {formatValue(item.sourceValue)}
                </span>
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                <span className="text-xs text-gray-500 flex-shrink-0">To:</span>
                <span className="text-sm font-mono text-green-700 bg-green-100 px-1.5 py-0.5 rounded break-all">
                  {formatValue(item.targetValue)}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface DimensionSectionProps {
  dimension: string;
  additions: DiffItem[];
  modifications: DiffItem[];
  deletions: DiffItem[];
}

function DimensionSection({
  dimension,
  additions,
  modifications,
  deletions,
}: DimensionSectionProps) {
  const [isOpen, setIsOpen] = useState(true);
  const total = additions.length + modifications.length + deletions.length;

  if (total === 0) return null;

  return (
    <div className="mb-4 border border-gray-200 rounded-lg overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full flex items-center justify-between px-4 py-3 bg-gray-50 hover:bg-gray-100 transition-colors text-left"
      >
        <div className="flex items-center gap-2">
          <span className="font-semibold text-gray-800 text-sm">
            {DIMENSION_LABELS[dimension] ?? dimension}
          </span>
          <span className="text-xs text-gray-500 bg-gray-200 px-2 py-0.5 rounded-full">
            {total} change{total !== 1 ? "s" : ""}
          </span>
        </div>
        <svg
          className={`w-4 h-4 text-gray-500 transition-transform duration-200 ${
            isOpen ? "rotate-180" : ""
          }`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {isOpen && (
        <div className="p-3">
          {additions.map((item) => (
            <DiffItemRow key={item.id} item={item} changeType="addition" />
          ))}
          {modifications.map((item) => (
            <DiffItemRow key={item.id} item={item} changeType="modification" />
          ))}
          {deletions.map((item) => (
            <DiffItemRow key={item.id} item={item} changeType="deletion" />
          ))}
        </div>
      )}
    </div>
  );
}

export function DiffView({
  diff,
  onConfirm,
  onCancel,
  isConfirming,
}: DiffViewProps): JSX.Element {
  const { additions, modifications, deletions, summary } = diff;
  const totalChanges = summary.additions + summary.modifications + summary.deletions;

  // Group items by dimension
  const itemsByDimension = LMEF_DIMENSIONS.map((dimension) => ({
    dimension,
    additions: additions.filter((item) => item.dimension === dimension),
    modifications: modifications.filter((item) => item.dimension === dimension),
    deletions: deletions.filter((item) => item.dimension === dimension),
  }));

  // Collect items with unrecognized dimensions
  const knownDimensions = new Set(LMEF_DIMENSIONS);
  const unknownAdditions = additions.filter((item) => !knownDimensions.has(item.dimension));
  const unknownModifications = modifications.filter((item) => !knownDimensions.has(item.dimension));
  const unknownDeletions = deletions.filter((item) => !knownDimensions.has(item.dimension));
  const hasUnknown =
    unknownAdditions.length + unknownModifications.length + unknownDeletions.length > 0;

  return (
    <div className="flex flex-col h-full">
      {/* Summary bar */}
      <div className="flex items-center gap-4 px-4 py-3 bg-white border border-gray-200 rounded-lg mb-4 flex-wrap">
        <span className="text-sm font-semibold text-gray-700">Summary:</span>
        <div className="flex items-center gap-1">
          <span className="inline-flex items-center gap-1 text-sm font-medium text-green-700 bg-green-50 border border-green-200 px-2 py-0.5 rounded">
            <span className="font-bold">+</span>
            {summary.additions} addition{summary.additions !== 1 ? "s" : ""}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <span className="inline-flex items-center gap-1 text-sm font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
            <span className="font-bold">~</span>
            {summary.modifications} modification{summary.modifications !== 1 ? "s" : ""}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <span className="inline-flex items-center gap-1 text-sm font-medium text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
            <span className="font-bold">−</span>
            {summary.deletions} deletion{summary.deletions !== 1 ? "s" : ""}
          </span>
        </div>
      </div>

      {/* Diff content */}
      <div className="flex-1 overflow-y-auto">
        {totalChanges === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="w-14 h-14 rounded-full bg-gray-100 flex items-center justify-center mb-4">
              <svg
                className="w-7 h-7 text-gray-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
            </div>
            <p className="text-gray-600 font-medium text-lg">No differences detected</p>
            <p className="text-gray-400 text-sm mt-1">
              The source profile and target model are already in sync.
            </p>
          </div>
        ) : (
          <>
            {itemsByDimension.map(({ dimension, additions: adds, modifications: mods, deletions: dels }) => (
              <DimensionSection
                key={dimension}
                dimension={dimension}
                additions={adds}
                modifications={mods}
                deletions={dels}
              />
            ))}
            {hasUnknown && (
              <DimensionSection
                dimension="other"
                additions={unknownAdditions}
                modifications={unknownModifications}
                deletions={unknownDeletions}
              />
            )}
          </>
        )}
      </div>

      {/* Action buttons */}
      <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-200 mt-4">
        <button
          type="button"
          onClick={onCancel}
          disabled={isConfirming}
          className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={isConfirming || totalChanges === 0}
          className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {isConfirming ? (
            <>
              <svg
                className="w-4 h-4 animate-spin"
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
              Confirming…
            </>
          ) : (
            "Confirm Migration"
          )}
        </button>
      </div>
    </div>
  );
}