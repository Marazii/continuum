jobs/escalation.job.ts
import { registerJob } from './runner';
import { query, transaction } from '../db/client';
import { AnomalyAlert, AlertRule, EscalationRules } from '../services/enterprise/anomaly.types';

interface EscalationCandidate {
  id: string;
  orgId: string;
  employeeId: string;
  ruleId: string | null;
  eventType: string;
  anomalyScore: number;
  confidenceScore: number;
  deviationDescription: string;
  dimensionScores: Record<string, number>;
  dominantDimension: string | null;
  createdAt: Date;
  escalated: boolean;
  escalateAfterMinutes: number;
  escalateToRole: string | null;
  notifyEmail: boolean;
  ruleName: string | null;
  ruleOrgId: string | null;
}

interface EscalationResult {
  alertId: string;
  escalated: boolean;
  reason?: string;
  notificationSent?: boolean;
}

const JOB_NAME = 'escalation.check';
const DEFAULT_ESCALATE_AFTER_MINUTES = 60;

async function fetchEscalationCandidates(): Promise<EscalationCandidate[]> {
  const sql = `
    SELECT
      a.id,
      a.org_id            AS "orgId",
      a.employee_id       AS "employeeId",
      a.rule_id           AS "ruleId",
      a.event_type        AS "eventType",
      a.anomaly_score     AS "anomalyScore",
      a.confidence_score  AS "confidenceScore",
      a.deviation_description AS "deviationDescription",
      a.dimension_scores  AS "dimensionScores",
      a.dominant_dimension AS "dominantDimension",
      a.created_at        AS "createdAt",
      a.escalated,
      COALESCE(
        (r.escalation_rules->>'escalate_after_minutes')::int,
        ${DEFAULT_ESCALATE_AFTER_MINUTES}
      ) AS "escalateAfterMinutes",
      r.escalation_rules->>'escalate_to_role'  AS "escalateToRole",
      COALESCE(
        (r.escalation_rules->>'notify_email')::boolean,
        false
      ) AS "notifyEmail",
      r.name   AS "ruleName",
      r.org_id AS "ruleOrgId"
    FROM anomaly_alerts a
    LEFT JOIN alert_rules r ON r.id = a.rule_id
    WHERE
      a.status = 'open'
      AND a.escalated = FALSE
      AND (
        a.rule_id IS NULL
        OR (
          a.created_at <= NOW() - (
            COALESCE(
              (r.escalation_rules->>'escalate_after_minutes')::int,
              ${DEFAULT_ESCALATE_AFTER_MINUTES}
            ) * INTERVAL '1 minute'
          )
        )
      )
      AND a.created_at <= NOW() - (${DEFAULT_ESCALATE_AFTER_MINUTES} * INTERVAL '1 minute')
    ORDER BY a.anomaly_score DESC, a.created_at ASC
  `;

  const result = await query(sql, []);
  return result.rows as EscalationCandidate[];
}

async function fetchEscalationCandidatesWithWindow(): Promise<EscalationCandidate[]> {
  // Fetch open, non-escalated alerts with their rules' escalation windows
  const sql = `
    SELECT
      a.id,
      a.org_id            AS "orgId",
      a.employee_id       AS "employeeId",
      a.rule_id           AS "ruleId",
      a.event_type        AS "eventType",
      a.anomaly_score     AS "anomalyScore",
      a.confidence_score  AS "confidenceScore",
      a.deviation_description AS "deviationDescription",
      a.dimension_scores  AS "dimensionScores",
      a.dominant_dimension AS "dominantDimension",
      a.created_at        AS "createdAt",
      a.escalated,
      COALESCE(
        (r.escalation_rules->>'escalate_after_minutes')::int,
        $1
      ) AS "escalateAfterMinutes",
      r.escalation_rules->>'escalate_to_role'  AS "escalateToRole",
      COALESCE(
        (r.escalation_rules->>'notify_email')::boolean,
        false
      ) AS "notifyEmail",
      r.name   AS "ruleName",
      r.org_id AS "ruleOrgId"
    FROM anomaly_alerts a
    LEFT JOIN alert_rules r
      ON r.id = a.rule_id
    WHERE
      a.status = 'open'
      AND a.escalated = FALSE
    ORDER BY a.anomaly_score DESC, a.created_at ASC
  `;

  const result = await query(sql, [DEFAULT_ESCALATE_AFTER_MINUTES]);
  return result.rows as EscalationCandidate[];
}

function isEscalationWindowPassed(candidate: EscalationCandidate): boolean {
  const windowMs = candidate.escalateAfterMinutes * 60 * 1000;
  const createdAt = new Date(candidate.createdAt).getTime();
  const now = Date.now();
  return now - createdAt >= windowMs;
}

async function markAlertEscalated(alertId: string): Promise<void> {
  await query(
    `UPDATE anomaly_alerts
     SET escalated = TRUE, updated_at = NOW()
     WHERE id = $1`,
    [alertId]
  );
}

