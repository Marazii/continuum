import { Router, Request, Response, NextFunction } from 'express';
import { Pool } from 'pg';
import { BaselineService } from '../../services/enterprise/baseline.service';
import { BaselineSummary, BaselineRecord } from '../../services/enterprise/baseline.types';

/**
 * Factory function that creates and returns the baseline router.
 * Accepts a pg Pool so the route layer stays testable.
 */
export function createBaselineRouter(db: Pool): Router {
  const router = Router();
  const baselineService = new BaselineService(db);

  /**
   * GET /enterprise/baselines/:userId
   *
   * Returns the current human-readable baseline summary for the given user.
   *
   * Query params:
   *   orgId  (required) — the organisation the caller is scoped to.
   *
   * Response 200:
   *   {
   *     userId:    string,
   *     orgId:     string,
   *     baseline:  BaselineSummary,
   *     meta: {
   *       baselineId:  string,
   *       computedAt:  string (ISO 8601),
   *       periodStart: string (ISO 8601),
   *       periodEnd:   string (ISO 8601),
   *       isCurrent:   boolean,
   *     }
   *   }
   *
   * Response 400: missing / invalid params
   * Response 404: no baseline found for user
   * Response 500: internal error
   */
  router.get(
    '/:userId',
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const { userId } = req.params;
        const orgId = (req.query.orgId as string | undefined) ?? '';

        // ── Validate inputs ──────────────────────────────────────────────────
        if (!userId || typeof userId !== 'string' || userId.trim() === '') {
          res.status(400).json({
            error: 'Bad Request',
            message: 'Path parameter `userId` is required and must be a non-empty string.',
          });
          return;
        }

        if (!orgId || orgId.trim() === '') {
          res.status(400).json({
            error: 'Bad Request',
            message: 'Query parameter `orgId` is required.',
          });
          return;
        }

        // Basic UUID-shape validation (loose, to catch obvious mistakes)
        const uuidRegex =
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

        if (!uuidRegex.test(userId.trim())) {
          res.status(400).json({
            error: 'Bad Request',
            message: '`userId` must be a valid UUID.',
          });
          return;
        }

        if (!uuidRegex.test(orgId.trim())) {
          res.status(400).json({
            error: 'Bad Request',
            message: '`orgId` must be a valid UUID.',
          });
          return;
        }

        // ── Fetch baseline ───────────────────────────────────────────────────
        const baselineRecord: BaselineRecord | null =
          await baselineService.getCurrentBaseline(userId.trim());

        if (!baselineRecord) {
          res.status(404).json({
            error: 'Not Found',
            message: `No baseline found for user ${userId}. The baseline may not have been computed yet.`,
            userId: userId.trim(),
            orgId: orgId.trim(),
          });
          return;
        }

        // ── Verify org scoping ───────────────────────────────────────────────
        // Ensure the retrieved baseline belongs to the org the caller passed.
        if (baselineRecord.orgId !== orgId.trim()) {
          res.status(404).json({
            error: 'Not Found',
            message: `No baseline found for user ${userId} within organisation ${orgId}.`,
            userId: userId.trim(),
            orgId: orgId.trim(),
          });
          return;
        }

        // ── Build response ───────────────────────────────────────────────────
        const summary: BaselineSummary = baselineRecord.summary;

        res.status(200).json({
          userId: baselineRecord.userId,
          orgId: baselineRecord.orgId,
          baseline: {
            // Top-level human-readable fields
            primaryModel: summary.primaryModel,
            topTopics: summary.topTopics,
            avgDailyInteractions: summary.avgDailyInteractions,
            peakHourOfDay: summary.peakHourOfDay,
            activeDaysPerWeek: summary.activeDaysPerWeek,
            avgSentimentScore: summary.avgSentimentScore,
            formalityScore: summary.formalityScore,
            avgPromptLengthTokens: summary.avgPromptLengthTokens,
            topicEntropy: summary.topicEntropy,
            activityDays: summary.activityDays,
            qualityNote: summary.qualityNote,

            // Breakdown arrays for dashboards / charts
            modelBreakdown: summary.modelBreakdown,
            topicBreakdown: summary.topicBreakdown,

            // Period metadata embedded in summary for convenience
            periodStart: summary.periodStart,
            periodEnd: summary.periodEnd,
            computedAt: summary.computedAt,
          },
          meta: {
            baselineId: baselineRecord.id,
            computedAt: baselineRecord.computedAt.toISOString(),
            periodStart: baselineRecord.periodStart.toISOString(),
            periodEnd: baselineRecord.periodEnd.toISOString(),
            isCurrent: baselineRecord.isCurrent,
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * GET /enterprise/baselines/:userId/raw
   *
   * Returns the full BaselineRecord including the raw feature vector.
   * Useful for internal tooling, audit, and anomaly detection consumers.
   *
   * Same query-param requirements as the primary endpoint.
   */
  router.get(
    '/:userId/raw',
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const { userId } = req.params;
        const orgId = (req.query.orgId as string | undefined) ?? '';

        // ── Validate inputs ──────────────────────────────────────────────────
        if (!userId || userId.trim() === '') {
          res.status(400).json({
            error: 'Bad Request',
            message: 'Path parameter `userId` is required.',
          });
          return;
        }

        if (!orgId || orgId.trim() === '') {
          res.status(400).json({
            error: 'Bad Request',
            message: 'Query parameter `orgId` is required.',
          });
          return;
        }

        const uuidRegex =
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

        if (!uuidRegex.test(userId.trim())) {
          res.status(400).json({
            error: 'Bad Request',
            message: '`userId` must be a valid UUID.',
          });
          return;
        }

        if (!uuidRegex.test(orgId.trim())) {
          res.status(400).json({
            error: 'Bad Request',
            message: '`orgId` must be a valid UUID.',
          });
          return;
        }

        // ── Fetch baseline ───────────────────────────────────────────────────
        const baselineRecord: BaselineRecord | null =
          await baselineService.getCurrentBaseline(userId.trim());

        if (!baselineRecord) {
          res.status(404).json({
            error: 'Not Found',
            message: `No baseline found for user ${userId}.`,
            userId: userId.trim(),
            orgId: orgId.trim(),
          });
          return;
        }

        if (baselineRecord.orgId !== orgId.trim()) {
          res.status(404).json({
            error: 'Not Found',
            message: `No baseline found for user ${userId} within organisation ${orgId}.`,
            userId: userId.trim(),
            orgId: orgId.trim(),
          });
          return;
        }

        // ── Return full record ───────────────────────────────────────────────
        res.status(200).json({
          id: baselineRecord.id,
          userId: baselineRecord.userId,
          orgId: baselineRecord.orgId,
          computedAt: baselineRecord.computedAt.toISOString(),
          periodStart: baselineRecord.periodStart.toISOString(),
          periodEnd: baselineRecord.periodEnd.toISOString(),
          activityDays: baselineRecord.activityDays,
          featureVector: baselineRecord.featureVector,
          summary: baselineRecord.summary,
          isCurrent: baselineRecord.isCurrent,
          createdAt: baselineRecord.createdAt.toISOString(),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}

export default createBaselineRouter;