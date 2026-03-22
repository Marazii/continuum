import { Router, Request, Response, NextFunction } from 'express';
import { AnomalyService } from '../../services/enterprise/anomaly.service';
import { BaselineService } from '../../services/enterprise/baseline.service';
import { requireAuth, requireEnterpriseAdmin } from '../../middleware/auth';
import {
  AlertStatus,
  AlertEventType,
  CreateAlertRuleDTO,
  UpdateAlertRuleDTO,
  AlertQueryOptions,
  AlertAcknowledgeDTO,
} from '../../services/enterprise/anomaly.types';

const router = Router({ mergeParams: true });

// Instantiate services
const baselineService = new BaselineService();
const anomalyService = new AnomalyService(baselineService);

// ─── Helpers ──────────────────────────────────────────────────────────────────

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    fn(req, res, next).catch(next);
  };
}

function getOrgId(req: Request): string {
  // orgId may come from route params (merged) or from authenticated user context
  return (req.params.orgId as string) || (req as any).user?.orgId;
}

function parseIntParam(value: string | undefined, defaultValue: number): number {
  if (value === undefined) return defaultValue;
  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? defaultValue : parsed;
}

function parseDate(value: string | undefined): Date | undefined {
  if (!value) return undefined;
  const d = new Date(value);
  return isNaN(d.getTime()) ? undefined : d;
}

// ─── Alert Rules Endpoints ────────────────────────────────────────────────────

/**
 * GET /api/enterprise/:orgId/anomaly/rules
 * List all alert rules for an org
 */
router.get(
  '/rules',
  requireAuth,
  (req: Request, res: Response, next: NextFunction) => {
    requireEnterpriseAdmin(getOrgId(req))(req, res, next);
  },
  asyncHandler(async (req: Request, res: Response) => {
    const orgId = getOrgId(req);
    const rules = await anomalyService.listAlertRules(orgId);
    res.status(200).json({
      success: true,
      data: rules,
      count: rules.length,
    });
  })
);

/**
 * POST /api/enterprise/:orgId/anomaly/rules
 * Create a new alert rule
 */
router.post(
  '/rules',
  requireAuth,
  (req: Request, res: Response, next: NextFunction) => {
    requireEnterpriseAdmin(getOrgId(req))(req, res, next);
  },
  asyncHandler(async (req: Request, res: Response) => {
    const orgId = getOrgId(req);
    const createdBy = (req as any).user?.id as string;

    const dto: CreateAlertRuleDTO = {
      name: req.body.name,
      description: req.body.description,
      anomalyThreshold: req.body.anomalyThreshold,
      confidenceMinimum: req.body.confidenceMinimum,
      eventTypes: req.body.eventTypes,
      escalationRules: req.body.escalationRules,
      enabled: req.body.enabled,
    };

    if (!dto.name || typeof dto.name !== 'string' || dto.name.trim() === '') {
      res.status(400).json({
        success: false,
        error: 'Rule name is required and must be a non-empty string.',
      });
      return;
    }

    if (
      dto.anomalyThreshold !== undefined &&
      (typeof dto.anomalyThreshold !== 'number' ||
        dto.anomalyThreshold < 0 ||
        dto.anomalyThreshold > 1)
    ) {
      res.status(400).json({
        success: false,
        error: 'anomalyThreshold must be a number between 0 and 1.',
      });
      return;
    }

    if (
      dto.confidenceMinimum !== undefined &&
      (typeof dto.confidenceMinimum !== 'number' ||
        dto.confidenceMinimum < 0 ||
        dto.confidenceMinimum > 1)
    ) {
      res.status(400).json({
        success: false,
        error: 'confidenceMinimum must be a number between 0 and 1.',
      });
      return;
    }

    const validEventTypes: AlertEventType[] = [
      'migration.completed',
      'relay.session.created',
    ];
    if (dto.eventTypes !== undefined) {
      if (!Array.isArray(dto.eventTypes) || dto.eventTypes.length === 0) {
        res.status(400).json({
          success: false,
          error: 'eventTypes must be a non-empty array.',
        });
        return;
      }
      for (const et of dto.eventTypes) {
        if (!validEventTypes.includes(et as AlertEventType)) {
          res.status(400).json({
            success: false,
            error: `Invalid event type: ${et}. Must be one of: ${validEventTypes.join(', ')}.`,
          });
          return;
        }
      }
    }

    const rule = await anomalyService.createAlertRule(orgId, dto, createdBy);
    res.status(201).json({
      success: true,
      data: rule,
    });
  })
);

