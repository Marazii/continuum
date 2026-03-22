lib/onboarding/useExtractionPoller.ts
import { useEffect, useRef, useState, useCallback } from 'react';
import { ExtractionJob, EXTRACTION_POLL_INTERVAL_MS, EXTRACTION_MAX_POLL_ATTEMPTS } from './types';
import { getExtractionStatus } from './api';

export interface UseExtractionPollerOptions {
  jobId: string | null;
  token: string | null;
  onComplete: (result: ExtractionJob['result']) => void;
  onError: (message: string) => void;
}

export interface UseExtractionPollerResult {
  job: ExtractionJob | null;
  isPolling: boolean;
  attempts: number;
}

export function useExtractionPoller(options: UseExtractionPollerOptions): UseExtractionPollerResult {
  const { jobId, token, onComplete, onError } = options;

  const [job, setJob] = useState<ExtractionJob | null>(null);
  const [isPolling, setIsPolling] = useState<boolean>(false);
  const [attempts, setAttempts] = useState<number>(0);

  // Use refs for callbacks to avoid stale closures in interval
  const onCompleteRef = useRef(onComplete);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  // Track attempts in a ref so the interval closure always has the latest value
  const attemptsRef = useRef<number>(0);
  const jobRef = useRef<ExtractionJob | null>(null);
  const isStoppedRef = useRef<boolean>(false);

  const stopPolling = useCallback((intervalId: ReturnType<typeof setInterval>) => {
    clearInterval(intervalId);
    isStoppedRef.current = true;
    setIsPolling(false);
  }, []);

  useEffect(() => {
    // Reset state whenever jobId or token changes
    setJob(null);
    setAttempts(0);
    setIsPolling(false);
    attemptsRef.current = 0;
    jobRef.current = null;
    isStoppedRef.current = false;

    if (!jobId || !token) {
      return;
    }

    setIsPolling(true);

    const poll = async (intervalId: ReturnType<typeof setInterval>) => {
      if (isStoppedRef.current) return;

      // Increment attempt count
      attemptsRef.current += 1;
      setAttempts(attemptsRef.current);

      // Check if we've exceeded max attempts
      if (attemptsRef.current > EXTRACTION_MAX_POLL_ATTEMPTS) {
        stopPolling(intervalId);
        onErrorRef.current('Extraction timed out. Please try again.');
        return;
      }

      try {
        const updatedJob = await getExtractionStatus(jobId, token);
        jobRef.current = updatedJob;
        setJob(updatedJob);

        if (updatedJob.status === 'complete') {
          stopPolling(intervalId);
          onCompleteRef.current(updatedJob.result);
        } else if (updatedJob.status === 'failed') {
          stopPolling(intervalId);
          onErrorRef.current(updatedJob.error ?? 'Extraction failed. Please try again.');
        }
      } catch (err: unknown) {
        // On network error, we continue polling unless we've exceeded attempts
        // Log the error but don't stop polling — transient errors are recoverable
        console.error('[useExtractionPoller] Error fetching status:', err);

        // If we've hit a hard limit of failures, stop
        if (attemptsRef.current >= EXTRACTION_MAX_POLL_ATTEMPTS) {
          stopPolling(intervalId);
          const errorMessage =
            err instanceof Error
              ? err.message
              : (err as { message?: string })?.message ?? 'Failed to fetch extraction status.';
          onErrorRef.current(errorMessage);
        }
      }
    };

    // We need a way to pass intervalId into the poll function before the interval starts.
    // Use a ref to hold the interval ID so poll() can access it.
    let intervalId: ReturnType<typeof setInterval>;

    const wrappedPoll = () => {
      poll(intervalId);
    };

    // Trigger an immediate first poll before the interval fires
    // Use a slight defer to ensure intervalId is assigned first
    const immediateTimeoutId = setTimeout(() => {
      poll(intervalId);
    }, 0);

    intervalId = setInterval(wrappedPoll, EXTRACTION_POLL_INTERVAL_MS);

    return () => {
      clearTimeout(immediateTimeoutId);
      clearInterval(intervalId);
      isStoppedRef.current = true;
      setIsPolling(false);
    };
  }, [jobId, token, stopPolling]);

  return {
    job,
    isPolling,
    attempts,
  };
}