components/persona-vault/PersonaCreateForm.tsx
import React, { useState, useRef, KeyboardEvent } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { personaApi } from '@/lib/api/personas';
import { Persona } from '@/types/persona';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';

// ─── Zod Schema ──────────────────────────────────────────────────────────────

const personaCreateSchema = z.object({
  name: z
    .string()
    .min(2, 'Name must be at least 2 characters')
    .max(50, 'Name must be at most 50 characters'),
  avatarColor: z.string().min(1, 'Please select a color'),
  communicationStyle: z.enum(['formal', 'casual', 'technical', 'concise']),
  responseLength: z.enum(['brief', 'balanced', 'detailed']),
  focusDomains: z
    .array(z.string())
    .max(10, 'You can add at most 10 focus domains'),
  avoidTopics: z
    .array(z.string())
    .max(10, 'You can add at most 10 topics to avoid'),
  customSystemNote: z
    .string()
    .max(500, 'Custom note must be at most 500 characters'),
});

type PersonaCreateFormValues = z.infer<typeof personaCreateSchema>;

// ─── Constants ───────────────────────────────────────────────────────────────

const PRESET_COLORS = [
  '#6366F1', // indigo
  '#10B981', // emerald
  '#F59E0B', // amber
  '#EF4444', // red
  '#8B5CF6', // violet
  '#06B6D4', // cyan
];

const COMMUNICATION_STYLE_OPTIONS: {
  value: PersonaCreateFormValues['communicationStyle'];
  label: string;
  description: string;
}[] = [
  { value: 'formal', label: 'Formal', description: 'Professional, structured tone' },
  { value: 'casual', label: 'Casual', description: 'Relaxed, conversational tone' },
  { value: 'technical', label: 'Technical', description: 'Precise, jargon-friendly' },
  { value: 'concise', label: 'Concise', description: 'Short, direct answers' },
];

const RESPONSE_LENGTH_OPTIONS: {
  value: PersonaCreateFormValues['responseLength'];
  label: string;
  description: string;
}[] = [
  { value: 'brief', label: 'Brief', description: 'Short, to the point' },
  { value: 'balanced', label: 'Balanced', description: 'Enough detail without overload' },
  { value: 'detailed', label: 'Detailed', description: 'Thorough, comprehensive responses' },
];

// ─── Sub-components ───────────────────────────────────────────────────────────

interface FieldErrorProps {
  message?: string;
}

const FieldError: React.FC<FieldErrorProps> = ({ message }) => {
  if (!message) return null;
  return (
    <p className="mt-1 text-sm text-red-500" role="alert">
      {message}
    </p>
  );
};

interface FieldLabelProps {
  htmlFor?: string;
  required?: boolean;
  children: React.ReactNode;
}

const FieldLabel: React.FC<FieldLabelProps> = ({ htmlFor, required, children }) => (
  <label
    htmlFor={htmlFor}
    className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
  >
    {children}
    {required && <span className="ml-1 text-red-500">*</span>}
  </label>
);

// ─── Tag Input Component ──────────────────────────────────────────────────────

interface TagInputProps {
  value: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
  maxTags?: number;
  id?: string;
  hasError?: boolean;
}