/**
 * GET /api/enterprise/:orgId/anomaly/rules/:ruleId
 * Get a single alert rule
 */
router.get(
  '/rules/:ruleId',
  requireAuth,
  (req: Request, res: Response, next: NextFunction) => {
    requireEnterpriseAdmin(getOrgId(req))(req, res, next);
  },
  asyncHandler(async (req: Request, res: Response) => {
    const orgId = getOrgId(req);
    const { ruleId } = req.params;

    const rule = await anomalyService.getAlertRule(orgId, ruleId);
    res.status(200).json({
      success: true,
      data: rule,
    });
  })
);

/**
 * PUT /api/enterprise/:orgId/anomaly/rules/:ruleId
 * Update an alert rule
 */
router.put(
  '/rules/:ruleId',
  requireAuth,
  (req: Request, res: Response, next: NextFunction) => {
    requireEnterpriseAdmin(getOrgId(req))(req, res, next);
  },
  asyncHandler(async (req: Request, res: Response) => {
    const orgId = getOrgId(req);
    const { ruleId } = req.params;

    const dto: UpdateAlertRuleDTO = {};

    if (req.body.name !== undefined) {
      if (typeof req.body.name !== 'string' || req.body.name.trim() === '') {
        res.status(400).json({
          success: false,
          error: 'name must be a non-empty string.',
        });
        return;
      }
      dto.name = req.body.name;
    }

    if (req.body.description !== undefined) {
      dto.description = req.body.description;
    }

    if (req.body.anomalyThreshold !== undefined) {
      if (
        typeof req.body.anomalyThreshold !== 'number' ||
        req.body.anomalyThreshold < 0 ||
        req.body.anomalyThreshold > 1
      ) {
        res.status(400).json({
          success: false,
          error: 'anomalyThreshold must be a number between 0 and 1.',
        });
        return;
      }
      dto.anomalyThreshold = req.body.anomalyThreshold;
    }

    if (req.body.confidenceMinimum !== undefined) {
      if (
        typeof req.body.confidenceMinimum !== 'number' ||
        req.body.confidenceMinimum < 0 ||
        req.body.confidenceMinimum > 1
      ) {
        res.status(400).json({
          success: false,
          error: 'confidenceMinimum must be a number between 0 and 1.',
        });
        return;
      }
      dto.confidenceMinimum = req.body.confidenceMinimum;
    }

    const validEventTypes: AlertEventType[] = [
      'migration.completed',
      'relay.session.created',
    ];
    if (req.body.eventTypes !== undefined) {
      if (!Array.isArray(req.body.eventTypes) || req.body.eventTypes.length === 0) {
        res.status(400).json({
          success: false,
          error: 'eventTypes must be a non-empty array.',
        });
        return;
      }
      for (const et of req.body.eventTypes) {
        if (!validEventTypes.includes(et as AlertEventType)) {
          res.status(400).json({
            success: false,
            error: `Invalid event type: ${et}. Must be one of: ${validEventTypes.join(', ')}.`,
          });
          return;
        }
      }
      dto.eventTypes = req.body.eventTypes;
    }

    if (req.body.escalationRules !== undefined) {
      dto.escalationRules = req.body.escalationRules;
    }

    if (req.body.enabled !== undefined) {
      if (typeof req.body.enabled !== 'boolean') {
        res.status(400).json({
          success: false,
          error: 'enabled must be a boolean.',
        });
        return;
      }
      dto.enabled = req.body.enabled;
    }

    const rule = await anomalyService.updateAlertRule(orgId, ruleId, dto);
    res.status(200).json({
      success: true,
      data: rule,
    });
  })
);

