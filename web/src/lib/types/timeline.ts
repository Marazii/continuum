export type ConsentStatus = 'granted' | 'denied' | 'pending' | 'revoked';

export type TimelineActionType =
  | 'element_created'
  | 'element_updated'
  | 'element_deleted'
  | 'element_shared'
  | 'element_redacted'
  | 'profile_synced'
  | 'handoff_completed'
  | 'migration_completed'
  | 'consent_changed'
  | 'export_requested'
  | 'access_granted'
  | 'access_revoked';

export interface TimelineAction {
  type: TimelineActionType;
  description: string;
  metadata?: Record<string, unknown>;
}

export interface TimelineEntry {
  id: string;
  user_id: string;
  action: TimelineAction;
  actor: 'user' | 'system' | 'model';
  actor_model?: string;
  element_ids?: string[];
  ip_address?: string;
  user_agent?: string;
  created_at: string;
}

export interface ConsentRecord {
  id: string;
  user_id: string;
  scope: string;
  status: ConsentStatus;
  granted_to?: string;
  granted_at?: string;
  revoked_at?: string;
  expires_at?: string;
  created_at: string;
  updated_at: string;
}

export interface TimelineResponse {
  entries: TimelineEntry[];
  total: number;
  page: number;
  per_page: number;
  has_more: boolean;
}