const TagInput: React.FC<TagInputProps> = ({
  value,
  onChange,
  placeholder = 'Type and press Enter or comma',
  maxTags = 10,
  id,
  hasError,
}) => {
  const [inputValue, setInputValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const addTag = (raw: string) => {
    const tag = raw.trim();
    if (!tag) return;
    if (value.includes(tag)) return;
    if (value.length >= maxTags) return;
    onChange([...value, tag]);
    setInputValue('');
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(inputValue);
    } else if (e.key === 'Backspace' && inputValue === '' && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  const handleBlur = () => {
    if (inputValue.trim()) {
      addTag(inputValue);
    }
  };

  const removeTag = (index: number) => {
    const newTags = [...value];
    newTags.splice(index, 1);
    onChange(newTags);
  };

  return (
    <div
      className={`flex flex-wrap gap-2 min-h-[42px] w-full rounded-lg border px-3 py-2 bg-white dark:bg-gray-800 cursor-text focus-within:ring-2 focus-within:ring-indigo-500 focus-within:border-indigo-500 transition-colors ${
        hasError
          ? 'border-red-400'
          : 'border-gray-300 dark:border-gray-600'
      }`}
      onClick={() => inputRef.current?.focus()}
    >
      {value.map((tag, index) => (
        <span
          key={`${tag}-${index}`}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300"
        >
          {tag}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              removeTag(index);
            }}
            className="hover:text-indigo-900 dark:hover:text-indigo-100 transition-colors ml-0.5"
            aria-label={`Remove ${tag}`}
          >
            <svg className="w-3 h-3" viewBox="0 0 20 20" fill="currentColor">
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
        ref={inputRef}
        id={id}
        type="text"
        value={inputValue}
        onChange={(e) => setInputValue(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
        placeholder={value.length === 0 ? placeholder : ''}
        className="flex-1 min-w-[120px] bg-transparent text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 outline-none"
        disabled={value.length >= maxTags}
      />
      {value.length >= maxTags && (
        <span className="text-xs text-gray-400 self-center">Max {maxTags}</span>
      )}
    </div>
  );
};

// ─── Color Picker Component ───────────────────────────────────────────────────

interface ColorPickerProps {
  value: string;
  onChange: (color: string) => void;
  hasError?: boolean;
}

const ColorPicker: React.FC<ColorPickerProps> = ({ value, onChange, hasError }) => {
  const [customColor, setCustomColor] = useState('');
  const customInputRef = useRef<HTMLInputElement>(null);

  const handleCustomChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setCustomColor(val);
    if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
      onChange(val);
    }
  };

  const handleNativeColorChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange(e.target.value);
    setCustomColor(e.target.value);
  };

  return (
    <div className={`space-y-3 ${hasError ? 'p-2 rounded-lg border border-red-400' : ''}`}>
      {/* Preset swatches */}
      <div className="flex items-center gap-2 flex-wrap">
        {PRESET_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            onClick={() => {
              onChange(color);
              setCustomColor('');
            }}
            className={`w-8 h-8 rounded-full transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 ${
              value === color
                ? 'ring-2 ring-offset-2 ring-gray-900 dark:ring-white scale-110'
                : 'hover:scale-105'
            }`}
            style={{ backgroundColor: color }}
            aria-label={`Select color ${color}`}
            aria-pressed={value === color}
          />
        ))}

        {/* Native color picker */}
        <div className="relative">
          <button
            type="button"
            onClick={() => customInputRef.current?.click()}
            className={`w-8 h-8 rounded-full border-2 border-dashed border-gray-300 dark:border-gray-600 flex items-center justify-center hover:border-gray-400 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 ${
              value && !PRESET_COLORS.includes(value)
                ? 'ring-2 ring-offset-2 ring-gray-900 dark:ring-white scale-110'
                : ''
            }`}
            style={
              value && !PRESET_COLORS.includes(value)
                ? { backgroundColor: value }
                : {}
            }
            aria-label="Pick custom color"
          >
            {(!value || PRESET_COLORS.includes(value)) && (
              <svg
                className="w-4 h-4 text-gray-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 4v16m8-8H4"
                />
              </svg>
            )}
          </button>
          <input
            ref={customInputRef}
            type="color"
            value={value && !PRESET_COLORS.includes(value) ? value : '#000000'}
            onChange={handleNativeColorChange}
            className="sr-only"
            aria-label="Custom color picker"
          />
        </div>
      </div>

      {/* Selected color preview */}
      {value && (
        <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
          <span
            className="inline-block w-4 h-4 rounded-full flex-shrink-0"
            style={{ backgroundColor: value }}
          />
          <span className="font-mono text-xs">{value.toUpperCase()}</span>
        </div>
      )}
    </div>
  );
};

