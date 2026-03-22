'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ContextElement } from '../../lib/context-guard/types';
import { editElement } from '../../lib/context-guard/api';
import { SensitivityBadge } from './SensitivityBadge';
import { SourceAttributionTooltip } from './SourceAttributionTooltip';
import { DeleteConfirmDialog } from './DeleteConfirmDialog';

interface ContextInventoryTableProps {
  elements: ContextElement[];
  onElementUpdated: (updated: ContextElement) => void;
  onElementDeleted: (elementId: string) => void;
}

function truncateValue(value: ContextElement['value'], maxLength = 80): string {
  let str: string;
  if (typeof value === 'string') {
    str = value;
  } else if (typeof value === 'boolean') {
    str = value.toString();
  } else if (typeof value === 'number') {
    str = value.toString();
  } else {
    str = JSON.stringify(value);
  }
  if (str.length > maxLength) {
    return str.slice(0, maxLength) + '…';
  }
  return str;
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

interface RowState {
  editing: boolean;
  editValue: string;
  saving: boolean;
  saveError: string | null;
  showDeleteDialog: boolean;
}

function initialRowState(): RowState {
  return {
    editing: false,
    editValue: '',
    saving: false,
    saveError: null,
    showDeleteDialog: false,
  };
}

export function ContextInventoryTable({
  elements,
  onElementUpdated,
  onElementDeleted,
}: ContextInventoryTableProps): JSX.Element {
  const [rowStates, setRowStates] = useState<Record<string, RowState>>(() => {
    const initial: Record<string, RowState> = {};
    elements.forEach((el) => {
      initial[el.id] = initialRowState();
    });
    return initial;
  });

  function getRowState(id: string): RowState {
    return rowStates[id] ?? initialRowState();
  }

  function updateRowState(id: string, patch: Partial<RowState>) {
    setRowStates((prev) => ({
      ...prev,
      [id]: { ...(prev[id] ?? initialRowState()), ...patch },
    }));
  }

  function valueToEditString(value: ContextElement['value']): string {
    if (typeof value === 'string') return value;
    if (typeof value === 'number') return value.toString();
    if (typeof value === 'boolean') return value.toString();
    return JSON.stringify(value, null, 2);
  }

  function parseEditString(
    original: ContextElement['value'],
    editStr: string
  ): ContextElement['value'] {
    if (typeof original === 'number') {
      const num = Number(editStr);
      return isNaN(num) ? editStr : num;
    }
    if (typeof original === 'boolean') {
      if (editStr.toLowerCase() === 'true') return true;
      if (editStr.toLowerCase() === 'false') return false;
      return editStr;
    }
    if (typeof original === 'object' && original !== null) {
      try {
        return JSON.parse(editStr) as Record<string, unknown>;
      } catch {
        return editStr;
      }
    }
    return editStr;
  }

  function handleEditClick(element: ContextElement) {
    updateRowState(element.id, {
      editing: true,
      editValue: valueToEditString(element.value),
      saveError: null,
    });
  }

  function handleCancelEdit(elementId: string) {
    updateRowState(elementId, {
      editing: false,
      editValue: '',
      saveError: null,
    });
  }

  async function handleSave(element: ContextElement) {
    const state = getRowState(element.id);
    updateRowState(element.id, { saving: true, saveError: null });
    try {
      const newValue = parseEditString(element.value, state.editValue);
      const response = await editElement(element.id, { value: newValue });
      updateRowState(element.id, {
        saving: false,
        editing: false,
        editValue: '',
        saveError: null,
      });
      onElementUpdated(response.element);
    } catch (err) {
      updateRowState(element.id, {
        saving: false,
        saveError: err instanceof Error ? err.message : 'Failed to save',
      });
    }
  }

  function handleDeleteClick(elementId: string) {
    updateRowState(elementId, { showDeleteDialog: true });
  }

  function handleDeleteCancel(elementId: string) {
    updateRowState(elementId, { showDeleteDialog: false });
  }

  function handleDeleteConfirmed(elementId: string) {
    updateRowState(elementId, { showDeleteDialog: false });
    onElementDeleted(elementId);
  }

  if (elements.length === 0) {
    return (
      <div className="text-sm text-gray-500 italic py-4 px-2">
        No context elements in this dimension.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200 shadow-sm">
      <table className="min-w-full divide-y divide-gray-200 text-sm">
        <thead className="bg-gray-50">
          <tr>
            <th
              scope="col"
              className="px-4 py-3 text-left font-semibold text-gray-600 uppercase tracking-wide text-xs w-40"
            >
              Key
            </th>
            <th
              scope="col"
              className="px-4 py-3 text-left font-semibold text-gray-600 uppercase tracking-wide text-xs"
            >
              Value
            </th>
            <th
              scope="col"
              className="px-4 py-3 text-left font-semibold text-gray-600 uppercase tracking-wide text-xs w-36"
            >
              Sensitivity
            </th>
            <th
              scope="col"
              className="px-4 py-3 text-left font-semibold text-gray-600 uppercase tracking-wide text-xs w-36"
            >
              Source
            </th>
            <th
              scope="col"
              className="px-4 py-3 text-left font-semibold text-gray-600 uppercase tracking-wide text-xs w-32"
            >
              Last Modified
            </th>
            <th
              scope="col"
              className="px-4 py-3 text-left font-semibold text-gray-600 uppercase tracking-wide text-xs w-28"
            >
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-gray-100">
          {elements.map((element) => {
            const state = getRowState(element.id);
            const isSensitiveRow = element.isSensitive;
            const isRedacted = element.isRedacted;

            return (
              <React.Fragment key={element.id}>
                <tr
                  className={[
                    'transition-colors hover:bg-gray-50',
                    isSensitiveRow ? 'border-l-4 border-yellow-400' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  {/* Key */}
                  <td className="px-4 py-3 font-mono text-gray-800 align-top break-all">
                    {element.key}
                  </td>

                  {/* Value */}
                  <td className="px-4 py-3 align-top max-w-xs">
                    {isRedacted ? (
                      <span className="text-gray-400 italic text-sm">[REDACTED]</span>
                    ) : state.editing ? (
                      <div className="flex flex-col gap-1">
                        {typeof element.value === 'object' && element.value !== null ? (
                          <textarea
                            className="border border-gray-300 rounded px-2 py-1 text-sm font-mono w-full min-h-[80px] focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-y"
                            value={state.editValue}
                            onChange={(e) =>
                              updateRowState(element.id, { editValue: e.target.value })
                            }
                            disabled={state.saving}
                            aria-label={`Edit value for ${element.key}`}
                          />
                        ) : (
                          <input
                            type={typeof element.value === 'number' ? 'number' : 'text'}
                            className="border border-gray-300 rounded px-2 py-1 text-sm w-full focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            value={state.editValue}
                            onChange={(e) =>
                              updateRowState(element.id, { editValue: e.target.value })
                            }
                            disabled={state.saving}
                            aria-label={`Edit value for ${element.key}`}
                          />
                        )}
                        {state.saveError && (
                          <span className="text-red-600 text-xs">{state.saveError}</span>
                        )}
                        <div className="flex gap-2 mt-1">
                          <button
                            onClick={() => handleSave(element)}
                            disabled={state.saving}
                            className="px-3 py-1 bg-blue-600 text-white rounded text-xs font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                          >
                            {state.saving ? 'Saving…' : 'Save'}
                          </button>
                          <button
                            onClick={() => handleCancelEdit(element.id)}
                            disabled={state.saving}
                            className="px-3 py-1 bg-gray-100 text-gray-700 rounded text-xs font-medium hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <Link
                        href={`/context-guard/element-detail/${element.id}`}
                        className="text-gray-800 hover:text-blue-600 hover:underline break-all cursor-pointer"
                        title="View element detail"
                      >
                        {truncateValue(element.value)}
                      </Link>
                    )}
                  </td>

                  {/* Sensitivity */}
                  <td className="px-4 py-3 align-top">
                    <SensitivityBadge
                      category={element.sensitivityCategory}
                      isSensitive={element.isSensitive}
                    />
                    {!element.isSensitive && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-500">
                        None
                      </span>
                    )}
                  </td>

                  {/* Source */}
                  <td className="px-4 py-3 align-top">
                    <SourceAttributionTooltip source={element.source} />
                  </td>

                  {/* Last Modified */}
                  <td className="px-4 py-3 align-top text-gray-600 whitespace-nowrap">
                    {formatDate(element.lastModified)}
                  </td>

                  {/* Actions */}
                  <td className="px-4 py-3 align-top">
                    <div className="flex items-center gap-2">
                      {isRedacted ? (
                        <span className="text-xs text-gray-400 italic select-none">Restore</span>
                      ) : state.editing ? null : (
                        <>
                          <button
                            onClick={() => handleEditClick(element)}
                            className="p-1.5 rounded text-gray-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                            title="Edit element"
                            aria-label={`Edit ${element.key}`}
                          >
                            <PencilIcon />
                          </button>
                          <button
                            onClick={() => handleDeleteClick(element.id)}
                            className="p-1.5 rounded text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                            title="Delete element"
                            aria-label={`Delete ${element.key}`}
                          >
                            <TrashIcon />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>

                {/* Delete Confirmation Dialog rendered outside the table flow via portal-like approach */}
                {state.showDeleteDialog && (
                  <tr className="hidden">
                    <td>
                      <DeleteConfirmDialog
                        elementKey={element.key}
                        elementId={element.id}
                        onConfirm={() => handleDeleteConfirmed(element.id)}
                        onCancel={() => handleDeleteCancel(element.id)}
                      />
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>

      {/* Render delete dialogs outside the table for correct DOM structure */}
      {elements.map((element) => {
        const state = getRowState(element.id);
        if (!state.showDeleteDialog) return null;
        return (
          <DeleteConfirmDialog
            key={`dialog-${element.id}`}
            elementKey={element.key}
            elementId={element.id}
            onConfirm={() => handleDeleteConfirmed(element.id)}
            onCancel={() => handleDeleteCancel(element.id)}
          />
        );
      })}
    </div>
  );
}

function PencilIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      className="w-4 h-4"
      aria-hidden="true"
    >
      <path d="M2.695 14.763l-1.262 3.154a.5.5 0 00.65.65l3.155-1.262a4 4 0 001.343-.885L17.5 5.5a2.121 2.121 0 00-3-3L3.58 13.42a4 4 0 00-.885 1.343z" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      className="w-4 h-4"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        d="M8.75 1A2.75 2.75 0 006 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 10.23 1.482l.149-.022.841 10.518A2.75 2.75 0 007.596 19h4.807a2.75 2.75 0 002.742-2.53l.841-10.52.149.023a.75.75 0 00.23-1.482A41.03 41.03 0 0014 4.193V3.75A2.75 2.75 0 0011.25 1h-2.5zM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4zM8.58 7.72a.75.75 0 00-1.5.06l.3 7.5a.75.75 0 101.5-.06l-.3-7.5zm4.34.06a.75.75 0 10-1.5-.06l-.3 7.5a.75.75 0 101.5.06l.3-7.5z"
        clipRule="evenodd"
      />
    </svg>
  );
}