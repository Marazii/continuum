```typescript
import { BaselineService, BaselineVector, DeviationResult } from './baseline.service';
import { query, transaction } from '../../db/client';
import {
  AlertRule,
  AnomalyAlert,
  AlertStatus,
  AlertEventType,
  CreateAlertRuleDTO,
  UpdateAlertRuleDTO,
  AlertQueryOptions,
  AnomalyDetectionEvent,
  DetectionResult,
  EscalationRules,
} from './anomaly.types';

// ── Helpers ───────────────────────────────────────────────────────────────────

function rowToAlertRule(row: Record<string, unknown>): AlertRule {
  return {
    id: row.id as string,
    orgId: row.org_id as string,
    name: row.name as string,
    description: row.description as string | undefined,
    anomalyThreshold: parseFloat(row.anomaly_threshold as string),
    confidenceMinimum: parseFloat(row.confidence_minimum as string),
    eventTypes: row.event_types as AlertEventType[],
    escalationRules: (row.escalation_rules as EscalationRules) ?? {},
    enabled: row.enabled as boolean,
    createdBy: row.created_by as string,
    createdAt: new Date(row.created_at as string),
    updatedAt: new Date(row.updated_at as string),
  };
}

function rowToAnomalyAlert(row: Record<string, unknown>): AnomalyAlert {
  return {
    id: row.id as string,
    orgId: row.org_id as string,
    employeeId: row.employee_id as string,
    ruleId: row.rule_id as string | undefined,
    eventType: row.event_type as AlertEventType,
    eventPayload: (row.event_payload as Record<string, unknown>) ?? {},
    anomalyScore: parseFloat(row.anomaly_score as string),
    confidenceScore: parseFloat(row.confidence_score as string),
    deviationDescription: row.deviation_description as string,
    dimensionScores: (row.dimension_scores as Record<string, number>) ?? {},
    dominantDimension: row.dominant_dimension as string | undefined,
    status: row.status as AlertStatus,
    acknowledgedBy: row.acknowledged_by as string | undefined,
    acknowledgedAt: row.acknowledged_at ? new Date(row.acknowledged_at as string) : undefined,
    escalated: row.escalated as boolean,
    createdAt: new Date(row.created_at as string),
    updatedAt: new Date(row.updated_at as string),
  };
}

class NotFoundError extends Error {
  statusCode = 404;
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

class ValidationError extends Error {
  statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

// ── Service ───────────────────────────────────────────────────────────────────

export class AnomalyService {
  private baselineService: BaselineService;

  constructor(baselineService?: BaselineService) {
    this.baselineService = baselineService ?? new BaselineService();
  }

  // ── Alert Rules CRUD ──────────────────────────────────────────────────────

  async createAlertRule(
    orgId: string,
    dto: CreateAlertRuleDTO,
    createdBy: string,
  ): Promise<AlertRule> {
    const anomalyThreshold = dto.anomalyThreshold ?? 0.7;
    const confidenceMinimum = dto.confidenceMinimum ?? 0.5;

    if (anomalyThreshold < 0 || anomalyThreshold > 1) {
      throw new ValidationError('anomalyThreshold must be between 0 and 1');
    }
    if (confidenceMinimum < 0 || confidenceMinimum > 1) {
      throw new ValidationError('confidenceMinimum must be between 0 and 1');
    }

    const eventTypes: AlertEventType[] = dto.eventTypes ?? [
      'migration.completed',
      'relay.session.created',
    ];
    const escalationRules: EscalationRules = dto.escalationRules ?? {};
    const enabled = dto.enabled !== undefined ? dto.enabled : true;

    const result = await query(
      `INSERT INTO alert_rules
         (org_id, name, description, anomaly_threshold, confidence_minimum,
          event_types, escalation_rules, enabled, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        orgId,
        dto.name,
        dto.description ?? null,
        anomalyThreshold,
        confidenceMinimum,
        eventTypes,
        JSON.stringify(escalationRules),
        enabled,
        createdBy,
      ],
    );

    return rowToAlertRule(result.rows[0] as Record<string, unknown>);
  }

  async updateAlertRule(
    orgId: string,
    ruleId: string,
    dto: UpdateAlertRuleDTO,
  ): Promise<AlertRule> {
    // Verify existence and org ownership
    await this.getAlertRule(orgId, ruleId);

    if (dto.anomalyThreshold !== undefined && (dto.anomalyThreshold < 0 || dto.anomalyThreshold > 1)) {
      throw new ValidationError('anomalyThreshold must be between 0 and 1');
    }
    if (dto.confidenceMinimum !== undefined && (dto.confidenceMinimum < 0 || dto.confidenceMinimum > 1)) {
      throw new ValidationError('confidenceMinimum must be between 0 and 1');
    }

    const setClauses: string[] = ['updated_at = NOW()'];
    const params: unknown[] = [];
    let paramIndex = 1;

    if (dto.name !== undefined) {
      setClauses.push(`name = $${paramIndex++}`);
      params.push(dto.name);
    }
    if (dto.description !== undefined) {
      setClauses.push(`description = $${paramIndex++}`);
      params.push(dto.description);
    }
    if (dto.anomalyThreshold !== undefined) {
      setClauses.push(`anomaly_threshold = $${paramIndex++}`);
      params.push(dto.anomalyThreshold);
    }
    if (dto.confidenceMinimum !== undefined) {
      setClauses.push(`confidence_minimum = $${paramIndex++}`);
      params.push(dto.confidenceMinimum);
    }
    if (dto.eventTypes !== undefined) {
      setClauses.push(`event_types = $${paramIndex++}`);
      params.push(dto.eventTypes);
    }
    if (dto.escalationRules !== undefined) {
      setClauses.push(`escalation_rules = $${paramIndex++}`);
      params.push(JSON.stringify(dto.escalationRules));
    }
    if (dto.enabled !== undefined) {
      setClauses.push(`enabled = $${paramIndex++}`);
      params.push(dto.enabled);
    }

    params.push(ruleId, orgId);

    const result = await query(
      `UPDATE alert_rules
       SET ${setClauses.join(', ')}
       WHERE id = $${paramIndex++} AND org_id = $${paramIndex++}
       RETURNING *`,
      params,
    );

    if (result.rows.length === 0) {
      throw new NotFoundError(`Alert rule ${ruleId} not found`);
    }

    return rowToAlertRule(result.rows[0] as Record<string, unknown>);
  }

  async deleteAlertRule(orgId: string, ruleId: string): Promise<void> {
    const result = await query(
      `DELETE FROM alert_rules WHERE id = $1 AND org_id = $2 RETURNING id`,
      [ruleId, orgId],
    );

    if (result.rows.length === 0) {
      throw new NotFoundError(`Alert rule ${ruleId} not found`);
    }
  }

  async listAlertRules(orgId: string): Promise<AlertRule[]> {
    const result = await query(
      `SELECT * FROM alert_rules WHERE org_id = $1 ORDER BY created_at DESC`,
      [orgId],
    );
    return (result.rows as Record<string, unknown>[]).map(rowToAlertRule);
  }

  async getAlertRule(orgId: string, ruleId: string): Promise<AlertRule> {
    const result = await query(
      `SELECT * FROM alert_rules WHERE id = $1 AND org_id = $2`,
      [ruleId, orgId],
    );

    if (result.rows.length === 0) {
      throw new NotFoundError(`Alert rule ${ruleId} not found`);
    }

    return rowToAlertRule(result.rows[0] as Record<string, unknown>);
  }

  // ── Core Detection ────────────────────────────────────────────────────────

  async detectAnomaly(event: AnomalyDetectionEvent): Promise<DetectionResult> {
    const { orgId, employeeId, eventType } = event;

    // 1. Fetch all enabled rules for orgId that include eventType
    const rulesResult = await query(
      `SELECT * FROM alert_rules
       WHERE org_id = $1
         AND enabled = TRUE
         AND $2 = ANY(event_types)
       ORDER BY anomaly_threshold DESC`,
      [orgId, eventType],
    );

    const rules = (rulesResult.rows as Record<string, unknown>[]).map(rowToAlertRule);

    if (rules.length === 0) {
      return {
        alertCreated: false,
        anomalyScore: 0,
        confidenceScore: 0,
        thresholdUsed: 0,
        skippedReason: 'No enabled alert rules match this event type',
      };
    }

    // 2. Fetch baseline for employeeId
    let baseline: BaselineVector | null = null;
    try {
      baseline = await this.baselineService.getBaselineVector(employeeId, orgId);
    } catch (err) {
      console.warn(
        `[AnomalyService] No baseline found for employee ${employeeId} in org ${orgId}:`,
        err,
      );
    }

    // 3. If no baseline exists, skip
    if (!baseline) {
      return {
        alertCreated: false,
        anomalyScore: 0,
        confidenceScore: 0,
        thresholdUsed: 0,
        skippedReason: 'No behavioral baseline available for this employee',
      };
    }

    // 4. Extract current behavioral snapshot from event payload
    const snapshot = this.extractSnapshotFromPayload(event);

    // 5. Compute deviation score
    const deviationResult: DeviationResult = this.baselineService.computeDeviationScore(
      snapshot,
      baseline,
    );

    const anomalyScore = deviationResult.overallScore;

    // 6. Compute confidence score
    const confidenceScore = this.computeConfidence(deviationResult, baseline);

    // 7. For each matching rule, check thresholds and create alert
    let bestResult: DetectionResult | null = null;

    for (const rule of rules) {
      if (anomalyScore >= rule.anomalyThreshold && confidenceScore >= rule.confidenceMinimum) {
        const alertId = await this.createAlert({
          orgId,
          employeeId,
          ruleId: rule.id,
          event,
          anomalyScore,
          confidenceScore,
          deviationResult,
        });

        // Track the highest-priority rule that triggered
        if (
          !bestResult ||
          anomalyScore > bestResult.anomalyScore ||
          rule.anomalyThreshold > bestResult.thresholdUsed
        ) {
          bestResult = {
            alertCreated: true,
            alertId,
            anomalyScore,
            confidenceScore,
            thresholdUsed: rule.anomalyThreshold,
            ruleId: rule.id,
          };
        }
      }
    }

    // 8. Return result
    if (bestResult) {
      return bestResult;
    }

    return {
      alertCreated: false,
      anomalyScore,
      confidenceScore,
      thresholdUsed: rules[0]?.anomalyThreshold ?? 0,
      skippedReason: `Score ${anomalyScore.toFixed(4)} below threshold or confidence ${confidenceScore.toFixed(4)} below minimum`,
    };
  }

  private extractSnapshotFromPayload(event: AnomalyDetectionEvent): Partial<BaselineVector> {
    const { eventType, payload } = event;

    if (eventType === 'migration.completed') {
      // Extract: sourceModel, targetModel, topics, tone
      const topicDistribution: Record<string, number> = {};
      const modelUsageFrequency: Record<string, number> = {};
      const toneProfile: Record<string, number> = {};

      // Topics
      const topics = payload.topics as Record<string, number> | string[] | undefined;
      if (topics) {
        if (Array.isArray(topics)) {
          topics.forEach((t: string) => {
            topicDistribution[t] = 1 / topics.length;
          });
        } else if (typeof topics === 'object') {
          Object.assign(topicDistribution, topics);
        }
      }

      // Model usage: include both source and target models
      const sourceModel = payload.sourceModel as string | undefined;
      const targetModel = payload.targetModel as string | undefined;
      if (sourceModel) {
        modelUsageFrequency[sourceModel] = (modelUsageFrequency[sourceModel] ?? 0) + 0.3;
      }
      if (targetModel) {
        modelUsageFrequency[targetModel] = (modelUsageFrequency[targetModel] ?? 0) + 0.7;
      }

      // Tone
      const tone = payload.tone as Record<string, number> | undefined;
      if (tone && typeof tone === 'object') {
        Object.assign(toneProfile, tone);
      }

      const snapshot: Partial<BaselineVector> = {};
      if (Object.keys(topicDistribution).length > 0) snapshot.topicDistribution = topicDistribution;
      if (Object.keys(modelUsageFrequency).length > 0) snapshot.modelUsageFrequency = modelUsageFrequency;
      if (Object.keys(toneProfile).length > 0) snapshot.toneProfile = toneProfile;

      return snapshot;
    }

    if (eventType === 'relay.session.created') {
      // Extract: targetModel, sessionTopics, tone
      const topicDistribution: Record<string, number> = {};
      const modelUsageFrequency: Record<string, number> = {};
      const toneProfile: Record<string, number> = {};

      // Session topics
      const sessionTopics = payload.sessionTopics as Record<string, number> | string[] | undefined;
      if (sessionTopics) {
        if (Array.isArray(sessionTopics)) {
          sessionTopics.forEach((t: string) => {
            topicDistribution[t] = 1 / sessionTopics.length;
          });
        } else if (typeof sessionTopics === 'object') {
          Object.assign(topicDistribution, sessionTopics);
        }
      }

      // Model usage
      const targetModel = payload.targetModel as string | undefined;
      if (targetModel) {
        modelUsageFrequency[targetModel] = 1.0;
      }

      // Tone
      const tone = payload.tone as Record<string, number> | undefined;
      if (tone && typeof tone === 'object') {
        Object.assign(toneProfile, tone);
      }

      // Interaction rate hints (if session count info is present)
      const interactionRate = payload.interactionRate as number | undefined;

      const snapshot: Partial<BaselineVector> = {};
      if (Object.keys(topicDistribution).length > 0) snapshot.topicDistribution = topicDistribution;
      if (Object.keys(modelUsageFrequency).length > 0) snapshot.modelUsageFrequency = modelUsageFrequency;
      if (Object.keys(toneProfile).length > 0) snapshot.toneProfile = toneProfile;
      if (typeof interactionRate === 'number') snapshot.interactionRate = interactionRate;

      return snapshot;
    }

    // Fallback: return empty snapshot
    return {};
  }

  private computeConfidence(
    deviationResult: DeviationResult,
    baseline: BaselineVector,
  ): number {
    const daysSinceUpdate = baseline.lastUpdated
      ? (Date.now() - new Date(baseline.lastUpdated).getTime()) / (1000 * 60 * 60 * 24)
      : 30;

    // Recency factor: confidence decreases as baseline ages
    // Full confidence within 7 days, decays to 0.5 at 30 days, floors at 0.3
    const recencyFactor = Math.max(0.3, Math.min(1.0, 1.0 - (daysSinceUpdate - 7) / 46));

    // Coverage factor: how many dimensions were scored
    const dimensionScores = deviationResult.dimensionScores ?? {};
    const scoredDimensions = Object.keys(dimensionScores).length;
    const coverageFactor = Math.min(1.0, scoredDimensions / 4); // 4 baseline dimensions

    // Signal strength: higher deviation scores are generally more confident
    // when they're in extreme ranges (very low or very high are more certain)
    const overallScore = deviationResult.overallScore;
    const signalStrength = overallScore > 0.8 || overallScore < 0.2
      ? 1.0
      : 0.5 + Math.abs(overallScore - 0.5);

    // Weighted composite confidence
    const confidence = recencyFactor * 0.4 + coverageFactor * 0.35 + signalStrength * 0.25;

    // Clamp to [0, 1]
    return Math.min(1.0, Math.max(0.0, confidence));
  }

  private buildDeviationDescription(
    deviationResult: DeviationResult,
    event: AnomalyDetectionEvent,
  ): string {
    const { overallScore, dominantDimension, dimensionScores } = deviationResult;
    const scorePercent = (overallScore * 100).toFixed(1);
    const domDim = dominantDimension ?? 'unknown';

    const dimensionDetails = Object.entries(dimensionScores ?? {})
      .sort(([, a], [, b]) => b - a)
      .slice(0, 3)
      .map(([dim, score]) => `${dim}: ${(score * 100).toFixed(1)}%`)
      .join(', ');

    return (
      `Anomaly detected on ${event.eventType} event for employee ${event.employeeId}. ` +
      `Overall deviation score: ${scorePercent}%. ` +
      `Dominant dimension: ${domDim}. ` +
      (dimensionDetails ? `Top deviations — ${dimensionDetails}.` : '')
    );
  }

  private async createAlert(params: {
    orgId: string;
    employeeId: string;
    ruleId: string;
    event: AnomalyDetectionEvent;
    anomalyScore: number;
    confidenceScore: number;
    deviationResult: DeviationResult;
  }): Promise<string> {
    const {
      orgId,
      employeeId,
      ruleId,
      event,
      anomalyScore,
      confidenceScore,
      deviationResult,
    } = params;

    const deviationDescription = this.buildDeviationDescription(deviationResult, event);

    const result = await query(
      `INSERT INTO anomaly_alerts
         (org_id, employee_id, rule_id, event_type, event_payload,
          anomaly_score, confidence_score, deviation_description,
          dimension_scores, dominant_dimension, status, escalated)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'open', FALSE)
       RETURNING id`,
      [
        orgId,
        employeeId,
        ruleId,
        event.eventType,
        JSON.stringify(event.payload),
        anomalyScore,
        confidenceScore,
        deviationDescription,
        JSON.stringify(deviationResult.dimensionScores ?? {}),
        deviationResult.dominantDimension ?? null,
      ],
    );

    const alertId = (result.rows[0] as Record<string, unknown>).id as string;

    console.info(
      `[AnomalyService] Alert created: ${alertId} for employee ${employeeId} ` +
      `in org ${orgId} (score=${anomalyScore.toFixed(4)}, rule=${ruleId})`,
    );

    return alertId;
  }

  // ── Alert Lifecycle Management ────────────────────────────────────────────

  async queryAlerts(orgId: string, options: AlertQueryOptions = {}): Promise<AnomalyAlert[]> {
    const conditions: string[] = ['org_id = $1'];
    const params: unknown[] = [orgId];
    let paramIndex = 2;

    if (options.status) {
      conditions.push(`status = $${paramIndex++}`);
      params.push(options.status);
    }

    if (options.employeeId) {
      conditions.push(`employee_id = $${paramIndex++}`);
      params.push(options.employeeId);
    }

    if (options.eventType) {
      conditions.push(`event_type = $${paramIndex++}`);
      params.push(options.eventType);
    }

    if (options.fromDate) {
      conditions.push(`created_at >= $${paramIndex++}`);
      params.push(options.fromDate);
    }

    if (options.toDate) {
      conditions.push(`created_at <= $${paramIndex++}`);
      params.push(options.toDate);
    }

    const limit = options.limit ?? 50;
    const offset = options.offset ?? 0;

    const sql = `
      SELECT * FROM anomaly_alerts
      WHERE ${conditions.join(' AND ')}
      ORDER BY created_at DESC
      LIMIT $${paramIndex++} OFFSET $${paramIndex++}
    `;

    params.push(limit, offset);

    const result = await query(sql, params);
    return (result.rows as Record<string, unknown>[]).map(rowToAnomalyAlert);
  }

  async getAlert(orgId: string, alertId: string): Promise<AnomalyAlert> {
    const result = await query(
      `SELECT * FROM anomaly_alerts WHERE id = $1 AND org_id = $2`,
      [alertId, orgId],
    );

    if (result.rows.length === 0) {
      throw new NotFoundError(`Alert ${alertId} not found`);
    }

    return rowToAnomalyAlert(result.rows[0] as Record<string, unknown>);
  }

  async acknowledgeAlert(
    orgId: string,
    alertId: string,
    action: 'acknowledge' | 'dismiss',
    userId: string,
  ): Promise<AnomalyAlert> {
    const alert = await this.getAlert(orgId, alertId);

    if (alert.status !== 'open') {
      throw new ValidationError(
        `Alert ${alertId} is already ${alert.status} and cannot be ${action}d`,
      );
    }

    const newStatus: AlertStatus = action === 'acknowledge' ? 'acknowledged' : 'dismissed';

    const result = await query(
      `UPDATE anomaly_alerts
       SET status = $1,
           acknowledged_by = $2,
           acknowledged_at = NOW(),
           updated_at = NOW()
       WHERE id = $3 AND org_id = $4
       RETURNING *`,
      [newStatus, userId, alertId, orgId],
    );

    if (result.rows.length === 0) {
      throw new NotFoundError(`Alert ${alertId} not found`);
    }

    return rowToAnomalyAlert(result.rows[0] as Record<string, unknown>);
  }

  async escalateOverdueAlerts(): Promise<number> {
    // Find all open alerts that have an associated rule with escalation configured
    // and were created more than escalate_after_minutes ago
    const result = await query(
      `SELECT
         a.id AS alert_id,
         a.org_id,
         a.employee_id,
         a.created_at,
         a.anomaly_score,
         r.escalation_rules,
         r.id AS rule_id
       FROM anomaly_alerts a
       JOIN alert_rules r ON r.id = a.rule_id
       WHERE a.status = 'open'
         AND a.escalated = FALSE
         AND r.escalation_rules->>'escalate_after_minutes' IS NOT NULL
         AND a.created_at < NOW() - (
           (r.escalation_rules->>'escalate_after_minutes')::int * INTERVAL '1 minute'
         )`,
      [],
    );

    if (result.rows.length === 0) {
      return 0;
    }

    let escalatedCount = 0;

    for (const row of result.rows as Record<string, unknown>[]) {
      const alertId = row.alert_id as string;
      const escalationRules = row.escalation_rules as EscalationRules;

      try {
        await query(
          `UPDATE anomaly_alerts
           SET escalated = TRUE, updated_at = NOW()
           WHERE id = $1`,
          [alertId],
        );

        console.info(
          `[AnomalyService] Escalated alert ${alertId} ` +
          `(rule escalate_to_role=${escalationRules.escalate_to_role ?? 'super_admin'})`,
        );

        // Emit escalation event if email notification is configured
        if (escalationRules.notify_email) {
          console.info(
            `[AnomalyService] Email notification triggered for escalated alert ${alertId}`,
          );
          // Email sending would be wired to notification service in production
        }

        escalatedCount++;
      } catch (err) {
        console.error(`[AnomalyService] Failed to escalate alert ${alertId}:`, err);
      }
    }

    return escalatedCount;
  }

  async getAlertStats(orgId: string): Promise<{
    total: number;
    open: number;
    acknowledged: number;
    dismissed: number;
    escalated: number;
    avgAnomalyScore: number;
  }> {
    const result = await query(
      `SELECT
         COUNT(*) AS total,
         COUNT(*) FILTER (WHERE status = 'open') AS open,
         COUNT(*) FILTER (WHERE status = 'acknowledged') AS acknowledged,
         COUNT(*) FILTER (WHERE status = 'dismissed') AS dismissed,
         COUNT(*) FILTER (WHERE escalated = TRUE) AS escalated,
         AVG(anomaly_score) AS avg_anomaly_score
       FROM anomaly_alerts
       WHERE org_id = $1`,
      [orgId],
    );

    const row = result.rows[0] as Record<string, unknown>;

    return {
      total: parseInt(row.total as string, 10),
      open: parseInt(row.open as string, 10),
      acknowledged: parseInt(row.acknowledged as string, 10),
      dismissed: parseInt(row.dismissed as string, 10),
      escalated: parseInt(row.escalated as string, 10),
      avgAnomalyScore: row.avg_anomaly_score
        ? parseFloat(row.avg_anomaly_score as string)
        : 0,
    };
  }
}

// ── Singleton export ──────────────────────────────────────────────────────────

export const anomalyService = new AnomalyService();
```