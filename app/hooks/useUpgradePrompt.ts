app/hooks/useUpgradePrompt.ts
import { useState, useCallback } from 'react';
import { TierGatedError, SubscriptionTier } from '../types/referral';

export interface UpgradePromptState {
  isOpen: boolean;
  requiredTier: SubscriptionTier | null;
  featureName: string | null;
}

export interface UseUpgradePromptReturn {
  upgradePromptState: UpgradePromptState;
  showUpgradePrompt: (requiredTier: SubscriptionTier, featureName: string) => void;
  dismissUpgradePrompt: () => void;
  handleTierGatedError: (error: unknown) => boolean;
  wrapWithUpgradePrompt: <T>(fn: () => Promise<T>) => Promise<T | null>;
}

const INITIAL_STATE: UpgradePromptState = {
  isOpen: false,
  requiredTier: null,
  featureName: null,
};

function isTierGatedError(error: unknown): error is TierGatedError {
  return (
    error !== null &&
    typeof error === 'object' &&
    'tierGated' in error &&
    (error as TierGatedError).tierGated === true &&
    'requiredTier' in error &&
    'featureName' in error
  );
}

function isTierGatedApiResponse(error: unknown): error is { response: { data: TierGatedError } } {
  return (
    error !== null &&
    typeof error === 'object' &&
    'response' in error &&
    (error as { response?: unknown }).response !== null &&
    typeof (error as { response?: unknown }).response === 'object' &&
    'data' in ((error as { response: object }).response as object) &&
    isTierGatedError(
      ((error as { response: { data: unknown } }).response).data
    )
  );
}

export function useUpgradePrompt(): UseUpgradePromptReturn {
  const [upgradePromptState, setUpgradePromptState] = useState<UpgradePromptState>(INITIAL_STATE);

  const showUpgradePrompt = useCallback((requiredTier: SubscriptionTier, featureName: string) => {
    setUpgradePromptState({
      isOpen: true,
      requiredTier,
      featureName,
    });
  }, []);

  const dismissUpgradePrompt = useCallback(() => {
    setUpgradePromptState(INITIAL_STATE);
  }, []);

  const handleTierGatedError = useCallback(
    (error: unknown): boolean => {
      // Direct TierGatedError object
      if (isTierGatedError(error)) {
        showUpgradePrompt(error.requiredTier, error.featureName);
        return true;
      }

      // Axios-style error with response.data
      if (isTierGatedApiResponse(error)) {
        const data = (error as { response: { data: TierGatedError } }).response.data;
        showUpgradePrompt(data.requiredTier, data.featureName);
        return true;
      }

      // Fetch-style: check if error has a data property directly
      if (
        error !== null &&
        typeof error === 'object' &&
        'data' in error &&
        isTierGatedError((error as { data: unknown }).data)
      ) {
        const data = (error as { data: TierGatedError }).data;
        showUpgradePrompt(data.requiredTier, data.featureName);
        return true;
      }

      // Check for errors thrown as plain objects with tierGated flag at top level
      // (e.g., thrown directly from API route handlers parsed by custom fetch wrapper)
      if (
        error !== null &&
        typeof error === 'object' &&
        'tierGated' in error &&
        (error as Record<string, unknown>).tierGated === true
      ) {
        const e = error as Record<string, unknown>;
        const requiredTier = (e.requiredTier as SubscriptionTier) || 'personal';
        const featureName = (e.featureName as string) || 'This feature';
        showUpgradePrompt(requiredTier, featureName);
        return true;
      }

      return false;
    },
    [showUpgradePrompt]
  );

  const wrapWithUpgradePrompt = useCallback(
    async <T>(fn: () => Promise<T>): Promise<T | null> => {
      try {
        return await fn();
      } catch (error: unknown) {
        const handled = handleTierGatedError(error);
        if (!handled) {
          // Re-throw if it's not a tier-gated error so callers can handle it
          throw error;
        }
        return null;
      }
    },
    [handleTierGatedError]
  );

  return {
    upgradePromptState,
    showUpgradePrompt,
    dismissUpgradePrompt,
    handleTierGatedError,
    wrapWithUpgradePrompt,
  };
}

export default useUpgradePrompt;