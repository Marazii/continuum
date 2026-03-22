'use client';

import React, { useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { PersonaPreferences } from '@/types/persona';
import { personaApi } from '@/lib/api/personas';

// ---------------------------------------------------------------------------
// Zod schema
// ---------------------------------------------------------------------------

const preferencesSchema = z.object({
  communicationStyle: z.enum(['formal', 'casual', 'technical', 'concise']),
  responseLength: z.enum(['brief', 'balanced', 'detailed']),
  focusDomains: z.array(z.string()).max(10, 'Maximum 10 focus domains'),
  avoidTopics: z.array(z.string()).max(10, 'Maximum 10 avoid topics'),
  customSystemNote: z
    .string()
    .max(500, 'Custom system note must be 500 characters or fewer'),
});

type PreferencesFormValues = z.infer<typeof preferencesSchema>;

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface PersonaPreferencesFormProps {
  personaId: string;
  initialPreferences: PersonaPreferences;
  onSaved: (prefs: PersonaPreferences) => void;
}

// ---------------------------------------------------------------------------
// Toast helper (inline, lightweight)
// ---------------------------------------------------------------------------

function showToast(message: string, type: 'success' | 'error' = 'success') {
  if (typeof window === 'undefined') return;
  const container = document.getElementById('toast-container') ?? (() => {
    const el = document.createElement('div');
    el.id = 'toast-container';
    el.style.cssText =
      'position:fixed;bottom:1.5rem;right:1.5rem;z-index:9999;display:flex;flex-direction:column;gap:0.5rem;';
    document.body.appendChild(el);
    return el;
  })();

  const toast = document.createElement('div');
  toast.style.cssText = `
    padding: 0.75rem 1.25rem;
    border-radius: 0.5rem;
    font-size: 0.875rem;
    font-weight: 500;
    color: #fff;
    background-color: ${type === 'success' ? '#16a34a' : '#dc2626'};
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    transition: opacity 0.3s ease;
  `;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// ---------------------------------------------------------------------------
// TagInput component
// ---------------------------------------------------------------------------

interface TagInputProps {
  value: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
  maxTags?: number;
  error?: string;
  id?: string;
}

function TagInput({
  value,
  onChange,
  placeholder = 'Type and press Enter or comma',
  maxTags = 10,
  error,
  id,
}: TagInputProps) {
  const [inputVal, setInputVal] = React.useState('');

  function addTag(raw: string) {
    const trimmed = raw.trim().toLowerCase();
    if (!trimmed) return;
    if (value.includes(trimmed)) return;
    if (value.length >= maxTags) return;
    onChange([...value, trimmed]);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(inputVal);
      setInputVal('');
    } else if (e.key === 'Backspace' && inputVal === '' && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  }

  function handleBlur() {
    if (inputVal.trim()) {
      addTag(inputVal);
      setInputVal('');
    }
  }

  function removeTag(tag: string) {
    onChange(value.filter((t) => t !== tag));
  }

  return (
    <div className="flex flex-col gap-1">
      <div
        className={`flex flex-wrap gap-1.5 min-h-[42px] w-full rounded-md border px-3 py-2 text-sm bg-white focus-within:ring-2 focus-within:ring-indigo-500 focus-within:border-indigo-500 ${
          error ? 'border-red-400' : 'border-gray-300'
        }`}
      >
        {value.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 rounded-full bg-indigo-100 text-indigo-800 px-2.5 py-0.5 text-xs font-medium"
          >
            {tag}
            <button
              type="button"
              onClick={() => removeTag(tag)}
              className="text-indigo-500 hover:text-indigo-700 focus:outline-none"
              aria-label={`Remove ${tag}`}
            >
              <svg className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                <path
                  fillRule="evenodd"
                  d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                  clipRule="evenodd"
                />
              </svg>
            </button>
          </span>
        ))}
        <input
          id={id}
          type="text"
          value={inputVal}
          onChange={(e) => setInputVal(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
          placeholder={value.length === 0 ? placeholder : ''}
          className="flex-1 min-w-[120px] outline-none text-sm bg-transparent text-gray-700 placeholder-gray-400"
          disabled={value.length >= maxTags}
        />
      </div>
      {value.length >= maxTags && (
        <p className="text-xs text-amber-600">Maximum {maxTags} tags reached.</p>
      )}
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function PersonaPreferencesForm({
  personaId,
  initialPreferences,
  onSaved,
}: PersonaPreferencesFormProps) {
  const queryClient = useQueryClient();

  const defaultValues: PreferencesFormValues = {
    communicationStyle: initialPreferences.communicationStyle,
    responseLength: initialPreferences.responseLength,
    focusDomains: initialPreferences.focusDomains ?? [],
    avoidTopics: initialPreferences.avoidTopics ?? [],
    customSystemNote: initialPreferences.customSystemNote ?? '',
  };

  const {
    register,
    control,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<PreferencesFormValues>({
    resolver: zodResolver(preferencesSchema),
    defaultValues,
  });

  // Keep form in sync if initialPreferences changes externally
  useEffect(() => {
    reset({
      communicationStyle: initialPreferences.communicationStyle,
      responseLength: initialPreferences.responseLength,
      focusDomains: initialPreferences.focusDomains ?? [],
      avoidTopics: initialPreferences.avoidTopics ?? [],
      customSystemNote: initialPreferences.customSystemNote ?? '',
    });
  }, [
    initialPreferences.communicationStyle,
    initialPreferences.responseLength,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    JSON.stringify(initialPreferences.focusDomains),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    JSON.stringify(initialPreferences.avoidTopics),
    initialPreferences.customSystemNote,
    reset,
  ]);

  const customSystemNote = watch('customSystemNote');

  const mutation = useMutation<PersonaPreferences, Error, Partial<PersonaPreferences>>({
    mutationFn: (data) => personaApi.updatePreferences(personaId, data),
    onSuccess: (savedPrefs) => {
      queryClient.invalidateQueries({ queryKey: ['personas'] });
      queryClient.invalidateQueries({ queryKey: ['persona', personaId] });
      reset({
        communicationStyle: savedPrefs.communicationStyle,
        responseLength: savedPrefs.responseLength,
        focusDomains: savedPrefs.focusDomains ?? [],
        avoidTopics: savedPrefs.avoidTopics ?? [],
        customSystemNote: savedPrefs.customSystemNote ?? '',
      });
      showToast('Preferences saved successfully', 'success');
      onSaved(savedPrefs);
    },
    onError: (err) => {
      const message =
        (err as any)?.response?.data?.message ?? err.message ?? 'Failed to save preferences';
      showToast(message, 'error');
    },
  });

  function onSubmit(data: PreferencesFormValues) {
    mutation.mutate(data as Partial<PersonaPreferences>);
  }

  const communicationStyleOptions: {
    value: PersonaPreferences['communicationStyle'];
    label: string;
    description: string;
  }[] = [
    { value: 'formal', label: 'Formal', description: 'Professional, structured language' },
    { value: 'casual', label: 'Casual', description: 'Relaxed, conversational tone' },
    { value: 'technical', label: 'Technical', description: 'Precise, domain-specific terminology' },
    { value: 'concise', label: 'Concise', description: 'Direct, minimal verbosity' },
  ];

  const responseLengthOptions: {
    value: PersonaPreferences['responseLength'];
    label: string;
    description: string;
  }[] = [
    { value: 'brief', label: 'Brief', description: 'Short, to-the-point answers' },
    { value: 'balanced', label: 'Balanced', description: 'Moderate detail with context' },
    { value: 'detailed', label: 'Detailed', description: 'Comprehensive, in-depth explanations' },
  ];

  const isSaving = isSubmitting || mutation.isPending;

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="space-y-8"
      aria-label="Persona preferences form"
    >
      {/* ------------------------------------------------------------------ */}
      {/* Communication Style                                                 */}
      {/* ------------------------------------------------------------------ */}
      <fieldset>
        <legend className="block text-sm font-semibold text-gray-900 mb-3">
          Communication Style
        </legend>
        <p className="text-xs text-gray-500 mb-3">
          Controls how the AI formulates its responses for this persona.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {communicationStyleOptions.map((opt) => (
            <label
              key={opt.value}
              className="relative flex cursor-pointer rounded-lg border bg-white p-4 shadow-sm focus-within:ring-2 focus-within:ring-indigo-500 hover:border-indigo-400 transition-colors"
            >
              <input
                type="radio"
                value={opt.value}
                {...register('communicationStyle')}
                className="sr-only"
              />
              <span className="flex flex-1 flex-col">
                <span className="block text-sm font-medium text-gray-900">{opt.label}</span>
                <span className="mt-1 flex items-center text-xs text-gray-500">
                  {opt.description}
                </span>
              </span>
              <CommunicationStyleRadioIndicator
                fieldName="communicationStyle"
                value={opt.value}
                watch={watch}
              />
            </label>
          ))}
        </div>
        {errors.communicationStyle && (
          <p className="mt-1.5 text-xs text-red-500" role="alert">
            {errors.communicationStyle.message}
          </p>
        )}
      </fieldset>

      {/* ------------------------------------------------------------------ */}
      {/* Response Length                                                     */}
      {/* ------------------------------------------------------------------ */}
      <fieldset>
        <legend className="block text-sm font-semibold text-gray-900 mb-3">
          Response Length
        </legend>
        <p className="text-xs text-gray-500 mb-3">
          Sets the default verbosity level for AI responses.
        </p>
        <div className="flex flex-col sm:flex-row gap-3">
          {responseLengthOptions.map((opt) => (
            <label
              key={opt.value}
              className="relative flex flex-1 cursor-pointer rounded-lg border bg-white p-4 shadow-sm focus-within:ring-2 focus-within:ring-indigo-500 hover:border-indigo-400 transition-colors"
            >
              <input
                type="radio"
                value={opt.value}
                {...register('responseLength')}
                className="sr-only"
              />
              <span className="flex flex-1 flex-col">
                <span className="block text-sm font-medium text-gray-900">{opt.label}</span>
                <span className="mt-1 text-xs text-gray-500">{opt.description}</span>
              </span>
              <ResponseLengthRadioIndicator
                fieldName="responseLength"
                value={opt.value}
                watch={watch}
              />
            </label>
          ))}
        </div>
        {errors.responseLength && (
          <p className="mt-1.5 text-xs text-red-500" role="alert">
            {errors.responseLength.message}
          </p>
        )}
      </fieldset>

      {/* ------------------------------------------------------------------ */}
      {/* Focus Domains                                                       */}
      {/* ------------------------------------------------------------------ */}
      <div>
        <label
          htmlFor="focusDomains"
          className="block text-sm font-semibold text-gray-900 mb-1"
        >
          Focus Domains
        </label>
        <p className="text-xs text-gray-500 mb-2">
          Domains the AI should prioritise knowledge in. Press{' '}
          <kbd className="rounded border border-gray-300 bg-gray-100 px-1 py-0.5 text-xs font-mono">
            Enter
          </kbd>{' '}
          or{' '}
          <kbd className="rounded border border-gray-300 bg-gray-100 px-1 py-0.5 text-xs font-mono">
            ,
          </kbd>{' '}
          to add. Max 10.
        </p>
        <Controller
          control={control}
          name="focusDomains"
          render={({ field }) => (
            <TagInput
              id="focusDomains"
              value={field.value}
              onChange={field.onChange}
              placeholder="e.g. engineering, finance, law"
              maxTags={10}
              error={errors.focusDomains?.message}
            />
          )}
        />
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* Avoid Topics                                                        */}
      {/* ------------------------------------------------------------------ */}
      <div>
        <label
          htmlFor="avoidTopics"
          className="block text-sm font-semibold text-gray-900 mb-1"
        >
          Avoid Topics
        </label>
        <p className="text-xs text-gray-500 mb-2">
          Topics the AI should avoid or deprioritise. Max 10.
        </p>
        <Controller
          control={control}
          name="avoidTopics"
          render={({ field }) => (
            <TagInput
              id="avoidTopics"
              value={field.value}
              onChange={field.onChange}
              placeholder="e.g. politics, sports"
              maxTags={10}
              error={errors.avoidTopics?.message}
            />
          )}
        />
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* Custom System Note                                                  */}
      {/* ------------------------------------------------------------------ */}
      <div>
        <label
          htmlFor="customSystemNote"
          className="block text-sm font-semibold text-gray-900 mb-1"
        >
          Custom System Note
        </label>
        <p className="text-xs text-gray-500 mb-2">
          Free-text instruction injected into the LMEF profile for this persona. Max 500 characters.
        </p>
        <div className="relative">
          <textarea
            id="customSystemNote"
            rows={4}
            maxLength={500}
            placeholder="Enter any additional instructions for this persona…"
            className={`block w-full rounded-md border px-3 py-2 text-sm text-gray-700 placeholder-gray-400 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 resize-none ${
              errors.customSystemNote ? 'border-red-400' : 'border-gray-300'
            }`}
            {...register('customSystemNote')}
            aria-describedby="customSystemNote-count"
          />
          <p
            id="customSystemNote-count"
            className={`absolute bottom-2 right-3 text-xs tabular-nums ${
              (customSystemNote?.length ?? 0) >= 500
                ? 'text-red-500 font-semibold'
                : (customSystemNote?.length ?? 0) >= 450
                ? 'text-amber-500'
                : 'text-gray-400'
            }`}
          >
            {customSystemNote?.length ?? 0} / 500
          </p>
        </div>
        {errors.customSystemNote && (
          <p className="mt-1 text-xs text-red-500" role="alert">
            {errors.customSystemNote.message}
          </p>
        )}
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* Form actions                                                        */}
      {/* ------------------------------------------------------------------ */}
      <div className="flex items-center justify-between pt-4 border-t border-gray-200">
        <span className="text-xs text-gray-400">
          {isDirty ? (
            <span className="inline-flex items-center gap-1 text-amber-600">
              <svg
                className="h-3.5 w-3.5"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z"
                />
              </svg>
              Unsaved changes
            </span>
          ) : mutation.isSuccess ? (
            <span className="inline-flex items-center gap-1 text-green-600">
              <svg
                className="h-3.5 w-3.5"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4.5 12.75l6 6 9-13.5"
                />
              </svg>
              All changes saved
            </span>
          ) : (
            'No changes'
          )}
        </span>

        <button
          type="submit"
          disabled={!isDirty || isSaving}
          className={`inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 ${
            !isDirty || isSaving
              ? 'bg-indigo-300 cursor-not-allowed'
              : 'bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800'
          }`}
        >
          {isSaving ? (
            <>
              <svg
                className="h-4 w-4 animate-spin"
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
              Saving…
            </>
          ) : (
            <>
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
                  d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
                />
              </svg>
              Save Changes
            </>
          )}
        </button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Radio indicator helpers (avoids hooks-in-render issues)
// ---------------------------------------------------------------------------

interface RadioIndicatorProps {
  fieldName: 'communicationStyle' | 'responseLength';
  value: string;
  watch: ReturnType<typeof useForm<PreferencesFormValues>>['watch'];
}

function CommunicationStyleRadioIndicator({ value, watch }: RadioIndicatorProps) {
  const selected = watch('communicationStyle') === value;
  return (
    <span
      className={`pointer-events-none mt-0.5 ml-2 h-5 w-5 flex-shrink-0 rounded-full border-2 flex items-center justify-center ${
        selected ? 'border-indigo-600' : 'border-gray-300'
      }`}
      aria-hidden="true"
    >
      {selected && <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" />}
    </span>
  );
}

function ResponseLengthRadioIndicator({ value, watch }: RadioIndicatorProps) {
  const selected = watch('responseLength') === value;
  return (
    <span
      className={`pointer-events-none mt-0.5 ml-2 h-5 w-5 flex-shrink-0 rounded-full border-2 flex items-center justify-center ${
        selected ? 'border-indigo-600' : 'border-gray-300'
      }`}
      aria-hidden="true"
    >
      {selected && <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" />}
    </span>
  );
}