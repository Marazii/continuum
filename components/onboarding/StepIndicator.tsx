import React from 'react';
import { OnboardingStep, ONBOARDING_STEPS } from '@/lib/onboarding/types';
import { CheckIcon } from '@heroicons/react/24/solid';

interface StepIndicatorProps {
  steps: { key: OnboardingStep; label: string }[];
  currentStep: OnboardingStep;
}

type StepStatus = 'completed' | 'current' | 'future';

function getStepStatus(
  stepKey: OnboardingStep,
  currentStep: OnboardingStep
): StepStatus {
  const stepIndex = ONBOARDING_STEPS.indexOf(stepKey);
  const currentIndex = ONBOARDING_STEPS.indexOf(currentStep);

  if (stepIndex < currentIndex) return 'completed';
  if (stepIndex === currentIndex) return 'current';
  return 'future';
}

interface StepCircleProps {
  status: StepStatus;
  stepNumber: number;
  label: string;
}

function StepCircle({ status, stepNumber, label }: StepCircleProps) {
  const baseClasses =
    'relative z-10 flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold transition-all duration-200 focus:outline-none';

  const statusClasses: Record<StepStatus, string> = {
    completed:
      'bg-indigo-600 text-white shadow-md shadow-indigo-200',
    current:
      'bg-white text-indigo-600 ring-2 ring-indigo-600 ring-offset-2 shadow-md',
    future:
      'bg-white text-gray-400 ring-2 ring-gray-200',
  };

  return (
    <div className={`${baseClasses} ${statusClasses[status]}`} aria-hidden="true">
      {status === 'completed' ? (
        <CheckIcon className="h-5 w-5 text-white" />
      ) : (
        <span>{stepNumber}</span>
      )}
    </div>
  );
}

interface ConnectorLineProps {
  status: StepStatus;
}

function ConnectorLine({ status }: ConnectorLineProps) {
  return (
    <div
      className="relative flex-1 h-0.5 mx-1"
      aria-hidden="true"
    >
      <div className="absolute inset-0 bg-gray-200 rounded-full" />
      <div
        className={`absolute inset-0 rounded-full transition-all duration-300 ${
          status === 'completed' ? 'bg-indigo-600 w-full' : 'bg-indigo-600 w-0'
        }`}
      />
    </div>
  );
}

export function StepIndicator({
  steps,
  currentStep,
}: StepIndicatorProps): JSX.Element {
  return (
    <nav
      aria-label="Onboarding progress"
      className="w-full px-4 py-2"
    >
      <ol className="flex items-center justify-between w-full" role="list">
        {steps.map((step, index) => {
          const status = getStepStatus(step.key, currentStep);
          const isLast = index === steps.length - 1;
          const isActive = status === 'current';

          return (
            <React.Fragment key={step.key}>
              {/* Step item */}
              <li
                className="flex flex-col items-center flex-shrink-0"
                aria-current={isActive ? 'step' : undefined}
              >
                <div className="flex flex-col items-center gap-2">
                  <StepCircle
                    status={status}
                    stepNumber={index + 1}
                    label={step.label}
                  />
                  {/* Label: hidden on xs, visible on md+ */}
                  <span
                    className={`hidden md:block text-xs font-medium text-center leading-tight max-w-[80px] transition-colors duration-200 ${
                      status === 'current'
                        ? 'text-indigo-600'
                        : status === 'completed'
                        ? 'text-gray-700'
                        : 'text-gray-400'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              </li>

              {/* Connector line between steps */}
              {!isLast && (
                <li
                  className="flex-1 flex items-start pt-4 md:pt-4"
                  aria-hidden="true"
                >
                  <ConnectorLine
                    status={
                      getStepStatus(steps[index + 1].key, currentStep) ===
                        'completed' ||
                      ONBOARDING_STEPS.indexOf(currentStep) > index
                        ? 'completed'
                        : 'future'
                    }
                  />
                </li>
              )}
            </React.Fragment>
          );
        })}
      </ol>

      {/* Mobile: show current step label below the stepper */}
      <div className="mt-3 flex justify-center md:hidden">
        {steps.map((step) => {
          const status = getStepStatus(step.key, currentStep);
          if (status !== 'current') return null;
          return (
            <span
              key={step.key}
              className="text-sm font-medium text-indigo-600"
              aria-live="polite"
            >
              {step.label}
            </span>
          );
        })}
      </div>

      {/* Screen reader only: announce current step position */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {(() => {
          const currentIndex = ONBOARDING_STEPS.indexOf(currentStep);
          const currentLabel = steps.find((s) => s.key === currentStep)?.label ?? currentStep;
          return `Step ${currentIndex + 1} of ${steps.length}: ${currentLabel}`;
        })()}
      </div>
    </nav>
  );
}

export default StepIndicator;