lib/onboarding/storage.ts
import type { OnboardingState, OnboardingStep } from './types';

const KEY = 'bridgeai_onboarding';

const DEFAULT_STATE: OnboardingState = {
  currentStep: 'signup',
  userId: null,
  token: null,
  connectedModelId: null,
  extractionJobId: null,
  profileId: null,
};

function isSSR(): boolean {
  return typeof window === 'undefined';
}

/**
 * Persist a partial onboarding state into sessionStorage,
 * deep-merging with any previously saved value.
 */
export function saveOnboardingState(state: Partial<OnboardingState>): void {
  if (isSSR()) return;

  try {
    const existing = loadOnboardingState();
    const merged: OnboardingState = {
      ...(existing ?? DEFAULT_STATE),
      ...state,
    };
    sessionStorage.setItem(KEY, JSON.stringify(merged));
  } catch (err) {
    // sessionStorage may be unavailable (private browsing quota exceeded, etc.)
    console.warn('[onboarding/storage] Failed to save onboarding state:', err);
  }
}

/**
 * Load the full onboarding state from sessionStorage.
 * Returns `null` if nothing has been stored yet or the data is corrupt.
 */
export function loadOnboardingState(): OnboardingState | null {
  if (isSSR()) return null;

  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw === null) return null;

    const parsed = JSON.parse(raw) as Partial<OnboardingState>;

    // Validate that the parsed object has the expected shape.
    // We do a lightweight structural check rather than a full schema validation
    // so we can gracefully handle state written by older versions of the app.
    const state: OnboardingState = {
      currentStep: isValidStep(parsed.currentStep)
        ? parsed.currentStep
        : DEFAULT_STATE.currentStep,
      userId: typeof parsed.userId === 'string' ? parsed.userId : null,
      token: typeof parsed.token === 'string' ? parsed.token : null,
      connectedModelId:
        typeof parsed.connectedModelId === 'string'
          ? parsed.connectedModelId
          : null,
      extractionJobId:
        typeof parsed.extractionJobId === 'string'
          ? parsed.extractionJobId
          : null,
      profileId:
        typeof parsed.profileId === 'string' ? parsed.profileId : null,
    };

    return state;
  } catch (err) {
    console.warn('[onboarding/storage] Failed to load onboarding state:', err);
    return null;
  }
}

/**
 * Remove the onboarding state from sessionStorage entirely.
 * Should be called when the flow completes or the user restarts.
 */
export function clearOnboardingState(): void {
  if (isSSR()) return;

  try {
    sessionStorage.removeItem(KEY);
  } catch (err) {
    console.warn('[onboarding/storage] Failed to clear onboarding state:', err);
  }
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

const VALID_STEPS: OnboardingStep[] = [
  'signup',
  'connect-model',
  'upload-export',
  'extraction-progress',
];

function isValidStep(value: unknown): value is OnboardingStep {
  return typeof value === 'string' && (VALID_STEPS as string[]).includes(value);
}