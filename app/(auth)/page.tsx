'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MobileTopBar } from '@/components/MobileTopBar';

interface FormState {
  email: string;
  password: string;
  confirmPassword: string;
  name: string;
}

type Step = 'welcome' | 'signup' | 'verify' | 'profile';

const STEPS: Step[] = ['welcome', 'signup', 'verify', 'profile'];

const STEP_TITLES: Record<Step, string> = {
  welcome: 'Welcome',
  signup: 'Create Account',
  verify: 'Verify Email',
  profile: 'Your Profile',
};

function StepIndicator({
  steps,
  currentStep,
}: {
  steps: Step[];
  currentStep: Step;
}) {
  const currentIndex = steps.indexOf(currentStep);
  return (
    <div className="flex items-center justify-center gap-2 mb-6">
      {steps.map((step, index) => (
        <div
          key={step}
          className="flex items-center justify-center min-w-[44px] min-h-[44px]"
        >
          <div
            className={`w-3 h-3 rounded-full transition-colors duration-200 ${
              index <= currentIndex
                ? 'bg-indigo-600'
                : 'bg-gray-300'
            }`}
            aria-label={`Step ${index + 1}: ${step}`}
          />
        </div>
      ))}
    </div>
  );
}

function WelcomeStep({ onNext }: { onNext: () => void }) {
  return (
    <div className="flex flex-col items-center text-center gap-6">
      <div className="w-20 h-20 bg-indigo-100 rounded-full flex items-center justify-center">
        <svg
          className="w-10 h-10 text-indigo-600"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
          />
        </svg>
      </div>

      <div>
        <h1 className="text-2xl font-bold text-gray-900 mb-2">
          Welcome to Continuum
        </h1>
        <p className="text-gray-600 text-sm leading-relaxed">
          Your AI context, privacy, and persona management platform. Take control
          of your data and AI interactions.
        </p>
      </div>

      <ul className="w-full text-left space-y-3">
        {[
          'Manage AI context across platforms',
          'Protect your privacy with PersonaVault',
          'Migrate seamlessly between AI providers',
          'Enterprise-grade security controls',
        ].map((feature) => (
          <li key={feature} className="flex items-start gap-3 text-sm text-gray-700">
            <svg
              className="w-5 h-5 text-indigo-500 mt-0.5 flex-shrink-0"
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
            {feature}
          </li>
        ))}
      </ul>

      <button
        onClick={onNext}
        className="w-full min-h-[44px] bg-indigo-600 text-white rounded-lg font-semibold text-base hover:bg-indigo-700 active:bg-indigo-800 transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
      >
        Get Started
      </button>

      <p className="text-sm text-gray-500">
        Already have an account?{' '}
        <Link
          href="/login"
          className="text-indigo-600 font-medium hover:underline focus:outline-none focus:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}

function SignupStep({
  form,
  onChange,
  onNext,
  onBack,
  loading,
  error,
}: {
  form: FormState;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onNext: () => void;
  onBack: () => void;
  loading: boolean;
  error: string | null;
}) {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900">Create your account</h2>
        <p className="text-sm text-gray-500 mt-1">
          Enter your details to get started
        </p>
      </div>

      {error && (
        <div className="w-full px-4 py-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700" role="alert">
          {error}
        </div>
      )}

      <div className="flex flex-col gap-4">
        <div>
          <label
            htmlFor="name"
            className="block text-sm font-medium text-gray-700 mb-1"
          >
            Full Name
          </label>
          <input
            id="name"
            name="name"
            type="text"
            autoComplete="name"
            value={form.name}
            onChange={onChange}
            placeholder="Jane Doe"
            className="w-full min-h-[44px] px-4 py-2 text-base border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent placeholder-gray-400 bg-white"
          />
        </div>

        <div>
          <label
            htmlFor="email"
            className="block text-sm font-medium text-gray-700 mb-1"
          >
            Email Address
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={onChange}
            placeholder="jane@example.com"
            className="w-full min-h-[44px] px-4 py-2 text-base border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent placeholder-gray-400 bg-white"
          />
        </div>

        <div>
          <label
            htmlFor="password"
            className="block text-sm font-medium text-gray-700 mb-1"
          >
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={onChange}
            placeholder="At least 8 characters"
            className="w-full min-h-[44px] px-4 py-2 text-base border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent placeholder-gray-400 bg-white"
          />
        </div>

        <div>
          <label
            htmlFor="confirmPassword"
            className="block text-sm font-medium text-gray-700 mb-1"
          >
            Confirm Password
          </label>
          <input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            value={form.confirmPassword}
            onChange={onChange}
            placeholder="Repeat your password"
            className="w-full min-h-[44px] px-4 py-2 text-base border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent placeholder-gray-400 bg-white"
          />
        </div>
      </div>

      <div className="flex flex-col gap-3 pt-2">
        <button
          onClick={onNext}
          disabled={loading}
          className="w-full min-h-[44px] bg-indigo-600 text-white rounded-lg font-semibold text-base hover:bg-indigo-700 active:bg-indigo-800 transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {loading ? (
            <>
              <svg
                className="animate-spin h-4 w-4 text-white"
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
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                />
              </svg>
              Creating account…
            </>
          ) : (
            'Create Account'
          )}
        </button>

        <button
          onClick={onBack}
          disabled={loading}
          className="w-full min-h-[44px] bg-white text-gray-700 border border-gray-300 rounded-lg font-medium text-base hover:bg-gray-50 active:bg-gray-100 transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-gray-400 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Back
        </button>
      </div>

      <p className="text-xs text-gray-500 text-center">
        By creating an account you agree to our{' '}
        <Link href="/terms" className="text-indigo-600 hover:underline">
          Terms of Service
        </Link>{' '}
        and{' '}
        <Link href="/privacy-policy" className="text-indigo-600 hover:underline">
          Privacy Policy
        </Link>
        .
      </p>
    </div>
  );
}

