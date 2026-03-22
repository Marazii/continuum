export interface RestoreRequest {
  snapshotId: string;
  dryRun?: boolean;
}

export interface PropagationResult {
  connectedModelId: string;
  provider: string;
  status: 'success' | 'failed' | 'skipped';
  error?: string;
}

export interface RestoreLogEntry {
  id: string;
  adminId: string;
  employeeId: string;
  snapshotId: string;
  preRestoreVersionId: string | null;
  propagationResults: PropagationResult[];
  status: 'success' | 'partial' | 'failed';
  errorMessage?: string;
  createdAt: string;
}

export interface RestoreJobResult {
  restoreLogId: string;
  employeeId: string;
  snapshotId: string;
  preRestoreVersionId: string | null;
  propagationResults: PropagationResult[];
  status: 'success' | 'partial' | 'failed';
  restoredAt: string;
}

export interface DryRunResult {
  employeeId: string;
  snapshotId: string;
  snapshotCreatedAt: string;
  activeProfileUpdatedAt: string;
  connectedModelCount: number;
  valid: boolean;
  validationErrors: string[];
}