/**
 * DELETE /api/enterprise/:orgId/anomaly/rules/:ruleId
 * Delete an alert rule
 */
router.delete(
  '/rules/:ruleId',
  requireAuth,
  (req: Request, res: Response, next: NextFunction) => {
    requireEnterpriseAdmin(getOrgId(req))(req, res, next);
  },
  asyncHandler(async (req: Request, res: Response) => {
    const orgId = getOrgId(req);
    const { ruleId } = req.params;

    await anomalyService.deleteAlertRule(orgId, ruleId);
    res.status(200).json({
      success: true,
      message: `Alert rule ${ruleId} has been deleted.`,
    });
  })
);

// ─── Anomaly Alerts Endpoints ─────────────────────────────────────────────────

/**
 * GET /api/enterprise/:orgId/anomaly/alerts
 * Query alerts with optional filters
 *
 * Query params:
 *   status        - 'open' | 'acknowledged' | 'dismissed'
 *   employeeId    - UUID
 *   eventType     - 'migration.completed' | 'relay.session.created'
 *   fromDate      - ISO date string
 *   toDate        - ISO date string
 *   limit         - integer (default 50, max 200)
 *   offset        - integer (default 0)
 */
router.get(
  '/alerts',
  requireAuth,
  (req: Request, res: Response, next: NextFunction) => {
    requireEnterpriseAdmin(getOrgId(req))(req, res, next);
  },
  asyncHandler(async (req: Request, res: Response) => {
    const orgId = getOrgId(req);

    const validStatuses: AlertStatus[] = ['open', 'acknowledged', 'dismissed'];
    const validEventTypes: AlertEventType[] = [
      'migration.completed',
      'relay.session.created',
    ];

    const statusParam = req.query.status as string | undefined;
    if (statusParam && !validStatuses.includes(statusParam as AlertStatus)) {
      res.status(400).json({
        success: false,
        error: `Invalid status: ${statusParam}. Must be one of: ${validStatuses.join(', ')}.`,
      });
      return;
    }

    const eventTypeParam = req.query.eventType as string | undefined;
    if (eventTypeParam && !validEventTypes.includes(eventTypeParam as AlertEventType)) {
      res.status(400).json({
        success: false,
        error: `Invalid eventType: ${eventTypeParam}. Must be one of: ${validEventTypes.join(', ')}.`,
      });
      return;
    }

    const limitParam = req.query.limit as string | undefined;
    let limit = parseIntParam(limitParam, 50);
    if (limit > 200) limit = 200;
    if (limit < 1) limit = 1;

    const offsetParam = req.query.offset as string | undefined;
    let offset = parseIntParam(offsetParam, 0);
    if (offset < 0) offset = 0;

    const fromDate = parseDate(req.query.fromDate as string | undefined);
    const toDate = parseDate(req.query.toDate as string | undefined);

    if (fromDate && toDate && fromDate > toDate) {
      res.status(400).json({
        success: false,
        error: 'fromDate must be before or equal to toDate.',
      });
      return;
    }

    const options: AlertQueryOptions = {
      status: statusParam as AlertStatus | undefined,
      employeeId: req.query.employeeId as string | undefined,
      eventType: eventTypeParam as AlertEventType | undefined,
      fromDate,
      toDate,
      limit,
      offset,
    };

    const { alerts, total } = await anomalyService.queryAlerts(orgId, options);

    res.status(200).json({
      success: true,
      data: alerts,
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + alerts.length < total,
      },
    });
  })
);

/**
 * GET /api/enterprise/:orgId/anomaly/alerts/:alertId
 * Get a single alert by ID
 */
router.get(
  '/alerts/:alertId',
  requireAuth,
  (req: Request, res: Response, next: NextFunction) => {
    requireEnterpriseAdmin(getOrgId(req))(req, res, next);
  },
  asyncHandler(async (req: Request, res: Response) => {
    const orgId = getOrgId(req);
    const { alertId } = req.params;

    const alert = await anomalyService.getAlert(orgId, alertId);
    res.status(200).json({
      success: true,
      data: alert,
    });
  })
);

