'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { OnboardingLayout } from '@/components/onboarding/OnboardingLayout';
import { UploadExportForm } from '@/components/onboarding/UploadExportForm';
import { loadOnboardingState, saveOnboardingState } from '@/lib/onboarding/storage';
import { OnboardingState } from '@/lib/onboarding/types';

export default function UploadExportPage() {
  const router = useRouter();
  const [state, setState] = useState<OnboardingState | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loaded = loadOnboardingState();

    if (!loaded || !loaded.userId || !loaded.token) {
      router.replace('/onboarding/signup');
      return;
    }

    if (!loaded.connectedModelId) {
      router.replace('/onboarding/connect-model');
      return;
    }

    setState(loaded);
    setIsLoading(false);
  }, [router]);

  function handleSuccess(result: { jobId: string }) {
    if (!state) return;

    const updated: Partial<OnboardingState> = {
      currentStep: 'extraction-progress',
      extractionJobId: result.jobId,
    };

    saveOnboardingState(updated);
    router.push('/onboarding/extraction-progress');
  }

  if (isLoading || !state) {
    return (
      <OnboardingLayout currentStep="upload-export">
        <div className="flex items-center justify-center py-16">
          <div className="flex flex-col items-center gap-3">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
            <p className="text-sm text-gray-500">Loading...</p>
          </div>
        </div>
      </OnboardingLayout>
    );
  }

  return (
    <OnboardingLayout currentStep="upload-export">
      <UploadExportForm
        userId={state.userId!}
        token={state.token!}
        onSuccess={handleSuccess}
      />
    </OnboardingLayout>
  );
}