function VerifyStep({
  email,
  onNext,
  onBack,
  onResend,
  loading,
}: {
  email: string;
  onNext: () => void;
  onBack: () => void;
  onResend: () => void;
  loading: boolean;
}) {
  const [code, setCode] = useState('');

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900">Verify your email</h2>
        <p className="text-sm text-gray-500 mt-1">
          We sent a 6-digit code to{' '}
          <span className="font-medium text-gray-700 break-all">{email || 'your email'}</span>
        </p>
      </div>

      <div className="w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center mx-auto">
        <svg
          className="w-8 h-8 text-indigo-600"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
          />
        </svg>
      </div>

      <div>
        <label
          htmlFor="verifyCode"
          className="block text-sm font-medium text-gray-700 mb-1"
        >
          Verification Code
        </label>
        <input
          id="verifyCode"
          name="verifyCode"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="000000"
          maxLength={6}
          className="w-full min-h-[44px] px-4 py-2 text-base text-center tracking-widest border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent placeholder-gray-400 bg-white font-mono text-lg"
        />
      </div>

      <div className="flex flex-col gap-3">
        <button
          onClick={onNext}
          disabled={loading || code.length < 6}
          className="w-full min-h-[44px] bg-indigo-600 text-white rounded-lg font-semibold text-base hover:bg-indigo-700 active:bg-indigo-800 transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Verify Email
        </button>

        <button
          onClick={onResend}
          disabled={loading}
          className="w-full min-h-[44px] bg-white text-indigo-600 border border-indigo-300 rounded-lg font-medium text-base hover:bg-indigo-50 active:bg-indigo-100 transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Resend Code
        </button>

        <button
          onClick={onBack}
          disabled={loading}
          className="w-full min-h-[44px] bg-white text-gray-700 border border-gray-300 rounded-lg font-medium text-base hover:bg-gray-50 active:bg-gray-100 transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-gray-400 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Back
        </button>
      </div>
    </div>
  );
}

