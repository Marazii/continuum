'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ConnectModelForm } from '@/components/onboarding/ConnectModelForm';
import { OnboardingLayout } from '@/components/onboarding/OnboardingLayout';
import { OnboardingErrorBoundary } from '@/components/onboarding/OnboardingErrorBoundary';
import { loadOnboardingState, saveOnboardingState } from '@/lib/onboarding/storage';
import type { ConnectedModel } from '@/lib/onboarding/types';

export default function ConnectModelPage() {
  const router = useRouter();
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const state = loadOnboardingState();
    if (!state || !state.userId || !state.token) {
      router.replace('/onboarding/signup');
      return;
    }
    setIsReady(true);
  }, [router]);

  function handleSuccess(result: ConnectedModel) {
    saveOnboardingState({
      connectedModelId: result.modelId,
      currentStep: 'upload-export',
    });
    router.push('/onboarding/upload-export');
  }

  if (!isReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
      </div>
    );
  }

  return (
    <OnboardingErrorBoundary>
      <OnboardingLayout currentStep="connect-model">
        <ConnectModelForm onSuccess={handleSuccess} />
      </OnboardingLayout>
    </OnboardingErrorBoundary>
  );
}