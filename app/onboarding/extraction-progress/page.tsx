app/onboarding/extraction-progress/page.tsx
'use client';

import { useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { OnboardingLayout } from '@/components/onboarding/OnboardingLayout';
import { ExtractionProgress } from '@/components/onboarding/ExtractionProgress';
import { OnboardingErrorBoundary } from '@/components/onboarding/OnboardingErrorBoundary';
import { loadOnboardingState, saveOnboardingState, clearOnboardingState } from '@/lib/onboarding/storage';
import { ExtractionJob } from '@/lib/onboarding/types';

export default function ExtractionProgressPage() {
  const router = useRouter();

  const state = loadOnboardingState();

  useEffect(() => {
    if (!state?.userId || !state?.token) {
      router.replace('/onboarding/signup');
      return;
    }
    if (!state?.extractionJobId) {
      router.replace('/onboarding/upload-export');
      return;
    }
  }, []);

  const handleComplete = useCallback(
    (result: ExtractionJob['result']) => {
      if (result?.profileId) {
        saveOnboardingState({ profileId: result.profileId });
      }
      // Onboarding complete — clear state and navigate to dashboard or success page
      clearOnboardingState();
      router.push('/dashboard');
    },
    [router]
  );

  const handleError = useCallback(
    (_message: string) => {
      // Stay on page; ExtractionProgress handles displaying the error
    },
    []
  );

  const handleRetry = useCallback(() => {
    router.replace('/onboarding/upload-export');
  }, [router]);

  if (!state?.userId || !state?.token || !state?.extractionJobId) {
    return null;
  }

  return (
    <OnboardingErrorBoundary>
      <OnboardingLayout currentStep="extraction-progress">
        <ExtractionProgress
          jobId={state.extractionJobId}
          token={state.token}
          onComplete={handleComplete}
          onError={handleError}
          onRetry={handleRetry}
        />
      </OnboardingLayout>
    </OnboardingErrorBoundary>
  );
}