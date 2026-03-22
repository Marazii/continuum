components/onboarding/ExtractionProgress.tsx
import React, { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle, XCircle, Loader2, AlertCircle, ChevronRight } from 'lucide-react';
import { useExtractionPoller } from '@/lib/onboarding/useExtractionPoller';
import { ExtractionJob } from '@/lib/onboarding/types';

interface ExtractionProgressProps {
  jobId: string | null;
  token: string | null;
  onComplete: (result: ExtractionJob['result']) => void;
  onError?: (message: string) => void;
  onRetry?: () => void;
}

interface ProgressStage {
  label: string;
  description: string;
  minProgress: number;
  maxProgress: number;
}

const PROGRESS_STAGES: ProgressStage[] = [
  {
    label: 'Queued',
    description: 'Your export file is queued for processing',
    minProgress: 0,
    maxProgress: 5,
  },
  {
    label: 'Parsing',
    description: 'Reading and parsing your conversation data',
    minProgress: 5,
    maxProgress: 30,
  },
  {
    label: 'Extracting',
    description: 'Extracting knowledge and insights from your conversations',
    minProgress: 30,
    maxProgress: 70,
  },
  {
    label: 'Building Profile',
    description: 'Building your personal AI profile',
    minProgress: 70,
    maxProgress: 95,
  },
  {
    label: 'Finalizing',
    description: 'Finalizing and saving your profile',
    minProgress: 95,
    maxProgress: 100,
  },
];

function getCurrentStage(progress: number, status: ExtractionJob['status']): ProgressStage {
  if (status === 'complete') {
    return PROGRESS_STAGES[PROGRESS_STAGES.length - 1];
  }
  for (let i = PROGRESS_STAGES.length - 1; i >= 0; i--) {
    if (progress >= PROGRESS_STAGES[i].minProgress) {
      return PROGRESS_STAGES[i];
    }
  }
  return PROGRESS_STAGES[0];
}

