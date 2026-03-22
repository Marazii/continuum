"use client";

import { useEffect, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import PrivacyScoreWidget from "@/app/components/PrivacyScoreWidget";
import ExportArchiveButton from "@/app/components/ExportArchiveButton";

// Context element types
interface ContextElement {
  id: string;
  category: string;
  value: string;
  redacted: boolean;
  created_at: string;
}

interface ContextGuardPageClientProps {
  initialElements: ContextElement[];
}

function ContextGuardPageClient({ initialElements }: ContextGuardPageClientProps) {
  const queryClient = useQueryClient();

  const dispatchContextUpdated = useCallback(() => {
    window.dispatchEvent(new CustomEvent("context-updated"));
  }, []);

  const handleEdit = useCallback(
    async (id: string, newValue: string) => {
      try {
        const res = await fetch(`/api/context-elements/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ value: newValue }),
        });
        if (!res.ok) throw new Error("Edit failed");
        queryClient.invalidateQueries({ queryKey: ["context-elements"] });
        dispatchContextUpdated();
      } catch (err) {
        console.error("Edit error:", err);
      }
    },
    [queryClient, dispatchContextUpdated]
  );

  const handleDelete = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/context-elements/${id}`, {
          method: "DELETE",
        });
        if (!res.ok) throw new Error("Delete failed");
        queryClient.invalidateQueries({ queryKey: ["context-elements"] });
        dispatchContextUpdated();
      } catch (err) {
        console.error("Delete error:", err);
      }
    },
    [queryClient, dispatchContextUpdated]
  );

  const handleRedact = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/context-elements/${id}/redact`, {
          method: "POST",
        });
        if (!res.ok) throw new Error("Redact failed");
        queryClient.invalidateQueries({ queryKey: ["context-elements"] });
        dispatchContextUpdated();
      } catch (err) {
        console.error("Redact error:", err);
      }
    },
    [queryClient, dispatchContextUpdated]
  );

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
          ContextGuard
        </h1>
        <p className="mt-2 text-gray-600 dark:text-gray-400">
          Manage your context elements and monitor your privacy exposure.
        </p>
      </div>

      {/* Top section: Privacy Score + Export */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        <div className="lg:col-span-2">
          <PrivacyScoreWidget />
        </div>
        <div className="flex flex-col gap-4 justify-start">
          <ExportArchiveButton />
        </div>
      </section>

      {/* Context Elements Inventory */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
            Context Elements
          </h2>
        </div>

        {initialElements.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-300 dark:border-gray-700 p-8 text-center">
            <p className="text-gray-500 dark:text-gray-400">
              No context elements found. Your profile is empty.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {initialElements.map((element) => (
              <ContextElementRow
                key={element.id}
                element={element}
                onEdit={handleEdit}
                onDelete={handleDelete}
                onRedact={handleRedact}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

interface ContextElementRowProps {
  element: ContextElement;
  onEdit: (id: string, newValue: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onRedact: (id: string) => Promise<void>;
}

function ContextElementRow({
  element,
  onEdit,
  onDelete,
  onRedact,
}: ContextElementRowProps) {
  const [isEditing, setIsEditing] = useStateShim(false);
  const [editValue, setEditValue] = useStateShim(element.value);
  const [loading, setLoading] = useStateShim(false);

  const handleEditSubmit = async () => {
    setLoading(true);
    await onEdit(element.id, editValue);
    setLoading(false);
    setIsEditing(false);
  };

  const handleDelete = async () => {
    setLoading(true);
    await onDelete(element.id);
    setLoading(false);
  };

  const handleRedact = async () => {
    setLoading(true);
    await onRedact(element.id);
    setLoading(false);
  };

  return (
    <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded">
            {element.category}
          </span>
          {element.redacted && (
            <span className="text-xs font-medium uppercase tracking-wide text-red-600 bg-red-50 dark:bg-red-900/20 px-2 py-0.5 rounded">
              Redacted
            </span>
          )}
        </div>
        {isEditing ? (
          <input
            type="text"
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            className="w-full mt-1 px-3 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            aria-label="Edit context element value"
          />
        ) : (
          <p
            className={`text-sm text-gray-700 dark:text-gray-300 truncate ${
              element.redacted ? "line-through opacity-50" : ""
            }`}
          >
            {element.value}
          </p>
        )}
        <p className="text-xs text-gray-400 mt-1">
          Added {new Date(element.created_at).toLocaleDateString()}
        </p>
      </div>

      <div className="flex items-center gap-2 flex-shrink-0">
        {isEditing ? (
          <>
            <button
              onClick={handleEditSubmit}
              disabled={loading}
              aria-label="Save edit"
              className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded transition-colors"
            >
              {loading ? "Saving…" : "Save"}
            </button>
            <button
              onClick={() => {
                setIsEditing(false);
                setEditValue(element.value);
              }}
              disabled={loading}
              aria-label="Cancel edit"
              className="px-3 py-1.5 text-xs font-medium text-gray-700 dark:text-gray-300 border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 rounded transition-colors"
            >
              Cancel
            </button>
          </>
        ) : (
          <>
            {!element.redacted && (
              <button
                onClick={() => setIsEditing(true)}
                disabled={loading}
                aria-label="Edit context element"
                className="px-3 py-1.5 text-xs font-medium text-gray-700 dark:text-gray-300 border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 rounded transition-colors"
              >
                Edit
              </button>
            )}
            {!element.redacted && (
              <button
                onClick={handleRedact}
                disabled={loading}
                aria-label="Redact context element"
                className="px-3 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-600 hover:bg-amber-50 dark:hover:bg-amber-900/20 disabled:opacity-50 rounded transition-colors"
              >
                {loading ? "…" : "Redact"}
              </button>
            )}
            <button
              onClick={handleDelete}
              disabled={loading}
              aria-label="Delete context element"
              className="px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 border border-red-300 dark:border-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 disabled:opacity-50 rounded transition-colors"
            >
              {loading ? "…" : "Delete"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

// Minimal useState shim for use in the client component
// (uses React.useState under the hood — just aliased for clarity)
import { useState as useStateShim } from "react";

export default function ContextGuardPage() {
  // In a real app this might be fetched server-side; we render the client shell
  // with an empty initial list and let client-side query populate it.
  return <ContextGuardPageClient initialElements={[]} />;
}