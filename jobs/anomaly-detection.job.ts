jobs/anomaly-detection.job.ts
import { registerJob } from './runner';
import { AnomalyService } from '../services/enterprise/anomaly.service';
import { BaselineService } from '../services/enterprise/baseline.service';
import { AnomalyDetectionEvent, AlertEventType } from '../services/enterprise/anomaly.types';

const baselineService = new BaselineService();
const anomalyService = new AnomalyService(baselineService);

/**
 * Handler for anomaly detection background job.
 * Triggered by 'migration.completed' and 'relay.session.created' events.
 *
 * Expected payload shape for 'migration.completed':
 * {
 *   employeeId: string;
 *   orgId: string;
 *   sourceModel?: string;
 *   targetModel?: string;
 *   topics?: Record<string, number>;
 *   tone?: Record<string, number>;
 *   [key: string]: unknown;
 * }
 *
 * Expected payload shape for 'relay.session.created':
 * {
 *   employeeId: string;
 *   orgId: string;
 *   targetModel?: string;
 *   sessionTopics?: Record<string, number>;
 *   tone?: Record<string, number>;
 *   [key: string]: unknown;
 * }
 */
async function anomalyDetectionHandler({
  eventType,
  payload,
}: {
  eventType: string;
  payload: Record<string, unknown>;
}): Promise<void> {
  const supportedEventTypes: AlertEventType[] = [
    'migration.completed',
    'relay.session.created',
  ];

  if (!supportedEventTypes.includes(eventType as AlertEventType)) {
    console.warn(
      `[anomaly-detection] Received unsupported event type: ${eventType}. Skipping.`
    );
    return;
  }

  const alertEventType = eventType as AlertEventType;

  const employeeId = payload.employeeId as string | undefined;
  const orgId = payload.orgId as string | undefined;

  if (!employeeId) {
    console.error(
      `[anomaly-detection] Missing employeeId in payload for event: ${eventType}`,
      { payload }
    );
    return;
  }

  if (!orgId) {
    console.error(
      `[anomaly-detection] Missing orgId in payload for event: ${eventType}`,
      { payload }
    );
    return;
  }

  const event: AnomalyDetectionEvent = {
    eventType: alertEventType,
    employeeId,
    orgId,
    payload,
    timestamp: new Date(),
  };

  try {
    console.info(
      `[anomaly-detection] Running detection for employee=${employeeId} org=${orgId} event=${eventType}`
    );

    const result = await anomalyService.detectAnomaly(event);

    if (result.skippedReason) {
      console.info(
        `[anomaly-detection] Detection skipped for employee=${employeeId} org=${orgId}: ${result.skippedReason}`
      );
      return;
    }

    if (result.alertCreated) {
      console.info(
        `[anomaly-detection] Alert created: alertId=${result.alertId} ` +
          `anomalyScore=${result.anomalyScore.toFixed(4)} ` +
          `confidenceScore=${result.confidenceScore.toFixed(4)} ` +
          `threshold=${result.thresholdUsed.toFixed(4)} ` +
          `ruleId=${result.ruleId} ` +
          `employee=${employeeId} org=${orgId} event=${eventType}`
      );
    } else {
      console.info(
        `[anomaly-detection] No alert triggered for employee=${employeeId} org=${orgId} event=${eventType} ` +
          `anomalyScore=${result.anomalyScore.toFixed(4)} ` +
          `confidenceScore=${result.confidenceScore.toFixed(4)}`
      );
    }
  } catch (error) {
    console.error(
      `[anomaly-detection] Error during anomaly detection for employee=${employeeId} org=${orgId} event=${eventType}:`,
      error
    );
    // Re-throw so the job runner can handle retries if configured
    throw error;
  }
}

// Register a single job handler for 'migration.completed'
registerJob(
  'anomaly-detection:migration.completed',
  anomalyDetectionHandler,
  'event'
);

// Register a single job handler for 'relay.session.created'
registerJob(
  'anomaly-detection:relay.session.created',
  anomalyDetectionHandler,
  'event'
);

export { anomalyDetectionHandler };