function ProfileStep({
  onFinish,
  onBack,
  loading,
}: {
  onFinish: () => void;
  onBack: () => void;
  loading: boolean;
}) {
  const [useCase, setUseCase] = useState<string>('');
  const [dragOver, setDragOver] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);

  const useCases = [
    { value: 'personal', label: 'Personal Use', description: 'Manage your personal AI interactions' },
    { value: 'professional', label: 'Professional', description: 'Work and productivity workflows' },
    { value: 'enterprise', label: 'Enterprise', description: 'Team and organization management' },
    { value: 'developer', label: 'Developer', description: 'Build and integrate AI features' },
  ];

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) {
      setAvatarFile(file);
    }
  }

  function handleFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file && file.type.startsWith('image/')) {
      setAvatarFile(file);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900">Set up your profile</h2>
        <p className="text-sm text-gray-500 mt-1">
          Customize your Continuum experience
        </p>
      </div>

      {/* Avatar Upload */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Profile Photo <span className="text-gray-400 font-normal">(optional)</span>
        </label>
        <div
          role="button"
          tabIndex={0}
          aria-label="Upload profile photo"
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { (e.currentTarget.querySelector('input') as HTMLInputElement)?.click(); } }}
          className={`w-full min-h-[80px] border-2 border-dashed rounded-lg flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors duration-150 p-4 ${
            dragOver
              ? 'border-indigo-500 bg-indigo-50'
              : 'border-gray-300 hover:border-indigo-400 hover:bg-gray-50'
          }`}
        >
          {avatarFile ? (
            <div className="flex items-center gap-2 text-sm text-indigo-700">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
              </svg>
              <span className="truncate max-w-[200px]">{avatarFile.name}</span>
            </div>
          ) : (
            <>
              <svg
                className="w-8 h-8 text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                />
              </svg>
              <span className="text-sm text-gray-500 text-center">
                Drag &amp; drop or{' '}
                <span className="text-indigo-600 font-medium">tap to upload</span>
              </span>
              <span className="text-xs text-gray-400">PNG, JPG up to 5MB</span>
            </>
          )}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={handleFileInput}
            tabIndex={-1}
          />
        </div>
      </div>

      {/* Use Case Selection */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Primary Use Case
        </label>
        <div className="grid grid-cols-1 gap-2">
          {useCases.map((uc) => (
            <button
              key={uc.value}
              type="button"
              onClick={() => setUseCase(uc.value)}
              className={`w-full min-h-[44px] text-left px-4 py-3 rounded-lg border-2 transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 ${
                useCase === uc.value
                  ? 'border-indigo-500 bg-indigo-50'
                  : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className={`text-sm font-medium ${useCase === uc.value ? 'text-indigo-700' : 'text-gray-900'}`}>
                    {uc.label}
                  </div>
                  <div className="text-xs text-gray-500 mt-0.5">{uc.description}</div>
                </div>
                {useCase === uc.value && (
                  <svg
                    className="w-5 h-5 text-indigo-600 flex-shrink-0 ml-2"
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
                )}
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3 pt-2">
        <button
          onClick={onFinish}
          disabled={loading}
          className="w-full min-h-[44px] bg-indigo-600 text-white rounded-lg font-semibold text-base hover:bg-indigo-700 active:bg-indigo-800 transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {loading ? (
            <>
              <svg
                className="animate-spin h-4 w-4 text-white"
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
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                />
              </svg>
              Finishing setup…
            </>
          ) : (
            'Complete Setup'
          )}
        </button>

        <button
          onClick={onBack}
          disabled={loading}
          className="w-full min-h-[44px] bg-white text-gray-700 border border-gray-300 rounded-lg font-medium text-base hover:bg-gray-50 active:bg-gray-100 transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-gray-400 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Back
        </button>
      </div>
    </div>
  );
}

export default function AuthPage() {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState<Step>('welcome');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>({
    email: '',
    password: '',
    confirmPassword: '',
    name: '',
  });

  function handleFormChange(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function goToStep(step: Step) {
    setError(null);
    setCurrentStep(step);
  }

  async function handleSignupNext() {
    if (!form.name.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      // Simulate API call
      await new Promise((resolve) => setTimeout(resolve, 1000));
      goToStep('verify');
    } catch {
      setError('Failed to create account. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyNext() {
    setLoading(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 800));
      goToStep('profile');
    } catch {
      setError('Verification failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    setLoading(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 500));
    } finally {
      setLoading(false);
    }
  }

  async function handleFinish() {
    setLoading(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      router.push('/dashboard');
    } catch {
      setError('Setup failed. Please try again.');
      setLoading(false);
    }
  }

  const topBarTitle = STEP_TITLES[currentStep];
  const showBack = currentStep !== 'welcome';

  function handleBack() {
    const idx = STEPS.indexOf(currentStep);
    if (idx > 0) {
      goToStep(STEPS[idx - 1]);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Mobile Top Bar */}
      <MobileTopBar
        title={topBarTitle}
        showBack={showBack}
        backHref={undefined}
      />

      {/* Desktop header — hidden on mobile since MobileTopBar handles it */}
      <header className="hidden md:flex items-center justify-center py-8">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
            <svg
              className="w-5 h-5 text-white"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
              />
            </svg>
          </div>
          <span className="text-xl font-bold text-gray-900">Continuum</span>
        </div>
      </header>

      {/* Main content area */}
      <main
        className="flex-1 flex flex-col items-center justify-start md:justify-center px-4 pt-[72px] pb-8 md:pt-0 md:pb-0"
        id="main-content"
      >
        <div className="w-full max-w-md mx-auto">
          {/* Step indicator */}
          {currentStep !== 'welcome' && (
            <StepIndicator steps={STEPS} currentStep={currentStep} />
          )}

          {/* Card */}
          <div className="w-full bg-white rounded-2xl shadow-sm border border-gray-100 px-4 py-6 md:px-6 md:py-8">
            {currentStep === 'welcome' && (
              <WelcomeStep onNext={() => goToStep('signup')} />
            )}

            {currentStep === 'signup' && (
              <SignupStep
                form={form}
                onChange={handleFormChange}
                onNext={handleSignupNext}
                onBack={handleBack}
                loading={loading}
                error={error}
              />
            )}

            {currentStep === 'verify' && (
              <VerifyStep
                email={form.email}
                onNext={handleVerifyNext}
                onBack={handleBack}
                onResend={handleResend}
                loading={loading}
              />
            )}

            {currentStep === 'profile' && (
              <ProfileStep
                onFinish={handleFinish}
                onBack={handleBack}
                loading={loading}
              />
            )}
          </div>

          {/* Bottom links */}
          <div className="mt-6 text-center">
            <Link
              href="/privacy-policy"
              className="text-xs text-gray-400 hover:text-gray-600 focus:outline-none focus:underline mr-4"
            >
              Privacy Policy
            </Link>
            <Link
              href="/terms"
              className="text-xs text-gray-400 hover:text-gray-600 focus:outline-none focus:underline mr-4"
            >
              Terms of Service
            </Link>
            <Link
              href="/help"
              className="text-xs text-gray-400 hover:text-gray-600 focus:outline-none focus:underline"
            >
              Help
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}