import { ActiveSessionMetadata, RelayContextSnapshot } from '../services/relay/context-snapshot.serializer';

export type SupportedModel = 'claude' | 'gemini';

export type RelaySessionStatus =
  | 'pending'
  | 'capturing'
  | 'injecting'
  | 'completed'
  | 'failed';

export type RelayEventType =
  | 'relay:started'
  | 'relay:snapshot_captured'
  | 'relay:injecting'
  | 'relay:completed'
  | 'relay:failed';

export interface HandoffRequest {
  userId: string;
  personaId?: string;
  sourceModel: SupportedModel;
  targetModel: SupportedModel;
  lmefProfile: import('./lmef.types').LMEFProfile;
  sessionMetadata?: Partial<ActiveSessionMetadata>;
  targetSessionConfig?: Record<string, unknown>;
}

export interface HandoffResult {
  relaySessionId: string;
  status: 'completed' | 'failed';
  targetSessionHandle: string | null;
  snapshot: RelayContextSnapshot;
  durationMs: number;
  error?: string;
}

export interface RelayEvent {
  type: RelayEventType;
  relaySessionId: string;
  timestamp: string;
  payload?: Record<string, unknown>;
}

export interface RelaySessionSummary {
  id: string;
  userId: string;
  personaId: string | null;
  sourceModel: string;
  targetModel: string;
  status: RelaySessionStatus;
  snapshotHash: string | null;
  errorMessage: string | null;
  startedAt: Date;
  completedAt: Date | null;
  durationMs: number | null;
}

export interface RelayHandoffRequestBody {
  personaId?: string;
  sourceModel: SupportedModel;
  targetModel: SupportedModel;
  lmefProfile: import('./lmef.types').LMEFProfile;
  sessionMetadata?: Partial<ActiveSessionMetadata>;
  targetSessionConfig?: Record<string, unknown>;
}

export interface RelayHandoffResponseBody {
  success: boolean;
  data?: HandoffResult;
  error?: string;
}

export interface RelaySessionResponseBody {
  success: boolean;
  data?: RelaySessionSummary;
  error?: string;
}

export interface RelaySessionListResponseBody {
  success: boolean;
  data?: RelaySessionSummary[];
  error?: string;
}

export interface WebSocketRelayMessage {
  type: 'subscribe' | 'unsubscribe' | 'handoff';
  relaySessionId?: string;
  payload?: HandoffRequest;
}

export interface WebSocketRelayResponse {
  type: 'event' | 'error' | 'ack';
  event?: RelayEvent;
  result?: HandoffResult;
  error?: string;
}