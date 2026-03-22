components/onboarding/OnboardingLayout.tsx
import React from 'react';
import Link from 'next/link';
import { StepIndicator } from './StepIndicator';
import type { OnboardingStep } from '@/lib/onboarding/types';

interface OnboardingLayoutProps {
  currentStep: OnboardingStep;
  children: React.ReactNode;
}

const STEPS: { key: OnboardingStep; label: string }[] = [
  { key: 'signup', label: 'Create Account' },
  { key: 'connect-model', label: 'Connect Model' },
  { key: 'upload-export', label: 'Upload Export' },
  { key: 'extraction-progress', label: 'Processing' },
];

export function OnboardingLayout({
  currentStep,
  children,
}: OnboardingLayoutProps): JSX.Element {
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Header */}
      <header className="w-full bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          {/* Logo / Wordmark */}
          <Link href="/" className="flex items-center gap-2 group" aria-label="BridgeAI home">
            {/* Icon mark */}
            <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-indigo-600 group-hover:bg-indigo-700 transition-colors">
              <svg
                width="18"
                height="18"
                viewBox="0 0 18 18"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path
                  d="M2 13C2 10.2386 4.23858 8 7 8H11C13.7614 8 16 5.76142 16 3"
                  stroke="white"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle cx="2" cy="13" r="2" fill="white" />
                <circle cx="16" cy="3" r="2" fill="white" />
                <circle cx="9" cy="8" r="1.5" fill="white" />
              </svg>
            </div>
            {/* Wordmark */}
            <span className="text-xl font-bold text-gray-900 tracking-tight">
              Bridge<span className="text-indigo-600">AI</span>
            </span>
          </Link>

          {/* Optional: "Already have an account?" */}
          <div className="hidden sm:block text-sm text-gray-500">
            Already have an account?{' '}
            <Link
              href="/login"
              className="text-indigo-600 hover:text-indigo-700 font-medium transition-colors"
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>

      {/* Step Indicator */}
      <div className="w-full bg-white border-b border-gray-100">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <StepIndicator steps={STEPS} currentStep={currentStep} />
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 flex items-start justify-center px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="w-full max-w-lg">
          {/* Card */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 sm:p-8">
            {children}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full bg-white border-t border-gray-200 py-4">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-sm text-gray-500">
          <p>
            Need help?{' '}
            <a
              href="mailto:support@bridgeai.com"
              className="text-indigo-600 hover:text-indigo-700 font-medium transition-colors"
            >
              Contact support
            </a>
          </p>
          <p className="text-gray-400">
            &copy; {new Date().getFullYear()} BridgeAI. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}