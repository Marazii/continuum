app/onboarding/signup/page.tsx
'use client';

import { useRouter } from 'next/navigation';
import { useCallback } from 'react';
import { SignupForm } from '@/components/onboarding/SignupForm';
import { OnboardingLayout } from '@/components/onboarding/OnboardingLayout';
import { saveOnboardingState } from '@/lib/onboarding/storage';

export default function SignupPage() {
  const router = useRouter();

  const handleSuccess = useCallback(
    (result: { userId: string; token: string }) => {
      saveOnboardingState({
        currentStep: 'connect-model',
        userId: result.userId,
        token: result.token,
        connectedModelId: null,
        extractionJobId: null,
        profileId: null,
      });
      router.push('/onboarding/connect-model');
    },
    [router]
  );

  return (
    <OnboardingLayout currentStep="signup">
      <div className="space-y-6">
        <div className="space-y-2 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">
            Create your account
          </h1>
          <p className="text-sm text-gray-500">
            Get started with BridgeAI in just a few steps
          </p>
        </div>
        <SignupForm onSuccess={handleSuccess} />
      </div>
    </OnboardingLayout>
  );
}