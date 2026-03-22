app/onboarding/layout.tsx
import React from 'react';
import { OnboardingLayout } from '@/components/onboarding/OnboardingLayout';
import { OnboardingErrorBoundary } from '@/components/onboarding/OnboardingErrorBoundary';
import type { OnboardingStep } from '@/lib/onboarding/types';

interface OnboardingLayoutProps {
  children: React.ReactNode;
  params?: Record<string, string>;
}

/**
 * Next.js App Router layout for all /onboarding/* pages.
 *
 * We cannot read the current pathname inside a Server Component's layout,
 * so we derive the active step from the children's URL via a client wrapper.
 * The individual page components are responsible for telling OnboardingLayout
 * which step is active by using the <OnboardingShell> client wrapper exported
 * from this file, OR we simply hard-code the shell here and let each page
 * override the step via context.
 *
 * Design decision: use a React context so any child page can declare its own
 * current step without coupling the layout to the route segment name.
 */

export default function Layout({ children }: OnboardingLayoutProps) {
  return (
    <OnboardingErrorBoundary>
      <OnboardingStepProvider>
        {children}
      </OnboardingStepProvider>
    </OnboardingErrorBoundary>
  );
}

// ---------------------------------------------------------------------------
// Step context – lets individual page components set the active step
// ---------------------------------------------------------------------------

'use client';

import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
} from 'react';
import { usePathname } from 'next/navigation';
import { ONBOARDING_STEPS } from '@/lib/onboarding/types';

type SetStep = (step: OnboardingStep) => void;

interface OnboardingStepContextValue {
  currentStep: OnboardingStep;
  setCurrentStep: SetStep;
}

const OnboardingStepContext = createContext<OnboardingStepContextValue>({
  currentStep: 'signup',
  setCurrentStep: () => {},
});

export function useOnboardingStep(): OnboardingStepContextValue {
  return useContext(OnboardingStepContext);
}

/**
 * Derives the active step from the current pathname so pages don't need to
 * manually call setCurrentStep — it happens automatically on navigation.
 */
function deriveStepFromPathname(pathname: string): OnboardingStep {
  // pathname examples:
  //   /onboarding
  //   /onboarding/signup
  //   /onboarding/connect-model
  //   /onboarding/upload-export
  //   /onboarding/extraction-progress
  const segment = pathname.split('/').pop() ?? '';

  if ((ONBOARDING_STEPS as readonly string[]).includes(segment)) {
    return segment as OnboardingStep;
  }

  return 'signup';
}

function OnboardingStepProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [currentStep, setCurrentStep] = useState<OnboardingStep>(() =>
    deriveStepFromPathname(pathname)
  );

  // Keep step in sync when the user navigates (back/forward) without an
  // explicit setCurrentStep call from the page component.
  useEffect(() => {
    const derived = deriveStepFromPathname(pathname);
    setCurrentStep(derived);
  }, [pathname]);

  const handleSetStep = useCallback<SetStep>((step) => {
    setCurrentStep(step);
  }, []);

  return (
    <OnboardingStepContext.Provider
      value={{ currentStep, setCurrentStep: handleSetStep }}
    >
      <OnboardingLayoutShell currentStep={currentStep}>
        {children}
      </OnboardingLayoutShell>
    </OnboardingStepContext.Provider>
  );
}

function OnboardingLayoutShell({
  currentStep,
  children,
}: {
  currentStep: OnboardingStep;
  children: React.ReactNode;
}) {
  return (
    <OnboardingLayout currentStep={currentStep}>
      {children}
    </OnboardingLayout>
  );
}