function formatElapsedTime(seconds: number): string {
  if (seconds < 60) {
    return `${seconds}s`;
  }
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}m ${remainingSeconds}s`;
}

function ProgressBar({ progress, status }: { progress: number; status: ExtractionJob['status'] }) {
  const clampedProgress = Math.min(100, Math.max(0, progress));

  const getBarColor = () => {
    if (status === 'failed') return 'bg-red-500';
    if (status === 'complete') return 'bg-green-500';
    return 'bg-indigo-600';
  };

  return (
    <div className="w-full" role="progressbar" aria-valuenow={clampedProgress} aria-valuemin={0} aria-valuemax={100} aria-label="Extraction progress">
      <div className="flex justify-between items-center mb-2">
        <span className="text-sm font-medium text-gray-700">
          {status === 'complete' ? 'Complete' : status === 'failed' ? 'Failed' : `${clampedProgress}%`}
        </span>
        <span className="text-sm text-gray-500">
          {status === 'complete' ? '100%' : `${clampedProgress}%`}
        </span>
      </div>
      <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
        <div
          className={`h-3 rounded-full transition-all duration-700 ease-out ${getBarColor()} ${
            status === 'processing' ? 'relative overflow-hidden' : ''
          }`}
          style={{ width: `${status === 'complete' ? 100 : clampedProgress}%` }}
        >
          {status === 'processing' && (
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-[shimmer_1.5s_infinite]" />
          )}
        </div>
      </div>
    </div>
  );
}

function StageList({ progress, status }: { progress: number; status: ExtractionJob['status'] }) {
  return (
    <div className="space-y-2 mt-6">
      {PROGRESS_STAGES.map((stage, index) => {
        const isComplete = status === 'complete' || progress > stage.maxProgress;
        const isCurrent =
          status !== 'complete' &&
          status !== 'failed' &&
          progress >= stage.minProgress &&
          progress <= stage.maxProgress;
        const isFailed = status === 'failed' && isCurrent;

        return (
          <div
            key={stage.label}
            className={`flex items-start gap-3 p-3 rounded-lg transition-colors ${
              isCurrent ? 'bg-indigo-50 border border-indigo-200' : ''
            }`}
            aria-current={isCurrent ? 'step' : undefined}
          >
            <div className="flex-shrink-0 mt-0.5">
              {isComplete ? (
                <CheckCircle className="w-5 h-5 text-green-500" aria-label="Complete" />
              ) : isFailed ? (
                <XCircle className="w-5 h-5 text-red-500" aria-label="Failed" />
              ) : isCurrent ? (
                <Loader2 className="w-5 h-5 text-indigo-600 animate-spin" aria-label="In progress" />
              ) : (
                <div className="w-5 h-5 rounded-full border-2 border-gray-300" aria-label="Pending" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p
                className={`text-sm font-medium ${
                  isComplete
                    ? 'text-green-700'
                    : isCurrent
                    ? 'text-indigo-700'
                    : 'text-gray-400'
                }`}
              >
                {stage.label}
              </p>
              {isCurrent && (
                <p className="text-xs text-indigo-600 mt-0.5">{stage.description}</p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function SuccessCard({ result, onContinue }: { result: ExtractionJob['result']; onContinue: () => void }) {
  return (
    <div className="text-center py-4" role="status" aria-live="polite">
      <div className="flex justify-center mb-4">
        <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
          <CheckCircle className="w-10 h-10 text-green-500" aria-hidden="true" />
        </div>
      </div>
      <h3 className="text-xl font-semibold text-gray-900 mb-2">Extraction Complete!</h3>
      <p className="text-gray-600 mb-2">Your AI profile has been successfully created.</p>
      {result && (
        <div className="inline-flex items-center gap-2 bg-green-50 border border-green-200 rounded-lg px-4 py-2 mb-6">
          <span className="text-sm text-green-700 font-medium">
            {result.elementCount.toLocaleString()} knowledge elements extracted
          </span>
        </div>
      )}
      <button
        onClick={onContinue}
        className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-indigo-600 text-white font-semibold rounded-lg hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 transition-colors"
        aria-label="Continue to your profile"
      >
        View Your Profile
        <ChevronRight className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}

function ErrorCard({
  message,
  attempts,
  maxAttempts,
  onRetry,
}: {
  message: string;
  attempts: number;
  maxAttempts: number;
  onRetry?: () => void;
}) {
  const isTimeout = attempts >= maxAttempts;

  return (
    <div className="text-center py-4" role="alert" aria-live="assertive">
      <div className="flex justify-center mb-4">
        <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center">
          <XCircle className="w-10 h-10 text-red-500" aria-hidden="true" />
        </div>
      </div>
      <h3 className="text-xl font-semibold text-gray-900 mb-2">
        {isTimeout ? 'Processing Timed Out' : 'Extraction Failed'}
      </h3>
      <p className="text-gray-600 mb-6">
        {isTimeout
          ? 'The extraction is taking longer than expected. Please try again or contact support.'
          : message || 'An unexpected error occurred during extraction.'}
      </p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-red-600 text-white font-semibold rounded-lg hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 transition-colors"
          aria-label="Retry extraction"
        >
          Try Again
        </button>
      )}
    </div>
  );
}

function TimeoutWarning({ attempts, maxAttempts }: { attempts: number; maxAttempts: number }) {
  const percentUsed = (attempts / maxAttempts) * 100;
  if (percentUsed < 50) return null;

  return (
    <div className="flex items-start gap-3 p-3 bg-amber-50 border border-amber-200 rounded-lg mt-4" role="status">
      <AlertCircle className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" aria-hidden="true" />
      <p className="text-sm text-amber-700">
        Extraction is taking longer than usual. Large exports may take up to 10 minutes.
      </p>
    </div>
  );
}

export function ExtractionProgress({
  jobId,
  token,
  onComplete,
  onError,
  onRetry,
}: ExtractionProgressProps): JSX.Element {
  const router = useRouter();
  const startTimeRef = useRef<number>(Date.now());
  const elapsedRef = useRef<number>(0);
  const [elapsedSeconds, setElapsedSeconds] = React.useState(0);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isComplete, setIsComplete] = React.useState(false);
  const [completedResult, setCompletedResult] = React.useState<ExtractionJob['result'] | null>(null);

  const handleComplete = React.useCallback(
    (result: ExtractionJob['result']) => {
      setIsComplete(true);
      setCompletedResult(result ?? null);
      onComplete(result);
    },
    [onComplete]
  );

  const handleError = React.useCallback(
    (message: string) => {
      setErrorMessage(message);
      if (onError) {
        onError(message);
      }
    },
    [onError]
  );

  const { job, isPolling, attempts } = useExtractionPoller({
    jobId,
    token,
    onComplete: handleComplete,
    onError: handleError,
  });

  // Elapsed time ticker
  useEffect(() => {
    startTimeRef.current = Date.now();
    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTimeRef.current) / 1000);
      setElapsedSeconds(elapsed);
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  const EXTRACTION_MAX_POLL_ATTEMPTS = 300;

  const handleContinue = () => {
    router.push('/dashboard');
  };

  // No jobId provided
  if (!jobId) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <AlertCircle className="w-12 h-12 text-amber-400 mb-4" aria-hidden="true" />
        <h3 className="text-lg font-semibold text-gray-900 mb-2">No Extraction Job Found</h3>
        <p className="text-gray-500 text-sm mb-4">
          It looks like no extraction job was started. Please go back and upload your export.
        </p>
        {onRetry && (
          <button
            onClick={onRetry}
            className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
          >
            Go Back
          </button>
        )}
      </div>
    );
  }

  // Error state (failed job or timeout)
  if (errorMessage || (job?.status === 'failed')) {
    return (
      <ErrorCard
        message={errorMessage || job?.error || 'Extraction failed'}
        attempts={attempts}
        maxAttempts={EXTRACTION_MAX_POLL_ATTEMPTS}
        onRetry={onRetry}
      />
    );
  }

  // Success state
  if (isComplete && completedResult !== undefined) {
    return <SuccessCard result={completedResult} onContinue={handleContinue} />;
  }

  // Job completed via job object directly
  if (job?.status === 'complete' && job.result) {
    return <SuccessCard result={job.result} onContinue={handleContinue} />;
  }

  const progress = job?.progress ?? 0;
  const status = job?.status ?? 'queued';
  const currentStage = getCurrentStage(progress, status);

  return (
    <div className="w-full" aria-live="polite" aria-label="Extraction progress">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-1">
          <Loader2 className="w-5 h-5 text-indigo-600 animate-spin flex-shrink-0" aria-hidden="true" />
          <h3 className="text-lg font-semibold text-gray-900">Processing Your Export</h3>
        </div>
        <p className="text-sm text-gray-500 ml-8">
          {currentStage.description}
        </p>
      </div>

      {/* Progress Bar */}
      <ProgressBar progress={progress} status={status} />

      {/* Elapsed time + attempt info */}
      <div className="flex items-center justify-between mt-2">
        <span className="text-xs text-gray-400">
          Elapsed: {formatElapsedTime(elapsedSeconds)}
        </span>
        {job?.message && (
          <span className="text-xs text-gray-500 italic">{job.message}</span>
        )}
      </div>

      {/* Stage list */}
      <StageList progress={progress} status={status} />

      {/* Timeout warning */}
      <TimeoutWarning attempts={attempts} maxAttempts={EXTRACTION_MAX_POLL_ATTEMPTS} />

      {/* Job ID reference */}
      <div className="mt-6 pt-4 border-t border-gray-100">
        <p className="text-xs text-gray-400 text-center">
          Job ID:{' '}
          <span className="font-mono">{jobId}</span>
        </p>
      </div>
    </div>
  );
}

export default ExtractionProgress;