export type ConsentStatus = 'consented' | 'pending' | 'withdrawn' | 'unknown';

export type TimelineAction =
  | 'migration_started'
  | 'migration_completed'
  | 'migration_failed'
  | 'context_edited'
  | 'context_deleted'
  | 'context_redacted'
  | 'consent_given'
  | 'consent_withdrawn';

export interface TimelineEntry {
  id: string;
  action: TimelineAction;
  model: string;
  element: string | null;
  timestamp: string;
  consent_status: ConsentStatus;
  metadata: TimelineEntryMetadata;
}

export interface TimelineEntryMetadata {
  source?: 'migration_history' | 'user_edits_log' | 'consent';
  migration_id?: string;
  source_model?: string;
  target_model?: string;
  status?: string;
  element_path?: string;
  persona_id?: string | null;
}

export interface TimelineResponse {
  entries: TimelineEntry[];
  total: number;
  user_id: string;
}

export interface MigrationRow {
  id: string;
  source_model: string;
  target_model: string;
  status: string;
  created_at: string;
  updated_at: string;
  persona_id: string | null;
}

export interface EditLogRow {
  action: string;
  element_path?: string;
  element_id?: string;
  old_value?: unknown;
  new_value?: unknown;
  timestamp: string;
  model_context?: string;
}

export interface LmefConsent {
  given_at: string;
  withdrawn_at?: string;
  scope: string[];
  version: string;
}