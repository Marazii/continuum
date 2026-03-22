lib/onboarding/types.ts

export type OnboardingStep =
  | 'signup'
  | 'connect-model'
  | 'upload-export'
  | 'extraction-progress';

export const ONBOARDING_STEPS: OnboardingStep[] = [
  'signup',
  'connect-model',
  'upload-export',
  'extraction-progress',
];

export const ONBOARDING_STEP_LABELS: Record<OnboardingStep, string> = {
  signup: 'Sign Up',
  'connect-model': 'Connect Model',
  'upload-export': 'Upload Export',
  'extraction-progress': 'Processing',
};

export interface OnboardingState {
  currentStep: OnboardingStep;
  userId: string | null;
  token: string | null;
  connectedModelId: string | null;
  extractionJobId: string | null;
  profileId: string | null;
}

export const INITIAL_ONBOARDING_STATE: OnboardingState = {
  currentStep: 'signup',
  userId: null,
  token: null,
  connectedModelId: null,
  extractionJobId: null,
  profileId: null,
};

export interface SignupFormValues {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export type ModelType = 'chatgpt' | 'claude' | 'gemini' | 'perplexity';

export const MODEL_TYPE_LABELS: Record<ModelType, string> = {
  chatgpt: 'ChatGPT',
  claude: 'Claude',
  gemini: 'Gemini',
  perplexity: 'Perplexity',
};

export const SUPPORTED_MODEL_TYPES: ModelType[] = [
  'chatgpt',
  'claude',
  'gemini',
  'perplexity',
];

export interface ConnectModelFormValues {
  modelType: ModelType;
  displayName: string;
}

export type ExtractionStatus = 'queued' | 'processing' | 'complete' | 'failed';

export interface ExtractionResult {
  profileId: string;
  elementCount: number;
}

export interface ExtractionJob {
  jobId: string;
  status: ExtractionStatus;
  progress: number; // 0–100
  message?: string;
  result?: ExtractionResult;
  error?: string;
}

export interface ConnectedModel {
  modelId: string;
  userId: string;
  modelType: string;
  displayName: string;
  createdAt: string;
}

export interface ApiErrorPayload {
  message: string;
  status: number;
}

export class ApiError extends Error {
  public readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export const SUPPORTED_FILE_TYPES = [
  'application/json',
  'text/plain',
  'application/zip',
] as const;

export type SupportedFileType = (typeof SUPPORTED_FILE_TYPES)[number];

export const SUPPORTED_FILE_EXTENSIONS = ['.json', '.txt', '.zip'] as const;

export const MAX_FILE_SIZE_MB = 50;
export const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

export const EXTRACTION_POLL_INTERVAL_MS = 2000;
export const EXTRACTION_MAX_POLL_ATTEMPTS = 300; // 10 minutes at 2s intervals

export const ONBOARDING_SESSION_STORAGE_KEY = 'bridgeai_onboarding';

export interface StepConfig {
  key: OnboardingStep;
  label: string;
  path: string;
  index: number;
}

export const STEP_CONFIGS: StepConfig[] = ONBOARDING_STEPS.map(
  (step, index) => ({
    key: step,
    label: ONBOARDING_STEP_LABELS[step],
    path: `/onboarding/${step}`,
    index,
  })
);

export function getStepIndex(step: OnboardingStep): number {
  return ONBOARDING_STEPS.indexOf(step);
}

export function getNextStep(step: OnboardingStep): OnboardingStep | null {
  const index = getStepIndex(step);
  if (index < 0 || index >= ONBOARDING_STEPS.length - 1) return null;
  return ONBOARDING_STEPS[index + 1];
}

export function getPreviousStep(step: OnboardingStep): OnboardingStep | null {
  const index = getStepIndex(step);
  if (index <= 0) return null;
  return ONBOARDING_STEPS[index - 1];
}

export function isStepCompleted(
  step: OnboardingStep,
  currentStep: OnboardingStep
): boolean {
  return getStepIndex(step) < getStepIndex(currentStep);
}

export function isStepAccessible(
  step: OnboardingStep,
  state: OnboardingState
): boolean {
  const targetIndex = getStepIndex(step);
  const currentIndex = getStepIndex(state.currentStep);

  if (targetIndex <= currentIndex) return true;

  // Additional validation: certain steps require prior state
  if (step === 'connect-model') {
    return state.userId !== null && state.token !== null;
  }
  if (step === 'upload-export') {
    return (
      state.userId !== null &&
      state.token !== null &&
      state.connectedModelId !== null
    );
  }
  if (step === 'extraction-progress') {
    return (
      state.userId !== null &&
      state.token !== null &&
      state.connectedModelId !== null &&
      state.extractionJobId !== null
    );
  }

  return false;
}

export interface RegisterUserParams {
  name: string;
  email: string;
  password: string;
}

export interface RegisterUserResponse {
  userId: string;
  token: string;
}

export interface LoginUserParams {
  email: string;
  password: string;
}

export interface LoginUserResponse {
  userId: string;
  token: string;
}

export interface ConnectModelParams extends ConnectModelFormValues {
  userId: string;
}

export interface UploadExportResponse {
  jobId: string;
}

export interface GetProfileResponse {
  profile: Record<string, unknown>;
  profileId: string;
}