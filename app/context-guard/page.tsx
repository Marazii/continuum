'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { fetchInventory } from '@/lib/context-guard/api';
import { ContextElement, LMEFDimension, InventoryResponse } from '@/lib/context-guard/types';
import { ContextInventoryTable } from '@/components/context-guard/ContextInventoryTable';

const DIMENSION_LABELS: Record<LMEFDimension, string> = {
  factual_profile: 'Factual Profile',
  reasoning_style: 'Reasoning Style',
  communication_profile: 'Communication Profile',
  knowledge_graph: 'Knowledge Graph',
  emotional_fingerprint: 'Emotional Fingerprint',
};

const DIMENSION_ORDER: LMEFDimension[] = [
  'factual_profile',
  'reasoning_style',
  'communication_profile',
  'knowledge_graph',
  'emotional_fingerprint',
];

function groupByDimension(elements: ContextElement[]): Map<LMEFDimension, ContextElement[]> {
  const map = new Map<LMEFDimension, ContextElement[]>();
  for (const dim of DIMENSION_ORDER) {
    map.set(dim, []);
  }
  for (const el of elements) {
    const existing = map.get(el.dimension) ?? [];
    existing.push(el);
    map.set(el.dimension, existing);
  }
  return map;
}

function LoadingSkeleton() {
  return (
    <div className="animate-pulse space-y-6">
      {[1, 2, 3].map((i) => (
        <div key={i} className="rounded-lg border border-gray-200 bg-white p-4">
          <div className="mb-4 h-6 w-48 rounded bg-gray-200" />
          <div className="space-y-3">
            {[1, 2, 3].map((j) => (
              <div key={j} className="h-10 w-full rounded bg-gray-100" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="mb-6 rounded-lg border border-red-300 bg-red-50 p-4 text-red-700">
      <strong className="font-semibold">Error: </strong>
      {message}
    </div>
  );
}

function CollapsibleSection({
  dimension,
  elements,
  onElementUpdated,
  onElementDeleted,
}: {
  dimension: LMEFDimension;
  elements: ContextElement[];
  onElementUpdated: (updated: ContextElement) => void;
  onElementDeleted: (elementId: string) => void;
}) {
  const [isExpanded, setIsExpanded] = useState(true);

  return (
    <div className="rounded-lg border border-gray-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={() => setIsExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between rounded-lg px-6 py-4 text-left transition-colors hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-indigo-500"
        aria-expanded={isExpanded}
      >
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold text-gray-800">
            {DIMENSION_LABELS[dimension]}
          </h2>
          <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
            {elements.length} element{elements.length !== 1 ? 's' : ''}
          </span>
        </div>
        <svg
          className={`h-5 w-5 text-gray-500 transition-transform duration-200 ${
            isExpanded ? 'rotate-180' : 'rotate-0'
          }`}
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
            clipRule="evenodd"
          />
        </svg>
      </button>

      {isExpanded && (
        <div className="border-t border-gray-100 px-6 pb-6 pt-4">
          {elements.length === 0 ? (
            <p className="py-4 text-center text-sm text-gray-400">
              No elements in this dimension.
            </p>
          ) : (
            <ContextInventoryTable
              elements={elements}
              onElementUpdated={onElementUpdated}
              onElementDeleted={onElementDeleted}
            />
          )}
        </div>
      )}
    </div>
  );
}

function ContextGuardDashboard() {
  const [inventoryData, setInventoryData] = useState<InventoryResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadInventory = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchInventory();
      setInventoryData(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load inventory.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const handleElementUpdated = useCallback((updated: ContextElement) => {
    setInventoryData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        elements: prev.elements.map((el) => (el.id === updated.id ? updated : el)),
      };
    });
  }, []);

  const handleElementDeleted = useCallback((elementId: string) => {
    setInventoryData((prev) => {
      if (!prev) return prev;
      const filtered = prev.elements.filter((el) => el.id !== elementId);
      return {
        ...prev,
        elements: filtered,
        totalCount: filtered.length,
      };
    });
  }, []);

  const groupedElements = inventoryData
    ? groupByDimension(inventoryData.elements)
    : new Map<LMEFDimension, ContextElement[]>();

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Top Navigation Bar */}
      <nav className="sticky top-0 z-40 border-b border-gray-200 bg-white shadow-sm">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            <div className="flex items-center gap-2">
              {/* Shield Icon */}
              <svg
                className="h-7 w-7 text-indigo-600"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M12 1.5a.75.75 0 01.696.47l1.793 4.364 4.734.434a.75.75 0 01.42 1.313l-3.614 3.14.99 4.656a.75.75 0 01-1.11.813L12 14.203l-3.909 2.487a.75.75 0 01-1.11-.813l.99-4.656-3.614-3.14a.75.75 0 01.42-1.313l4.734-.434L11.304 1.97A.75.75 0 0112 1.5z"
                  clipRule="evenodd"
                />
              </svg>
              <span className="text-xl font-bold text-gray-900">ContextGuard</span>
            </div>

            <div className="flex items-center gap-1">
              <Link
                href="/context-guard"
                className="rounded-md bg-indigo-50 px-4 py-2 text-sm font-medium text-indigo-700 transition-colors hover:bg-indigo-100"
                aria-current="page"
              >
                Inventory
              </Link>
              <Link
                href="/context-guard/consent-timeline"
                className="rounded-md px-4 py-2 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
              >
                Consent Timeline
              </Link>
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Page Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Context Inventory</h1>
              <p className="mt-1 text-sm text-gray-500">
                Manage your LMEF context elements grouped by dimension.
              </p>
            </div>
            {inventoryData && !isLoading && (
              <div className="flex items-center gap-3">
                <div className="rounded-lg border border-gray-200 bg-white px-4 py-2 shadow-sm">
                  <p className="text-xs text-gray-500">Total Elements</p>
                  <p className="text-2xl font-bold text-indigo-600">
                    {inventoryData.totalCount}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={loadInventory}
                  className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-600 shadow-sm transition-colors hover:bg-gray-50 hover:text-gray-900"
                  title="Refresh inventory"
                >
                  <svg
                    className="h-4 w-4"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      fillRule="evenodd"
                      d="M15.312 11.424a5.5 5.5 0 01-9.201 2.466l-.312-.311h2.433a.75.75 0 000-1.5H3.989a.75.75 0 00-.75.75v4.242a.75.75 0 001.5 0v-2.43l.31.31a7 7 0 0011.712-3.138.75.75 0 00-1.449-.389zm1.23-3.723a.75.75 0 00.219-.53V2.929a.75.75 0 00-1.5 0V5.36l-.31-.31A7 7 0 003.239 8.188a.75.75 0 101.448.389A5.5 5.5 0 0113.89 6.11l.311.31h-2.432a.75.75 0 000 1.5h4.243a.75.75 0 00.53-.219z"
                      clipRule="evenodd"
                    />
                  </svg>
                  Refresh
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Sensitivity Legend */}
        {!isLoading && !error && inventoryData && (
          <div className="mb-6 flex flex-wrap items-center gap-3 rounded-lg border border-gray-200 bg-white px-4 py-3 shadow-sm">
            <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
              Sensitivity:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border-l-4 border-yellow-400 bg-yellow-50 pl-2 pr-3 py-0.5 text-xs text-yellow-700">
                Sensitive row
              </span>
              <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs text-red-700">Health</span>
              <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs text-blue-700">Political Views</span>
              <span className="rounded-full bg-pink-100 px-2.5 py-0.5 text-xs text-pink-700">Relationships</span>
              <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-xs text-purple-700">Religion</span>
            </div>
          </div>
        )}

        {/* Error Banner */}
        {error && <ErrorBanner message={error} />}

        {/* Loading State */}
        {isLoading && <LoadingSkeleton />}

        {/* Dimension Sections */}
        {!isLoading && !error && inventoryData && (
          <div className="space-y-4">
            {DIMENSION_ORDER.map((dimension) => {
              const elements = groupedElements.get(dimension) ?? [];
              return (
                <CollapsibleSection
                  key={dimension}
                  dimension={dimension}
                  elements={elements}
                  onElementUpdated={handleElementUpdated}
                  onElementDeleted={handleElementDeleted}
                />
              );
            })}
          </div>
        )}

        {/* Empty State */}
        {!isLoading && !error && inventoryData && inventoryData.totalCount === 0 && (
          <div className="mt-8 flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-300 bg-white py-16">
            <svg
              className="mb-4 h-16 w-16 text-gray-300"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1}
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z"
              />
            </svg>
            <p className="text-lg font-medium text-gray-400">No context elements found</p>
            <p className="mt-1 text-sm text-gray-400">
              Your context inventory is empty.
            </p>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="mt-12 border-t border-gray-200 bg-white py-6">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-center text-xs text-gray-400">
            ContextGuard — LMEF Context Management Dashboard
          </p>
        </div>
      </footer>
    </div>
  );
}

export default function ContextGuardPage() {
  return <ContextGuardDashboard />;
}