// ─── Step Indicator ───────────────────────────────────────────────────────────

interface StepIndicatorProps {
  currentStep: number;
  totalSteps: number;
  steps: string[];
}

const StepIndicator: React.FC<StepIndicatorProps> = ({ currentStep, totalSteps, steps }) => (
  <div className="flex items-center gap-0 mb-8">
    {steps.map((step, index) => {
      const stepNumber = index + 1;
      const isCompleted = stepNumber < currentStep;
      const isCurrent = stepNumber === currentStep;

      return (
        <React.Fragment key={step}>
          <div className="flex flex-col items-center">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold transition-all ${
                isCompleted
                  ? 'bg-indigo-600 text-white'
                  : isCurrent
                  ? 'bg-indigo-600 text-white ring-4 ring-indigo-100 dark:ring-indigo-900/40'
                  : 'bg-gray-200 dark:bg-gray-700 text-gray-500 dark:text-gray-400'
              }`}
            >
              {isCompleted ? (
                <svg className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor">
                  <path
                    fillRule="evenodd"
                    d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                    clipRule="evenodd"
                  />
                </svg>
              ) : (
                stepNumber
              )}
            </div>
            <span
              className={`mt-1 text-xs font-medium ${
                isCurrent
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : isCompleted
                  ? 'text-gray-600 dark:text-gray-400'
                  : 'text-gray-400 dark:text-gray-500'
              }`}
            >
              {step}
            </span>
          </div>

          {index < totalSteps - 1 && (
            <div
              className={`flex-1 h-0.5 mx-2 mb-4 transition-colors ${
                isCompleted
                  ? 'bg-indigo-600'
                  : 'bg-gray-200 dark:bg-gray-700'
              }`}
            />
          )}
        </React.Fragment>
      );
    })}
  </div>
);

// ─── Main Form Component ──────────────────────────────────────────────────────

export interface PersonaCreateFormProps {
  onSuccess: (persona: Persona) => void;
  onCancel: () => void;
}

type FormStep = 1 | 2 | 3;

const FORM_STEPS = ['Identity', 'Preferences', 'Refinement'];

export const PersonaCreateForm: React.FC<PersonaCreateFormProps> = ({
  onSuccess,
  onCancel,
}) => {
  const [currentStep, setCurrentStep] = useState<FormStep>(1);
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    control,
    watch,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<PersonaCreateFormValues>({
    resolver: zodResolver(personaCreateSchema),
    defaultValues: {
      name: '',
      avatarColor: PRESET_COLORS[0],
      communicationStyle: 'balanced' as any,
      responseLength: 'balanced',
      focusDomains: [],
      avoidTopics: [],
      customSystemNote: '',
    },
    mode: 'onChange',
  });

  const customSystemNote = watch('customSystemNote');
  const personaName = watch('name');
  const avatarColor = watch('avatarColor');

  const mutation = useMutation({
    mutationFn: (values: PersonaCreateFormValues) =>
      personaApi.createPersona({
        name: values.name,
        preferences: {
          communicationStyle: values.communicationStyle,
          responseLength: values.responseLength,
          focusDomains: values.focusDomains,
          avoidTopics: values.avoidTopics,
          customSystemNote: values.customSystemNote,
        },
      }),
    onSuccess: (persona) => {
      queryClient.invalidateQueries({ queryKey: ['personas'] });
      onSuccess(persona);
    },
  });

  // Step validation fields map
  const stepFields: Record<FormStep, (keyof PersonaCreateFormValues)[]> = {
    1: ['name', 'avatarColor'],
    2: ['communicationStyle', 'responseLength'],
    3: ['focusDomains', 'avoidTopics', 'customSystemNote'],
  };

  const handleNext = async () => {
    const valid = await trigger(stepFields[currentStep]);
    if (valid) {
      setCurrentStep((prev) => Math.min(prev + 1, 3) as FormStep);
    }
  };

  const handleBack = () => {
    setCurrentStep((prev) => Math.max(prev - 1, 1) as FormStep);
  };

  const onSubmit = (values: PersonaCreateFormValues) => {
    mutation.mutate(values);
  };

  // Generate initials from name
  const initials = personaName
    ? personaName
        .split(' ')
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? '')
        .join('')
    : '?';

  return (
    <div className="w-full max-w-2xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
          Create New Persona
        </h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Define a persona with its own communication profile and knowledge focus.
        </p>
      </div>

      {/* Step Indicator */}
      <StepIndicator
        currentStep={currentStep}
        totalSteps={FORM_STEPS.length}
        steps={FORM_STEPS}
      />

      {/* Form */}
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        {/* ── Step 1: Identity ── */}
        {currentStep === 1 && (
          <div className="space-y-6">
            {/* Avatar Preview */}
            <div className="flex items-center gap-4 p-4 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-gray-200 dark:border-gray-700">
              <div
                className="w-16 h-16 rounded-full flex items-center justify-center text-white text-xl font-bold flex-shrink-0 transition-colors"
                style={{ backgroundColor: avatarColor || PRESET_COLORS[0] }}
              >
                {initials}
              </div>
              <div>
                <p className="font-semibold text-gray-900 dark:text-white">
                  {personaName || 'Your Persona'}
                </p>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  Preview of how your persona will appear
                </p>
              </div>
            </div>

            {/* Name Field */}
            <div>
              <FieldLabel htmlFor="persona-name" required>
                Persona Name
              </FieldLabel>
              <input
                id="persona-name"
                type="text"
                placeholder="e.g. Work Professional, Creative Writer..."
                {...register('name')}
                className={`w-full rounded-lg border px-4 py-2.5 text-sm text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-colors ${
                  errors.name
                    ? 'border-red-400'
                    : 'border-gray-300 dark:border-gray-600'
                }`}
              />
              <FieldError message={errors.name?.message} />
            </div>

            {/* Avatar Color Field */}
            <div>
              <FieldLabel required>Avatar Color</FieldLabel>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">
                Choose a color to distinguish this persona visually.
              </p>
              <Controller
                name="avatarColor"
                control={control}
                render={({ field }) => (
                  <ColorPicker
                    value={field.value}
                    onChange={field.onChange}
                    hasError={!!errors.avatarColor}
                  />
                )}
              />
              <FieldError message={errors.avatarColor?.message} />
            </div>
          </div>
        )}

        {/* ── Step 2: Communication Preferences ── */}
        {currentStep === 2 && (
          <div className="space-y-6">
            {/* Communication Style */}
            <div>
              <FieldLabel htmlFor="communication-style">
                Communication Style
              </FieldLabel>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
                How should this persona communicate with you?
              </p>
              <div className="grid grid-cols-2 gap-3">
                {COMMUNICATION_STYLE_OPTIONS.map((option) => (
                  <label
                    key={option.value}
                    className="relative cursor-pointer"
                  >
                    <input
                      type="radio"
                      value={option.value}
                      {...register('communicationStyle')}
                      className="sr-only peer"
                    />
                    <div className="flex flex-col p-4 rounded-xl border-2 transition-all peer-checked:border-indigo-500 peer-checked:bg-indigo-50 dark:peer-checked:bg-indigo-900/20 border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600 bg-white dark:bg-gray-800">
                      <span className="font-semibold text-sm text-gray-900 dark:text-white">
                        {option.label}
                      </span>
                      <span className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        {option.description}
                      </span>
                      <div className="absolute top-3 right-3 w-4 h-4 rounded-full border-2 border-gray-300 peer-checked:border-indigo-500 peer-checked:bg-indigo-500 transition-all hidden peer-checked:block" />
                    </div>
                    <div className="absolute top-3 right-3 w-4 h-4 rounded-full border-2 border-gray-300 dark:border-gray-600 peer-checked:border-indigo-500 peer-checked:bg-indigo-500 transition-all" />
                  </label>
                ))}
              </div>
              <FieldError message={errors.communicationStyle?.message} />
            </div>

            {/* Response Length */}
            <div>
              <FieldLabel>Response Length</FieldLabel>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
                Preferred depth of responses for this persona.
              </p>
              <div className="flex gap-3">
                {RESPONSE_LENGTH_OPTIONS.map((option) => (
                  <label
                    key={option.value}
                    className="flex-1 relative cursor-pointer"
                  >
                    <input
                      type="radio"
                      value={option.value}
                      {...register('responseLength')}
                      className="sr-only peer"
                    />
                    <div className="flex flex-col items-center p-4 rounded-xl border-2 transition-all peer-checked:border-indigo-500 peer-checked:bg-indigo-50 dark:peer-checked:bg-indigo-900/20 border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600 bg-white dark:bg-gray-800 text-center">
                      {/* Length visual indicator */}
                      <div className="flex items-end gap-0.5 mb-2 h-6">
                        {option.value === 'brief' && (
                          <>
                            <div className="w-1.5 h-3 bg-current rounded-sm" />
                            <div className="w-1.5 h-4 bg-current rounded-sm opacity-40" />
                            <div className="w-1.5 h-5 bg-current rounded-sm opacity-20" />
                          </>
                        )}
                        {option.value === 'balanced' && (
                          <>
                            <div className="w-1.5 h-3 bg-current rounded-sm" />
                            <div className="w-1.5 h-4 bg-current rounded-sm" />
                            <div className="w-1.5 h-5 bg-current rounded-sm opacity-40" />
                          </>
                        )}
                        {option.value === 'detailed' && (
                          <>
                            <div className="w-1.5 h-3 bg-current rounded-sm" />
                            <div className="w-1.5 h-4 bg-current rounded-sm" />
                            <div className="w-1.5 h-5 bg-current rounded-sm" />
                          </>
                        )}
                      </div>
                      <span className="font-semibold text-sm text-gray-900 dark:text-white">
                        {option.label}
                      </span>
                      <span className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 leading-tight">
                        {option.description}
                      </span>
                    </div>
                  </label>
                ))}
              </div>
              <FieldError message={errors.responseLength?.message} />
            </div>
          </div>
        )}

        {/* ── Step 3: Refinement ── */}
        {currentStep === 3 && (
          <div className="space-y-6">
            {/* Focus Domains */}
            <div>
              <FieldLabel htmlFor="focus-domains">
                Focus Domains
              </FieldLabel>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">
                Topics this persona specializes in (press Enter or comma to add, max 10).
              </p>
              <Controller
                name="focusDomains"
                control={control}
                render={({ field }) => (
                  <TagInput
                    id="focus-domains"
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="e.g. engineering, finance, law..."
                    maxTags={10}
                    hasError={!!errors.focusDomains}
                  />
                )}
              />
              <FieldError message={errors.focusDomains?.message} />
            </div>

            {/* Avoid Topics */}
            <div>
              <FieldLabel htmlFor="avoid-topics">
                Topics to Avoid
              </FieldLabel>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">
                Topics this persona should steer clear of (press Enter or comma to add, max 10).
              </p>
              <Controller
                name="avoidTopics"
                control={control}
                render={({ field }) => (
                  <TagInput
                    id="avoid-topics"
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="e.g. politics, sports..."
                    maxTags={10}
                    hasError={!!errors.avoidTopics}
                  />
                )}
              />
              <FieldError message={errors.avoidTopics?.message} />
            </div>

            {/* Custom System Note */}
            <div>
              <FieldLabel htmlFor="custom-system-note">
                Custom System Note
              </FieldLabel>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">
                An optional instruction injected into this persona's LMEF context.
              </p>
              <div className="relative">
                <textarea
                  id="custom-system-note"
                  rows={4}
                  placeholder="e.g. Always structure responses with bullet points. Assume I have an engineering background."
                  {...register('customSystemNote')}
                  className={`w-full rounded-lg border px-4 py-2.5 text-sm text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-colors resize-none ${
                    errors.customSystemNote
                      ? 'border-red-400'
                      : 'border-gray-300 dark:border-gray-600'
                  }`}
                />
                <div
                  className={`absolute bottom-2 right-3 text-xs ${
                    (customSystemNote?.length ?? 0) > 450
                      ? 'text-red-500'
                      : (customSystemNote?.length ?? 0) > 350
                      ? 'text-amber-500'
                      : 'text-gray-400'
                  }`}
                >
                  {customSystemNote?.length ?? 0}/500
                </div>
              </div>
              <FieldError message={errors.customSystemNote?.message} />
            </div>

            {/* Summary Preview */}
            <div className="p-4 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700">
              <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">
                Persona Summary
              </h3>
              <div className="flex items-center gap-3 mb-3">
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-bold flex-shrink-0"
                  style={{ backgroundColor: avatarColor || PRESET_COLORS[0] }}
                >
                  {initials}
                </div>
                <div>
                  <p className="font-semibold text-sm text-gray-900 dark:text-white">
                    {personaName || 'Unnamed Persona'}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Ready to be created
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="flex gap-1">
                  <span className="text-gray-500 dark:text-gray-400">Style:</span>
                  <span className="text-gray-900 dark:text-white capitalize font-medium">
                    {watch('communicationStyle')}
                  </span>
                </div>
                <div className="flex gap-1">
                  <span className="text-gray-500 dark:text-gray-400">Length:</span>
                  <span className="text-gray-900 dark:text-white capitalize font-medium">
                    {watch('responseLength')}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Mutation Error */}
        {mutation.isError && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800">
            <p className="text-sm text-red-600 dark:text-red-400 flex items-center gap-2">
              <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor">
                <path
                  fillRule="evenodd"
                  d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                  clipRule="evenodd"
                />
              </svg>
              Failed to create persona. Please try again.
            </p>
          </div>
        )}

        {/* Navigation Buttons */}
        <div className="flex items-center justify-between mt-8 pt-6 border-t border-gray-200 dark:border-gray-700">
          <div>
            {currentStep > 1 ? (
              <button
                type="button"
                onClick={handleBack}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
              >
                <svg className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor">
                  <path
                    fillRule="evenodd"
                    d="M9.707 16.707a1 1 0 01-1.414 0l-6-6a1 1 0 010-1.414l6-6a1 1 0 011.414 1.414L5.414 9H17a1 1 0 110 2H5.414l4.293 4.293a1 1 0 010 1.414z"
                    clipRule="evenodd"
                  />
                </svg>
                Back
              </button>
            ) : (
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex items-center px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white transition-colors"
              >
                Cancel
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            {/* Step dots */}
            <div className="flex gap-1.5 mr-2">
              {([1, 2, 3] as FormStep[]).map((step) => (
                <div
                  key={step}
                  className={`w-1.5 h-1.5 rounded-full transition-all ${
                    step === currentStep
                      ? 'bg-indigo-600 w-4'
                      : step < currentStep
                      ? 'bg-indigo-400'
                      : 'bg-gray-300 dark:bg-gray-600'
                  }`}
                />
              ))}
            </div>

            {currentStep < 3 ? (
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 transition-colors"
              >
                Continue
                <svg className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor">
                  <path
                    fillRule="evenodd"
                    d="M10.293 3.293a1 1 0 011.414 0l6 6a1 1 0 010 1.414l-6 6a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-4.293-4.293a1 1 0 010-1.414z"
                    clipRule="evenodd"
                  />
                </svg>
              </button>
            ) : (
              <button
                type="submit"
                disabled={isSubmitting || mutation.isPending}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
              >
                {(isSubmitting || mutation.isPending) ? (
                  <>
                    <Spinner size="sm" color="white" />
                    Creating...
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor">
                      <path
                        fillRule="evenodd"
                        d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                        clipRule="evenodd"
                      />
                    </svg>
                    Create Persona
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};

export default PersonaCreateForm;