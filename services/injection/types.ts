export interface ClaudeInjectionRequest {
  profile_id: string;
  session_label?: string;
  privacy_level?: 'full' | 'anonymized' | 'minimal';
  dry_run?: boolean;
}

export interface ClaudeInjectionResult {
  success: boolean;
  system_prompt: string;
  token_count: number;
  injection_log_id: string;
  claude_session_id?: string;
  error?: string;
}

export interface InjectionLogRecord {
  id: string;
  user_id: string;
  profile_id: string;
  source_model: string;
  target_model: string;
  operation: string;
  status: 'success' | 'failure';
  payload_hash: string;
  error_message?: string;
}

export type PrivacyLevel = 'full' | 'anonymized' | 'minimal';