'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ContextElement } from '../../lib/context-guard/types';
import { editElement, deleteElement, redactElement } from '../../lib/context-guard/api';
import { SensitivityBadge } from './SensitivityBadge';
import { SourceAttributionTooltip } from './SourceAttributionTooltip';
import { DeleteConfirmDialog } from './DeleteConfirmDialog';

interface ElementEditorProps {
  element: ContextElement;
  onSaved: (updated: ContextElement) => void;
  onDeleted: (elementId: string) => void;
}

type ToastType = 'success' | 'error';

interface Toast {
  id: number;
  type: ToastType;
  message: string;
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function serializeValue(value: ContextElement['value']): string {
  if (typeof value === 'object' && value !== null) {
    return JSON.stringify(value, null, 2);
  }
  return String(value);
}

function getValueType(value: ContextElement['value']): 'string' | 'number' | 'boolean' | 'object' {
  if (typeof value === 'number') return 'number';
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'object' && value !== null) return 'object';
  return 'string';
}

export function ElementEditor({ element: initialElement, onSaved, onDeleted }: ElementEditorProps): JSX.Element {
  const router = useRouter();
  const [element, setElement] = useState<ContextElement>(initialElement);
  const [editedValue, setEditedValue] = useState<string>(serializeValue(initialElement.value));
  const [isSaving, setIsSaving] = useState(false);
  const [isRedacting, setIsRedacting] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [toastCounter, setToastCounter] = useState(0);

  const valueType = getValueType(element.value);

  function addToast(type: ToastType, message: string) {
    const id = toastCounter + 1;
    setToastCounter(id);
    setToasts(prev => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  }

  function parseEditedValue(): ContextElement['value'] {
    if (valueType === 'number') {
      const n = Number(editedValue);
      if (isNaN(n)) throw new Error('Invalid number value');
      return n;
    }
    if (valueType === 'boolean') {
      if (editedValue === 'true') return true;
      if (editedValue === 'false') return false;
      throw new Error('Invalid boolean value');
    }
    if (valueType === 'object') {
      try {
        return JSON.parse(editedValue) as Record<string, unknown>;
      } catch {
        throw new Error('Invalid JSON object');
      }
    }
    return editedValue;
  }

  async function handleSave() {
    if (element.isRedacted) {
      addToast('error', 'Cannot edit a redacted element.');
      return;
    }

    let parsedValue: ContextElement['value'];
    try {
      parsedValue = parseEditedValue();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Invalid value');
      return;
    }

    setIsSaving(true);
    try {
      const response = await editElement(element.id, { value: parsedValue });
      setElement(response.element);
      setEditedValue(serializeValue(response.element.value));
      onSaved(response.element);
      addToast('success', 'Element saved successfully.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to save element.');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    try {
      await deleteElement(element.id);
      onDeleted(element.id);
      router.push('/context-guard');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to delete element.');
    }
  }

  async function handleRedact() {
    setIsRedacting(true);
    try {
      const updated = await redactElement(element.id);
      setElement(updated);
      setEditedValue(serializeValue(updated.value));
      addToast('success', 'Element redacted successfully.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to redact element.');
    } finally {
      setIsRedacting(false);
    }
  }

  const dimensionLabel = element.dimension
    .split('_')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-6">
      {/* Toast notifications */}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2">
        {toasts.map(toast => (
          <div
            key={toast.id}
            className={`px-4 py-3 rounded shadow-lg text-sm font-medium transition-all ${
              toast.type === 'success'
                ? 'bg-green-100 text-green-800 border border-green-300'
                : 'bg-red-100 text-red-800 border border-red-300'
            }`}
          >
            {toast.message}
          </div>
        ))}
      </div>

      {/* Header */}
      <div className="flex items-center gap-4">
        <button
          onClick={() => router.push('/context-guard')}
          className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800 transition-colors"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          Back to Inventory
        </button>
      </div>

      {/* Title */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{element.key}</h1>
        <p className="text-sm text-gray-500 mt-1">{dimensionLabel}</p>
      </div>

      {/* Redacted banner */}
      {element.isRedacted && (
        <div className="bg-gray-100 border border-gray-300 rounded-md px-4 py-3 text-sm text-gray-600 italic">
          This element has been redacted. Its value is no longer visible or editable.
        </div>
      )}

      {/* Main form card */}
      <div className="bg-white border border-gray-200 rounded-lg shadow-sm divide-y divide-gray-100">

        {/* ID field */}
        <div className="px-6 py-4 grid grid-cols-3 gap-4 items-start">
          <label className="text-sm font-medium text-gray-500 pt-1">Element ID</label>
          <div className="col-span-2">
            <span className="text-sm font-mono text-gray-700 bg-gray-50 px-2 py-1 rounded">{element.id}</span>
          </div>
        </div>

        {/* Dimension field */}
        <div className="px-6 py-4 grid grid-cols-3 gap-4 items-start">
          <label className="text-sm font-medium text-gray-500 pt-1">Dimension</label>
          <div className="col-span-2">
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-indigo-100 text-indigo-700">
              {dimensionLabel}
            </span>
          </div>
        </div>

        {/* Key field */}
        <div className="px-6 py-4 grid grid-cols-3 gap-4 items-start">
          <label className="text-sm font-medium text-gray-500 pt-1">Key</label>
          <div className="col-span-2">
            <span className="text-sm text-gray-800 font-medium">{element.key}</span>
          </div>
        </div>

        {/* Value field — editable */}
        <div className="px-6 py-4 grid grid-cols-3 gap-4 items-start">
          <label className="text-sm font-medium text-gray-500 pt-1">
            Value
            <span className="block text-xs text-gray-400 font-normal mt-0.5">({valueType})</span>
          </label>
          <div className="col-span-2">
            {element.isRedacted ? (
              <span className="text-sm text-gray-400 italic">[REDACTED]</span>
            ) : valueType === 'number' ? (
              <input
                type="number"
                value={editedValue}
                onChange={e => setEditedValue(e.target.value)}
                className="w-full text-sm border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
            ) : valueType === 'boolean' ? (
              <select
                value={editedValue}
                onChange={e => setEditedValue(e.target.value)}
                className="text-sm border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              >
                <option value="true">true</option>
                <option value="false">false</option>
              </select>
            ) : (
              <textarea
                value={editedValue}
                onChange={e => setEditedValue(e.target.value)}
                rows={valueType === 'object' ? 8 : 4}
                className="w-full text-sm border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent font-mono resize-y"
                placeholder={valueType === 'object' ? 'Enter valid JSON...' : 'Enter value...'}
              />
            )}
          </div>
        </div>

        {/* Sensitivity */}
        <div className="px-6 py-4 grid grid-cols-3 gap-4 items-start">
          <label className="text-sm font-medium text-gray-500 pt-1">Sensitivity</label>
          <div className="col-span-2 flex items-center gap-3">
            {element.isSensitive ? (
              <SensitivityBadge
                category={element.sensitivityCategory}
                isSensitive={element.isSensitive}
              />
            ) : (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-500">
                Not Sensitive
              </span>
            )}
            <span className="text-xs text-gray-400">
              Category: <span className="font-medium text-gray-600">{element.sensitivityCategory}</span>
            </span>
          </div>
        </div>

        {/* Source Attribution */}
        <div className="px-6 py-4 grid grid-cols-3 gap-4 items-start">
          <label className="text-sm font-medium text-gray-500 pt-1">Source</label>
          <div className="col-span-2">
            <SourceAttributionTooltip source={element.source} />
            <div className="mt-1 text-xs text-gray-400 space-y-0.5">
              <div>
                Conversation:{' '}
                <span className="font-mono text-gray-600">{element.source.conversationId}</span>
              </div>
              <div>
                Date:{' '}
                <span className="text-gray-600">
                  {new Intl.DateTimeFormat('en-US', {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  }).format(new Date(element.source.date))}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Last Modified */}
        <div className="px-6 py-4 grid grid-cols-3 gap-4 items-start">
          <label className="text-sm font-medium text-gray-500 pt-1">Last Modified</label>
          <div className="col-span-2">
            <span className="text-sm text-gray-700">{formatDate(element.lastModified)}</span>
          </div>
        </div>

        {/* Redacted status */}
        <div className="px-6 py-4 grid grid-cols-3 gap-4 items-start">
          <label className="text-sm font-medium text-gray-500 pt-1">Status</label>
          <div className="col-span-2">
            {element.isRedacted ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-gray-200 text-gray-600">
                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M13.477 14.89A6 6 0 015.11 6.524l8.367 8.368zm1.414-1.414L6.524 5.11a6 6 0 018.367 8.367zM18 10a8 8 0 11-16 0 8 8 0 0116 0z" clipRule="evenodd" />
                </svg>
                Redacted
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">
                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                </svg>
                Active
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex items-center justify-between pt-2">
        <div className="flex items-center gap-3">
          {/* Save button */}
          {!element.isRedacted && (
            <button
              onClick={handleSave}
              disabled={isSaving}
              className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-md hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isSaving ? (
                <>
                  <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Saving...
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                  Save Changes
                </>
              )}
            </button>
          )}

          {/* Redact button */}
          {!element.isRedacted && (
            <button
              onClick={handleRedact}
              disabled={isRedacting}
              className="inline-flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 text-sm font-medium rounded-md hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-gray-400 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors border border-gray-300"
            >
              {isRedacting ? (
                <>
                  <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Redacting...
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                  </svg>
                  Redact
                </>
              )}
            </button>
          )}
        </div>

        {/* Delete button */}
        <button
          onClick={() => setShowDeleteDialog(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-red-50 text-red-700 text-sm font-medium rounded-md hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 transition-colors border border-red-200"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
          </svg>
          Delete Element
        </button>
      </div>

      {/* Delete Confirm Dialog */}
      <DeleteConfirmDialog
        isOpen={showDeleteDialog}
        elementKey={element.key}
        onConfirm={handleDelete}
        onCancel={() => setShowDeleteDialog(false)}
      />
    </div>
  );
}