'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { fetchConsentTimeline } from '@/lib/context-guard/api';
import { ConsentTimeline } from '@/components/context-guard/ConsentTimeline';
import type { ConsentEvent } from '@/lib/context-guard/types';

function TimelineSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex gap-4">
          <div className="w-32 h-12 bg-gray-200 rounded" />
          <div className="flex flex-col items-center gap-1">
            <div className="w-3 h-3 rounded-full bg-gray-300" />
            <div className="w-0.5 h-10 bg-gray-200" />
          </div>
          <div className="flex-1 h-20 bg-gray-200 rounded-lg" />
        </div>
      ))}
    </div>
  );
}

export default function ConsentTimelinePage() {
  const [events, setEvents] = useState<ConsentEvent[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setError(null);
        const data = await fetchConsentTimeline();
        if (!cancelled) {
          setEvents(data.events);
          setTotalCount(data.totalCount);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load consent timeline.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Top nav bar */}
      <nav className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14">
            <div className="flex items-center gap-3">
              <span className="text-lg font-semibold text-gray-800 tracking-tight">
                ContextGuard
              </span>
              <span className="text-gray-300">|</span>
              <nav className="flex items-center gap-1">
                <Link
                  href="/context-guard"
                  className="px-3 py-1.5 text-sm font-medium text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded-md transition-colors"
                >
                  Inventory
                </Link>
                <Link
                  href="/context-guard/consent-timeline"
                  className="px-3 py-1.5 text-sm font-medium text-indigo-600 bg-indigo-50 rounded-md"
                  aria-current="page"
                >
                  Consent Timeline
                </Link>
              </nav>
            </div>
          </div>
        </div>
      </nav>

      {/* Page content */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-1">
            <h1 className="text-2xl font-bold text-gray-900">Consent Timeline</h1>
            {!loading && !error && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600">
                {totalCount} event{totalCount !== 1 ? 's' : ''}
              </span>
            )}
          </div>
          <p className="text-sm text-gray-500">
            Chronological audit log of all consent and data-handling events for your context profile.
          </p>
        </div>

        {/* Error banner */}
        {error && (
          <div className="mb-6 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
            <svg
              className="mt-0.5 h-5 w-5 flex-shrink-0 text-red-500"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.28 7.22a.75.75 0 00-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 101.06 1.06L10 11.06l1.72 1.72a.75.75 0 101.06-1.06L11.06 10l1.72-1.72a.75.75 0 00-1.06-1.06L10 8.94 8.28 7.22z"
                clipRule="evenodd"
              />
            </svg>
            <div>
              <p className="text-sm font-medium text-red-800">Error loading consent timeline</p>
              <p className="mt-0.5 text-sm text-red-600">{error}</p>
              <button
                onClick={() => {
                  setError(null);
                  setLoading(true);
                  fetchConsentTimeline()
                    .then((data) => {
                      setEvents(data.events);
                      setTotalCount(data.totalCount);
                    })
                    .catch((err: unknown) => {
                      setError(err instanceof Error ? err.message : 'Failed to load consent timeline.');
                    })
                    .finally(() => setLoading(false));
                }}
                className="mt-2 text-sm font-medium text-red-700 underline hover:text-red-900"
              >
                Try again
              </button>
            </div>
          </div>
        )}

        {/* Loading state */}
        {loading && <TimelineSkeleton />}

        {/* Empty state */}
        {!loading && !error && events.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <svg
              className="h-12 w-12 text-gray-300 mb-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 6v6l4 2m6-2a10 10 0 11-20 0 10 10 0 0120 0z"
              />
            </svg>
            <h3 className="text-base font-medium text-gray-700 mb-1">No events recorded yet</h3>
            <p className="text-sm text-gray-400 max-w-sm">
              Consent and audit events will appear here as you interact with your context profile.
            </p>
          </div>
        )}

        {/* Timeline */}
        {!loading && !error && events.length > 0 && (
          <ConsentTimeline events={events} />
        )}
      </main>
    </div>
  );
}