/**
 * POST /api/enterprise/:orgId/anomaly/alerts/:alertId/acknowledge
 * Acknowledge or dismiss an alert
 *
 * Body: { action: 'acknowledge' | 'dismiss' }
 */
router.post(
  '/alerts/:alertId/acknowledge',
  requireAuth,
  (req: Request, res: Response, next: NextFunction) => {
    requireEnterpriseAdmin(getOrgId(req))(req, res, next);
  },
  asyncHandler(async (req: Request, res: Response) => {
    const orgId = getOrgId(req);
    const { alertId } = req.params;
    const adminId = (req as any).user?.id as string;

    const action = req.body.action as string | undefined;
    const validActions = ['acknowledge', 'dismiss'];

    if (!action || !validActions.includes(action)) {
      res.status(400).json({
        success: false,
        error: `action is required and must be one of: ${validActions.join(', ')}.`,
      });
      return;
    }

    const dto: AlertAcknowledgeDTO = {
      action: action as 'acknowledge' | 'dismiss',
    };

    const updatedAlert = await anomalyService.acknowledgeAlert(
      orgId,
      alertId,
      adminId,
      dto
    );

    res.status(200).json({
      success: true,
      data: updatedAlert,
      message: `Alert has been ${action === 'acknowledge' ? 'acknowledged' : 'dismissed'} successfully.`,
    });
  })
);

/**
 * POST /api/enterprise/:orgId/anomaly/alerts/:alertId/dismiss
 * Convenience endpoint to dismiss an alert directly
 */
router.post(
  '/alerts/:alertId/dismiss',
  requireAuth,
  (req: Request, res: Response, next: NextFunction) => {
    requireEnterpriseAdmin(getOrgId(req))(req, res, next);
  },
  asyncHandler(async (req: Request, res: Response) => {
    const orgId = getOrgId(req);
    const { alertId } = req.params;
    const adminId = (req as any).user?.id as string;

    const dto: AlertAcknowledgeDTO = { action: 'dismiss' };

    const updatedAlert = await anomalyService.acknowledgeAlert(
      orgId,
      alertId,
      adminId,
      dto
    );

    res.status(200).json({
      success: true,
      data: updatedAlert,
      message: 'Alert has been dismissed successfully.',
    });
  })
);

/**
 * GET /api/enterprise/:orgId/anomaly/alerts/summary
 * Get a summary/stats of alerts for the org
 */
router.get(
  '/alerts/summary',
  requireAuth,
  (req: Request, res: Response, next: NextFunction) => {
    requireEnterpriseAdmin(getOrgId(req))(req, res, next);
  },
  asyncHandler(async (req: Request, res: Response) => {
    const orgId = getOrgId(req);

    const summary = await anomalyService.getAlertSummary(orgId);

    res.status(200).json({
      success: true,
      data: summary,
    });
  })
);

// ─── Error Handler ────────────────────────────────────────────────────────────

router.use((err: any, req: Request, res: Response, next: NextFunction) => {
  // Handle known error types
  if (err.message) {
    const msg: string = err.message;

    // 404 not found errors
    if (
      msg.toLowerCase().includes('not found') ||
      msg.toLowerCase().includes('does not exist')
    ) {
      res.status(404).json({
        success: false,
        error: msg,
      });
      return;
    }

    // Validation / bad request errors
    if (
      msg.toLowerCase().includes('invalid') ||
      msg.toLowerCase().includes('validation') ||
      msg.toLowerCase().includes('must be') ||
      msg.toLowerCase().includes('required')
    ) {
      res.status(400).json({
        success: false,
        error: msg,
      });
      return;
    }

    // Authorization errors
    if (
      msg.toLowerCase().includes('unauthorized') ||
      msg.toLowerCase().includes('forbidden') ||
      msg.toLowerCase().includes('not authorized')
    ) {
      res.status(403).json({
        success: false,
        error: msg,
      });
      return;
    }
  }

  // Generic server error
  console.error('[AnomalyRoutes] Unhandled error:', err);
  res.status(500).json({
    success: false,
    error: 'An internal server error occurred.',
  });
});

export default router;