components/onboarding/ConnectModelForm.tsx
import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { connectModelSchema } from '@/lib/onboarding/validation';
import { connectModel } from '@/lib/onboarding/api';
import { ConnectModelFormValues, ConnectedModel } from '@/lib/onboarding/types';

interface ConnectModelFormProps {
  userId: string;
  token: string;
  onSuccess: (model: ConnectedModel) => void;
}

const MODEL_OPTIONS: { value: ConnectModelFormValues['modelType']; label: string; description: string; icon: string }[] = [
  {
    value: 'chatgpt',
    label: 'ChatGPT',
    description: 'OpenAI GPT-3.5 / GPT-4',
    icon: '🤖',
  },
  {
    value: 'claude',
    label: 'Claude',
    description: 'Anthropic Claude 2 / 3',
    icon: '🧠',
  },
  {
    value: 'gemini',
    label: 'Gemini',
    description: 'Google Gemini Pro / Ultra',
    icon: '✨',
  },
  {
    value: 'perplexity',
    label: 'Perplexity',
    description: 'Perplexity AI',
    icon: '🔍',
  },
];

export function ConnectModelForm({ userId, token, onSuccess }: ConnectModelFormProps): JSX.Element {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<ConnectModelFormValues>({
    resolver: zodResolver(connectModelSchema),
    defaultValues: {
      modelType: undefined,
      displayName: '',
    },
  });

  const selectedModelType = watch('modelType');

  const handleModelTypeSelect = (modelType: ConnectModelFormValues['modelType']) => {
    setValue('modelType', modelType, { shouldValidate: true });

    // Auto-populate display name if empty
    const currentDisplayName = watch('displayName');
    if (!currentDisplayName) {
      const option = MODEL_OPTIONS.find((o) => o.value === modelType);
      if (option) {
        setValue('displayName', option.label, { shouldValidate: false });
      }
    }
  };

  const onSubmit = async (values: ConnectModelFormValues) => {
    setIsSubmitting(true);
    setServerError(null);

    try {
      const model = await connectModel({ ...values, userId }, token);
      onSuccess(model);
    } catch (err: unknown) {
      const error = err as { message?: string; status?: number };
      setServerError(error?.message ?? 'Failed to connect model. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate aria-label="Connect LLM model form">
      <div className="space-y-6">
        {/* Section: Model Type */}
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-3">
            Select your AI model <span className="text-red-500" aria-hidden="true">*</span>
          </label>

          {/* Hidden input for react-hook-form registration */}
          <input
            type="hidden"
            {...register('modelType')}
          />

          <div
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
            role="radiogroup"
            aria-label="AI model type"
            aria-required="true"
          >
            {MODEL_OPTIONS.map((option) => {
              const isSelected = selectedModelType === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => handleModelTypeSelect(option.value)}
                  className={[
                    'flex items-start gap-3 rounded-xl border-2 p-4 text-left transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2',
                    isSelected
                      ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600'
                      : 'border-gray-200 bg-white hover:border-indigo-300 hover:bg-gray-50',
                  ].join(' ')}
                >
                  <span className="text-2xl leading-none mt-0.5" aria-hidden="true">
                    {option.icon}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={[
                        'text-sm font-semibold',
                        isSelected ? 'text-indigo-700' : 'text-gray-800',
                      ].join(' ')}
                    >
                      {option.label}
                    </p>
                    <p
                      className={[
                        'mt-0.5 text-xs',
                        isSelected ? 'text-indigo-600' : 'text-gray-500',
                      ].join(' ')}
                    >
                      {option.description}
                    </p>
                  </div>
                  {isSelected && (
                    <span className="ml-auto shrink-0 text-indigo-600" aria-hidden="true">
                      <svg
                        className="h-5 w-5"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                        aria-hidden="true"
                      >
                        <path
                          fillRule="evenodd"
                          d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                          clipRule="evenodd"
                        />
                      </svg>
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {errors.modelType && (
            <p className="mt-2 text-sm text-red-600" role="alert" id="modelType-error">
              {errors.modelType.message}
            </p>
          )}
        </div>

        {/* Section: Display Name */}
        <div>
          <label
            htmlFor="displayName"
            className="block text-sm font-semibold text-gray-700 mb-1"
          >
            Connection display name <span className="text-red-500" aria-hidden="true">*</span>
          </label>
          <p className="text-xs text-gray-500 mb-2">
            Give this connection a friendly name so you can identify it later.
          </p>
          <input
            id="displayName"
            type="text"
            autoComplete="off"
            placeholder="e.g. My ChatGPT Account"
            aria-describedby={errors.displayName ? 'displayName-error' : undefined}
            aria-invalid={!!errors.displayName}
            maxLength={60}
            className={[
              'block w-full rounded-lg border px-3.5 py-2.5 text-sm text-gray-900 placeholder-gray-400 shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-0',
              errors.displayName
                ? 'border-red-400 focus:ring-red-400'
                : 'border-gray-300 focus:border-indigo-500',
            ].join(' ')}
            {...register('displayName')}
          />
          {errors.displayName && (
            <p className="mt-1.5 text-sm text-red-600" role="alert" id="displayName-error">
              {errors.displayName.message}
            </p>
          )}
        </div>

        {/* Server error */}
        {serverError && (
          <div
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            role="alert"
            aria-live="assertive"
          >
            <div className="flex items-start gap-2">
              <svg
                className="mt-0.5 h-4 w-4 shrink-0 text-red-500"
                fill="currentColor"
                viewBox="0 0 20 20"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                  clipRule="evenodd"
                />
              </svg>
              <span>{serverError}</span>
            </div>
          </div>
        )}

        {/* Submit button */}
        <button
          type="submit"
          disabled={isSubmitting}
          aria-disabled={isSubmitting}
          className={[
            'flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-sm transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2',
            isSubmitting
              ? 'cursor-not-allowed bg-indigo-400'
              : 'bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800',
          ].join(' ')}
        >
          {isSubmitting ? (
            <>
              <svg
                className="h-4 w-4 animate-spin"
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
                  d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                />
              </svg>
              Connecting…
            </>
          ) : (
            'Connect model'
          )}
        </button>

        {/* Helper note */}
        <p className="text-center text-xs text-gray-400">
          You can add more connections later from your account settings.
        </p>
      </div>
    </form>
  );
}