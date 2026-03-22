'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { fetchInventory } from '@/lib/context-guard/api';
import { ContextElement } from '@/lib/context-guard/types';
import { ElementEditor } from '@/components/context-guard/ElementEditor';

export default function ElementDetailPage() {
  const params = useParams();
  const router = useRouter();
  const elementId = params?.elementId as string;

  const [element, setElement] = useState<ContextElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!elementId) return;

    async function loadElement() {
      try {
        setLoading(true);
        setError(null);
        const response = await fetchInventory();
        const found = response.elements.find((el) => el.id === elementId);
        if (!found) {
          setError(`Element with ID "${elementId}" not found.`);
        } else {
          setElement(found);
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to load element.';
        setError(message);
      } finally {
        setLoading(false);
      }
    }

    loadElement();
  }, [elementId]);

  function handleSaved(updated: ContextElement) {
    setElement(updated);
  }

  function handleDeleted(_deletedId: string) {
    router.push('/context-guard');
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 p-8">
        <div className="max-w-3xl mx-auto">
          <button
            onClick={() => router.push('/context-guard')}
            className="mb-6 inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900 transition-colors"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            Back to Inventory
          </button>

          <div className="animate-pulse space-y-4">
            <div className="h-8 bg-gray-200 rounded w-1/3" />
            <div className="h-4 bg-gray-200 rounded w-1/2" />
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <div className="h-4 bg-gray-200 rounded w-1/4" />
                  <div className="h-10 bg-gray-100 rounded w-full" />
                </div>
              ))}
              <div className="flex gap-3 pt-4">
                <div className="h-10 bg-gray-200 rounded w-24" />
                <div className="h-10 bg-gray-200 rounded w-24" />
                <div className="h-10 bg-gray-200 rounded w-24" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 p-8">
        <div className="max-w-3xl mx-auto">
          <button
            onClick={() => router.push('/context-guard')}
            className="mb-6 inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900 transition-colors"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            Back to Inventory
          </button>

          <div className="bg-red-50 border border-red-200 rounded-xl p-6">
            <div className="flex items-start gap-3">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-5 w-5 text-red-500 mt-0.5 flex-shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
                />
              </svg>
              <div>
                <h2 className="text-sm font-semibold text-red-800">Error loading element</h2>
                <p className="mt-1 text-sm text-red-700">{error}</p>
              </div>
            </div>
            <button
              onClick={() => router.push('/context-guard')}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-red-100 hover:bg-red-200 text-red-800 text-sm font-medium rounded-lg transition-colors"
            >
              Return to Inventory
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!element) {
    return null;
  }

  const dimensionLabel = element.dimension
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Top nav bar */}
      <nav className="bg-white border-b border-gray-200 sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5 text-indigo-600"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
              />
            </svg>
            <span className="font-semibold text-gray-900 text-sm">ContextGuard</span>
          </div>
          <div className="flex items-center gap-4">
            <a
              href="/context-guard"
              className="text-sm text-gray-500 hover:text-gray-900 transition-colors"
            >
              Inventory
            </a>
            <a
              href="/context-guard/consent-timeline"
              className="text-sm text-gray-500 hover:text-gray-900 transition-colors"
            >
              Consent Timeline
            </a>
          </div>
        </div>
      </nav>

      <div className="max-w-3xl mx-auto px-6 py-8">
        {/* Breadcrumb / back button */}
        <div className="mb-6 flex items-center gap-2 text-sm text-gray-500">
          <button
            onClick={() => router.push('/context-guard')}
            className="inline-flex items-center gap-1.5 hover:text-gray-900 transition-colors"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            Inventory
          </button>
          <span className="text-gray-300">/</span>
          <span className="text-gray-400">{dimensionLabel}</span>
          <span className="text-gray-300">/</span>
          <span className="text-gray-900 font-medium truncate max-w-xs">{element.key}</span>
        </div>

        {/* Page header */}
        <div className="mb-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">{element.key}</h1>
              <p className="mt-1 text-sm text-gray-500">
                Dimension:{' '}
                <span className="font-medium text-gray-700">{dimensionLabel}</span>
              </p>
            </div>
            {element.isRedacted && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 text-gray-600 text-xs font-medium rounded-full border border-gray-200 flex-shrink-0">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-3.5 w-3.5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
                  />
                </svg>
                Redacted
              </span>
            )}
          </div>
        </div>

        {/* Element Editor */}
        <ElementEditor
          element={element}
          onSaved={handleSaved}
          onDeleted={handleDeleted}
        />
      </div>
    </div>
  );
}