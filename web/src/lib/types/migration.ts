export type MigrationStatus =
  | 'pending'
  | 'queued'
  | 'extracting'
  | 'transforming'
  | 'loading'
  | 'validating'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface MigrationJob {
  id: string;
  user_id: string;
  source_model: string;
  target_model?: string;
  status: MigrationStatus;
  progress: number;
  elements_found: number;
  elements_migrated: number;
  elements_skipped: number;
  elements_failed: number;
  error_message?: string;
  source_file_url?: string;
  started_at?: string;
  completed_at?: string;
  created_at: string;
  updated_at: string;
}

export interface MigrationJobCreate {
  source_model: string;
  target_model?: string;
  source_file_url?: string;
  options?: {
    include_types?: string[];
    exclude_types?: string[];
    deduplicate?: boolean;
    dry_run?: boolean;
  };
}

export interface MigrationProgress {
  job_id: string;
  status: MigrationStatus;
  progress: number;
  current_step: string;
  elements_processed: number;
  elements_total: number;
  estimated_remaining_seconds?: number;
}
