export type AlertStatus = 'open' | 'acknowledged' | 'dismissed';
export type AlertEventType = 'migration.completed' | 'relay.session.created';

export interface EscalationRules {
  escalate_after_minutes?: number;
  escalate_to_role?: string;
  notify_email?: boolean;
  repeat_threshold_multiplier?: number;
}

export interface AlertRule {
  id: string;
  orgId: string;
  name: string;
  description?: string;
  anomalyThreshold: number;
  confidenceMinimum: number;
  eventTypes: AlertEventType[];
  escalationRules: EscalationRules;
  enabled: boolean;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface AnomalyAlert {
  id: string;
  orgId: string;
  employeeId: string;
  ruleId?: string;
  eventType: AlertEventType;
  eventPayload: Record<string, unknown>;
  anomalyScore: number;
  confidenceScore: number;
  deviationDescription: string;
  dimensionScores: Record<string, number>;
  dominantDimension?: string;
  status: AlertStatus;
  acknowledgedBy?: string;
  acknowledgedAt?: Date;
  escalated: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateAlertRuleDTO {
  name: string;
  description?: string;
  anomalyThreshold?: number;
  confidenceMinimum?: number;
  eventTypes?: AlertEventType[];
  escalationRules?: EscalationRules;
  enabled?: boolean;
}

export interface UpdateAlertRuleDTO extends Partial<CreateAlertRuleDTO> {}

export interface AlertQueryOptions {
  status?: AlertStatus;
  employeeId?: string;
  eventType?: AlertEventType;
  fromDate?: Date;
  toDate?: Date;
  limit?: number;
  offset?: number;
}

export interface AlertAcknowledgeDTO {
  action: 'acknowledge' | 'dismiss';
}

export interface AnomalyDetectionEvent {
  eventType: AlertEventType;
  employeeId: string;
  orgId: string;
  payload: Record<string, unknown>;
  timestamp: Date;
}

export interface DetectionResult {
  alertCreated: boolean;
  alertId?: string;
  anomalyScore: number;
  confidenceScore: number;
  thresholdUsed: number;
  ruleId?: string;
  skippedReason?: string;
}