async function recordEscalationEvent(
  candidate: EscalationCandidate
): Promise<void> {
  // Insert an escalation audit record if such a table exists, or log it.
  // Since the spec doesn't define an escalation_events table, we use a
  // structured console log as the canonical audit trail.
  const escalationRecord = {
    alertId: candidate.id,
    orgId: candidate.orgId,
    employeeId: candidate.employeeId,
    ruleId: candidate.ruleId,
    ruleName: candidate.ruleName,
    anomalyScore: candidate.anomalyScore,
    confidenceScore: candidate.confidenceScore,
    escalateToRole: candidate.escalateToRole,
    notifyEmail: candidate.notifyEmail,
    escalationTriggeredAt: new Date().toISOString(),
    alertCreatedAt: new Date(candidate.createdAt).toISOString(),
    minutesOpen: Math.round(
      (Date.now() - new Date(candidate.createdAt).getTime()) / 60000
    ),
  };

  console.log(
    `[escalation.job] ESCALATION_EVENT ${JSON.stringify(escalationRecord)}`
  );
}

async function sendEscalationNotification(
  candidate: EscalationCandidate
): Promise<boolean> {
  if (!candidate.notifyEmail) {
    return false;
  }

  // Fetch org admin emails for the target role
  const roleToQuery = candidate.escalateToRole || 'enterprise_admin';

  try {
    const adminResult = await query(
      `SELECT u.email, u.id
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       WHERE ur.org_id = $1
         AND ur.role = $2
         AND u.email IS NOT NULL`,
      [candidate.orgId, roleToQuery]
    );

    const admins: Array<{ email: string; id: string }> = adminResult.rows;

    if (admins.length === 0) {
      console.warn(
        `[escalation.job] No admins found with role '${roleToQuery}' in org ${candidate.orgId} for alert ${candidate.id}`
      );
      return false;
    }

    // In a real system this would call an email/notification service.
    // We log the notification payload as the integration point.
    const notificationPayload = {
      type: 'escalation_notification',
      alertId: candidate.id,
      orgId: candidate.orgId,
      employeeId: candidate.employeeId,
      anomalyScore: candidate.anomalyScore,
      dominantDimension: candidate.dominantDimension,
      deviationDescription: candidate.deviationDescription,
      escalateToRole: roleToQuery,
      recipients: admins.map((a) => a.email),
      sentAt: new Date().toISOString(),
    };

    console.log(
      `[escalation.job] NOTIFICATION_PAYLOAD ${JSON.stringify(notificationPayload)}`
    );

    return true;
  } catch (err) {
    console.error(
      `[escalation.job] Failed to send escalation notification for alert ${candidate.id}:`,
      err
    );
    return false;
  }
}

async function processEscalationCandidate(
  candidate: EscalationCandidate
): Promise<EscalationResult> {
  if (!isEscalationWindowPassed(candidate)) {
    return {
      alertId: candidate.id,
      escalated: false,
      reason: `Escalation window of ${candidate.escalateAfterMinutes} minutes has not passed yet`,
    };
  }

  try {
    await transaction(async () => {
      await markAlertEscalated(candidate.id);
      await recordEscalationEvent(candidate);
    });

    let notificationSent = false;
    if (candidate.notifyEmail) {
      notificationSent = await sendEscalationNotification(candidate);
    }

    console.log(
      `[escalation.job] Escalated alert ${candidate.id} (org=${candidate.orgId}, employee=${candidate.employeeId}, score=${candidate.anomalyScore})`
    );

    return {
      alertId: candidate.id,
      escalated: true,
      notificationSent,
    };
  } catch (err) {
    console.error(
      `[escalation.job] Failed to escalate alert ${candidate.id}:`,
      err
    );
    return {
      alertId: candidate.id,
      escalated: false,
      reason: `Error during escalation: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

async function escalationJobHandler(): Promise<void> {
  const startTime = Date.now();
  console.log(`[escalation.job] Starting escalation check at ${new Date().toISOString()}`);

  let candidates: EscalationCandidate[];

  try {
    candidates = await fetchEscalationCandidatesWithWindow();
  } catch (err) {
    console.error('[escalation.job] Failed to fetch escalation candidates:', err);
    return;
  }

  if (candidates.length === 0) {
    console.log('[escalation.job] No open alerts pending escalation.');
    return;
  }

  console.log(
    `[escalation.job] Found ${candidates.length} open alert(s) to evaluate for escalation.`
  );

  const results: EscalationResult[] = [];

  for (const candidate of candidates) {
    const result = await processEscalationCandidate(candidate);
    results.push(result);
  }

  const escalatedCount = results.filter((r) => r.escalated).length;
  const skippedCount = results.filter((r) => !r.escalated).length;
  const notifiedCount = results.filter((r) => r.notificationSent).length;
  const durationMs = Date.now() - startTime;

  console.log(
    `[escalation.job] Completed in ${durationMs}ms. ` +
      `Escalated: ${escalatedCount}, Skipped: ${skippedCount}, Notifications sent: ${notifiedCount}`
  );
}

// Register the escalation job as a scheduled job.
// It runs every minute so the escalation window check is granular.
registerJob(JOB_NAME, escalationJobHandler, 'schedule');

export { escalationJobHandler, JOB_NAME };