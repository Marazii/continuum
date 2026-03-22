import { Request, Response, NextFunction } from 'express';
import {
  CreateAlertRuleDTO,
  UpdateAlertRuleDTO,
  AlertAcknowledgeDTO,
  AlertEventType,
  EscalationRules,
} from '../services/enterprise/anomaly.types';

// ── Constants ─────────────────────────────────────────────────────────────────

const VALID_EVENT_TYPES: AlertEventType[] = [
  'migration.completed',
  'relay.session.created',
];

const VALID_ALERT_ACTIONS = ['acknowledge', 'dismiss'] as const;

const VALID_ESCALATE_TO_ROLES = ['super_admin', 'enterprise_admin', 'org_admin'];

// ── Utility helpers ───────────────────────────────────────────────────────────

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && isFinite(value);
}

function isInRange(value: number, min: number, max: number): boolean {
  return value >= min && value <= max;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidEventType(value: unknown): value is AlertEventType {
  return typeof value === 'string' && (VALID_EVENT_TYPES as string[]).includes(value);
}

function isValidEventTypesArray(value: unknown): value is AlertEventType[] {
  if (!Array.isArray(value)) return false;
  if (value.length === 0) return false;
  return value.every(isValidEventType);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

interface ValidationError {
  field: string;
  message: string;
}

// ── Escalation rules validator ────────────────────────────────────────────────

function validateEscalationRules(
  rules: unknown,
  errors: ValidationError[],
  fieldPrefix = 'escalationRules'
): void {
  if (rules === undefined || rules === null) return;

  if (!isPlainObject(rules)) {
    errors.push({
      field: fieldPrefix,
      message: `${fieldPrefix} must be a plain object`,
    });
    return;
  }

  const r = rules as Record<string, unknown>;

  if ('escalate_after_minutes' in r) {
    const val = r.escalate_after_minutes;
    if (!isFiniteNumber(val) || val < 0 || !Number.isInteger(val)) {
      errors.push({
        field: `${fieldPrefix}.escalate_after_minutes`,
        message: 'escalate_after_minutes must be a non-negative integer',
      });
    }
  }

  if ('escalate_to_role' in r) {
    const val = r.escalate_to_role;
    if (!isNonEmptyString(val) || !VALID_ESCALATE_TO_ROLES.includes(val)) {
      errors.push({
        field: `${fieldPrefix}.escalate_to_role`,
        message: `escalate_to_role must be one of: ${VALID_ESCALATE_TO_ROLES.join(', ')}`,
      });
    }
  }

  if ('notify_email' in r) {
    if (typeof r.notify_email !== 'boolean') {
      errors.push({
        field: `${fieldPrefix}.notify_email`,
        message: 'notify_email must be a boolean',
      });
    }
  }

  if ('repeat_threshold_multiplier' in r) {
    const val = r.repeat_threshold_multiplier;
    if (!isFiniteNumber(val) || val <= 0) {
      errors.push({
        field: `${fieldPrefix}.repeat_threshold_multiplier`,
        message: 'repeat_threshold_multiplier must be a positive number',
      });
    }
  }

  // Disallow unknown keys
  const knownKeys: (keyof EscalationRules)[] = [
    'escalate_after_minutes',
    'escalate_to_role',
    'notify_email',
    'repeat_threshold_multiplier',
  ];
  const unknownKeys = Object.keys(r).filter(
    (k) => !(knownKeys as string[]).includes(k)
  );
  if (unknownKeys.length > 0) {
    errors.push({
      field: fieldPrefix,
      message: `Unknown escalationRules field(s): ${unknownKeys.join(', ')}`,
    });
  }
}

// ── Create alert rule validator ───────────────────────────────────────────────

function validateCreateAlertRuleBody(
  body: unknown
): { errors: ValidationError[]; dto: CreateAlertRuleDTO | null } {
  const errors: ValidationError[] = [];

  if (!isPlainObject(body)) {
    return {
      errors: [{ field: 'body', message: 'Request body must be a JSON object' }],
      dto: null,
    };
  }

  const b = body as Record<string, unknown>;

  // ── name (required) ───────────────────────────────────────────────────────
  if (!('name' in b)) {
    errors.push({ field: 'name', message: 'name is required' });
  } else if (!isNonEmptyString(b.name)) {
    errors.push({ field: 'name', message: 'name must be a non-empty string' });
  } else if ((b.name as string).trim().length > 255) {
    errors.push({ field: 'name', message: 'name must not exceed 255 characters' });
  }

  // ── description (optional) ────────────────────────────────────────────────
  if ('description' in b && b.description !== undefined && b.description !== null) {
    if (typeof b.description !== 'string') {
      errors.push({ field: 'description', message: 'description must be a string' });
    }
  }

  // ── anomalyThreshold (optional, default 0.7) ──────────────────────────────
  if ('anomalyThreshold' in b && b.anomalyThreshold !== undefined) {
    if (!isFiniteNumber(b.anomalyThreshold)) {
      errors.push({ field: 'anomalyThreshold', message: 'anomalyThreshold must be a number' });
    } else if (!isInRange(b.anomalyThreshold as number, 0, 1)) {
      errors.push({
        field: 'anomalyThreshold',
        message: 'anomalyThreshold must be between 0 and 1 (inclusive)',
      });
    }
  }

  // ── confidenceMinimum (optional, default 0.5) ─────────────────────────────
  if ('confidenceMinimum' in b && b.confidenceMinimum !== undefined) {
    if (!isFiniteNumber(b.confidenceMinimum)) {
      errors.push({ field: 'confidenceMinimum', message: 'confidenceMinimum must be a number' });
    } else if (!isInRange(b.confidenceMinimum as number, 0, 1)) {
      errors.push({
        field: 'confidenceMinimum',
        message: 'confidenceMinimum must be between 0 and 1 (inclusive)',
      });
    }
  }

  // ── eventTypes (optional) ─────────────────────────────────────────────────
  if ('eventTypes' in b && b.eventTypes !== undefined) {
    if (!isValidEventTypesArray(b.eventTypes)) {
      errors.push({
        field: 'eventTypes',
        message: `eventTypes must be a non-empty array containing only: ${VALID_EVENT_TYPES.join(', ')}`,
      });
    }
  }

  // ── escalationRules (optional) ────────────────────────────────────────────
  if ('escalationRules' in b && b.escalationRules !== undefined) {
    validateEscalationRules(b.escalationRules, errors, 'escalationRules');
  }

  // ── enabled (optional) ────────────────────────────────────────────────────
  if ('enabled' in b && b.enabled !== undefined) {
    if (typeof b.enabled !== 'boolean') {
      errors.push({ field: 'enabled', message: 'enabled must be a boolean' });
    }
  }

  // ── Disallow unknown top-level keys ───────────────────────────────────────
  const knownCreateKeys: (keyof CreateAlertRuleDTO)[] = [
    'name',
    'description',
    'anomalyThreshold',
    'confidenceMinimum',
    'eventTypes',
    'escalationRules',
    'enabled',
  ];
  const unknownTopLevel = Object.keys(b).filter(
    (k) => !(knownCreateKeys as string[]).includes(k)
  );
  if (unknownTopLevel.length > 0) {
    errors.push({
      field: 'body',
      message: `Unknown field(s): ${unknownTopLevel.join(', ')}`,
    });
  }

  if (errors.length > 0) {
    return { errors, dto: null };
  }

  const dto: CreateAlertRuleDTO = {
    name: (b.name as string).trim(),
  };

  if ('description' in b && b.description !== undefined && b.description !== null) {
    dto.description = (b.description as string).trim();
  }
  if ('anomalyThreshold' in b && b.anomalyThreshold !== undefined) {
    dto.anomalyThreshold = b.anomalyThreshold as number;
  }
  if ('confidenceMinimum' in b && b.confidenceMinimum !== undefined) {
    dto.confidenceMinimum = b.confidenceMinimum as number;
  }
  if ('eventTypes' in b && b.eventTypes !== undefined) {
    dto.eventTypes = b.eventTypes as AlertEventType[];
  }
  if ('escalationRules' in b && b.escalationRules !== undefined) {
    dto.escalationRules = b.escalationRules as EscalationRules;
  }
  if ('enabled' in b && b.enabled !== undefined) {
    dto.enabled = b.enabled as boolean;
  }

  return { errors: [], dto };
}

// ── Update alert rule validator ───────────────────────────────────────────────

function validateUpdateAlertRuleBody(
  body: unknown
): { errors: ValidationError[]; dto: UpdateAlertRuleDTO | null } {
  const errors: ValidationError[] = [];

  if (!isPlainObject(body)) {
    return {
      errors: [{ field: 'body', message: 'Request body must be a JSON object' }],
      dto: null,
    };
  }

  const b = body as Record<string, unknown>;

  // Must have at least one field to update
  const allowedUpdateKeys: (keyof UpdateAlertRuleDTO)[] = [
    'name',
    'description',
    'anomalyThreshold',
    'confidenceMinimum',
    'eventTypes',
    'escalationRules',
    'enabled',
  ];

  const providedKeys = Object.keys(b);

  if (providedKeys.length === 0) {
    return {
      errors: [{ field: 'body', message: 'Request body must contain at least one field to update' }],
      dto: null,
    };
  }

  // ── Disallow unknown top-level keys ───────────────────────────────────────
  const unknownTopLevel = providedKeys.filter(
    (k) => !(allowedUpdateKeys as string[]).includes(k)
  );
  if (unknownTopLevel.length > 0) {
    errors.push({
      field: 'body',
      message: `Unknown field(s): ${unknownTopLevel.join(', ')}`,
    });
  }

  // ── name (optional in update) ─────────────────────────────────────────────
  if ('name' in b && b.name !== undefined) {
    if (!isNonEmptyString(b.name)) {
      errors.push({ field: 'name', message: 'name must be a non-empty string' });
    } else if ((b.name as string).trim().length > 255) {
      errors.push({ field: 'name', message: 'name must not exceed 255 characters' });
    }
  }

  // ── description (optional) ────────────────────────────────────────────────
  if ('description' in b && b.description !== undefined && b.description !== null) {
    if (typeof b.description !== 'string') {
      errors.push({ field: 'description', message: 'description must be a string' });
    }
  }

  // ── anomalyThreshold ──────────────────────────────────────────────────────
  if ('anomalyThreshold' in b && b.anomalyThreshold !== undefined) {
    if (!isFiniteNumber(b.anomalyThreshold)) {
      errors.push({ field: 'anomalyThreshold', message: 'anomalyThreshold must be a number' });
    } else if (!isInRange(b.anomalyThreshold as number, 0, 1)) {
      errors.push({
        field: 'anomalyThreshold',
        message: 'anomalyThreshold must be between 0 and 1 (inclusive)',
      });
    }
  }

  // ── confidenceMinimum ─────────────────────────────────────────────────────
  if ('confidenceMinimum' in b && b.confidenceMinimum !== undefined) {
    if (!isFiniteNumber(b.confidenceMinimum)) {
      errors.push({ field: 'confidenceMinimum', message: 'confidenceMinimum must be a number' });
    } else if (!isInRange(b.confidenceMinimum as number, 0, 1)) {
      errors.push({
        field: 'confidenceMinimum',
        message: 'confidenceMinimum must be between 0 and 1 (inclusive)',
      });
    }
  }

  // ── eventTypes ────────────────────────────────────────────────────────────
  if ('eventTypes' in b && b.eventTypes !== undefined) {
    if (!isValidEventTypesArray(b.eventTypes)) {
      errors.push({
        field: 'eventTypes',
        message: `eventTypes must be a non-empty array containing only: ${VALID_EVENT_TYPES.join(', ')}`,
      });
    }
  }

  // ── escalationRules ───────────────────────────────────────────────────────
  if ('escalationRules' in b && b.escalationRules !== undefined) {
    validateEscalationRules(b.escalationRules, errors, 'escalationRules');
  }

  // ── enabled ───────────────────────────────────────────────────────────────
  if ('enabled' in b && b.enabled !== undefined) {
    if (typeof b.enabled !== 'boolean') {
      errors.push({ field: 'enabled', message: 'enabled must be a boolean' });
    }
  }

  if (errors.length > 0) {
    return { errors, dto: null };
  }

  const dto: UpdateAlertRuleDTO = {};

  if ('name' in b && b.name !== undefined) {
    dto.name = (b.name as string).trim();
  }
  if ('description' in b) {
    if (b.description === null || b.description === undefined) {
      dto.description = undefined;
    } else {
      dto.description = (b.description as string).trim();
    }
  }
  if ('anomalyThreshold' in b && b.anomalyThreshold !== undefined) {
    dto.anomalyThreshold = b.anomalyThreshold as number;
  }
  if ('confidenceMinimum' in b && b.confidenceMinimum !== undefined) {
    dto.confidenceMinimum = b.confidenceMinimum as number;
  }
  if ('eventTypes' in b && b.eventTypes !== undefined) {
    dto.eventTypes = b.eventTypes as AlertEventType[];
  }
  if ('escalationRules' in b && b.escalationRules !== undefined) {
    dto.escalationRules = b.escalationRules as EscalationRules;
  }
  if ('enabled' in b && b.enabled !== undefined) {
    dto.enabled = b.enabled as boolean;
  }

  return { errors: [], dto };
}

// ── Acknowledge / dismiss alert validator ─────────────────────────────────────

function validateAcknowledgeBody(
  body: unknown
): { errors: ValidationError[]; dto: AlertAcknowledgeDTO | null } {
  const errors: ValidationError[] = [];

  if (!isPlainObject(body)) {
    return {
      errors: [{ field: 'body', message: 'Request body must be a JSON object' }],
      dto: null,
    };
  }

  const b = body as Record<string, unknown>;

  // ── action (required) ─────────────────────────────────────────────────────
  if (!('action' in b)) {
    errors.push({ field: 'action', message: 'action is required' });
  } else if (
    typeof b.action !== 'string' ||
    !(VALID_ALERT_ACTIONS as readonly string[]).includes(b.action)
  ) {
    errors.push({
      field: 'action',
      message: `action must be one of: ${VALID_ALERT_ACTIONS.join(', ')}`,
    });
  }

  // ── Disallow unknown keys ─────────────────────────────────────────────────
  const unknownKeys = Object.keys(b).filter((k) => k !== 'action');
  if (unknownKeys.length > 0) {
    errors.push({
      field: 'body',
      message: `Unknown field(s): ${unknownKeys.join(', ')}`,
    });
  }

  if (errors.length > 0) {
    return { errors, dto: null };
  }

  return {
    errors: [],
    dto: { action: b.action as 'acknowledge' | 'dismiss' },
  };
}

// ── Response helper ───────────────────────────────────────────────────────────

function sendValidationError(
  res: Response,
  errors: ValidationError[]
): void {
  res.status(400).json({
    error: 'Validation failed',
    details: errors,
  });
}

// ── Exported middleware ───────────────────────────────────────────────────────

/**
 * Validates the request body for creating a new alert rule.
 * On success, attaches the parsed DTO to `req.body` (as validated DTO).
 */
export function validateCreateAlertRule(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const { errors, dto } = validateCreateAlertRuleBody(req.body);

  if (errors.length > 0) {
    sendValidationError(res, errors);
    return;
  }

  // Attach validated DTO back to req.body for downstream handlers
  req.body = dto;
  next();
}

/**
 * Validates the request body for updating an existing alert rule.
 * On success, attaches the parsed DTO to `req.body`.
 */
export function validateUpdateAlertRule(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const { errors, dto } = validateUpdateAlertRuleBody(req.body);

  if (errors.length > 0) {
    sendValidationError(res, errors);
    return;
  }

  req.body = dto;
  next();
}

/**
 * Validates the request body for acknowledging or dismissing an alert.
 * On success, attaches the parsed DTO to `req.body`.
 */
export function validateAcknowledgeAlert(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const { errors, dto } = validateAcknowledgeBody(req.body);

  if (errors.length > 0) {
    sendValidationError(res, errors);
    return;
  }

  req.body = dto;
  next();
}

/**
 * Validates route params that include a `ruleId` UUID.
 */
export function validateRuleIdParam(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const { ruleId } = req.params;

  if (!ruleId) {
    res.status(400).json({
      error: 'Validation failed',
      details: [{ field: 'ruleId', message: 'ruleId parameter is required' }],
    });
    return;
  }

  if (!isValidUUID(ruleId)) {
    res.status(400).json({
      error: 'Validation failed',
      details: [{ field: 'ruleId', message: 'ruleId must be a valid UUID' }],
    });
    return;
  }

  next();
}

/**
 * Validates route params that include an `alertId` UUID.
 */
export function validateAlertIdParam(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const { alertId } = req.params;

  if (!alertId) {
    res.status(400).json({
      error: 'Validation failed',
      details: [{ field: 'alertId', message: 'alertId parameter is required' }],
    });
    return;
  }

  if (!isValidUUID(alertId)) {
    res.status(400).json({
      error: 'Validation failed',
      details: [{ field: 'alertId', message: 'alertId must be a valid UUID' }],
    });
    return;
  }

  next();
}

/**
 * Validates query parameters for alert listing endpoints.
 * Sanitizes and coerces query params; attaches parsed options to res.locals.alertQueryOptions.
 */
export function validateAlertQueryParams(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const errors: ValidationError[] = [];
  const q = req.query as Record<string, unknown>;

  // ── status ────────────────────────────────────────────────────────────────
  const validStatuses = ['open', 'acknowledged', 'dismissed'];
  if ('status' in q && q.status !== undefined) {
    if (typeof q.status !== 'string' || !validStatuses.includes(q.status)) {
      errors.push({
        field: 'status',
        message: `status must be one of: ${validStatuses.join(', ')}`,
      });
    }
  }

  // ── employeeId ────────────────────────────────────────────────────────────
  if ('employeeId' in q && q.employeeId !== undefined) {
    if (typeof q.employeeId !== 'string' || !isValidUUID(q.employeeId)) {
      errors.push({ field: 'employeeId', message: 'employeeId must be a valid UUID' });
    }
  }

  // ── eventType ─────────────────────────────────────────────────────────────
  if ('eventType' in q && q.eventType !== undefined) {
    if (!isValidEventType(q.eventType)) {
      errors.push({
        field: 'eventType',
        message: `eventType must be one of: ${VALID_EVENT_TYPES.join(', ')}`,
      });
    }
  }

  // ── fromDate ──────────────────────────────────────────────────────────────
  let fromDate: Date | undefined;
  if ('fromDate' in q && q.fromDate !== undefined) {
    const parsed = new Date(q.fromDate as string);
    if (isNaN(parsed.getTime())) {
      errors.push({ field: 'fromDate', message: 'fromDate must be a valid ISO 8601 date string' });
    } else {
      fromDate = parsed;
    }
  }

  // ── toDate ────────────────────────────────────────────────────────────────
  let toDate: Date | undefined;
  if ('toDate' in q && q.toDate !== undefined) {
    const parsed = new Date(q.toDate as string);
    if (isNaN(parsed.getTime())) {
      errors.push({ field: 'toDate', message: 'toDate must be a valid ISO 8601 date string' });
    } else {
      toDate = parsed;
    }
  }

  // ── fromDate/toDate ordering ──────────────────────────────────────────────
  if (fromDate && toDate && fromDate > toDate) {
    errors.push({ field: 'fromDate', message: 'fromDate must not be after toDate' });
  }

  // ── limit ─────────────────────────────────────────────────────────────────
  let limit: number | undefined;
  if ('limit' in q && q.limit !== undefined) {
    const parsed = parseInt(q.limit as string, 10);
    if (isNaN(parsed) || parsed <= 0 || parsed > 500) {
      errors.push({ field: 'limit', message: 'limit must be a positive integer not exceeding 500' });
    } else {
      limit = parsed;
    }
  }

  // ── offset ────────────────────────────────────────────────────────────────
  let offset: number | undefined;
  if ('offset' in q && q.offset !== undefined) {
    const parsed = parseInt(q.offset as string, 10);
    if (isNaN(parsed) || parsed < 0) {
      errors.push({ field: 'offset', message: 'offset must be a non-negative integer' });
    } else {
      offset = parsed;
    }
  }

  if (errors.length > 0) {
    sendValidationError(res, errors);
    return;
  }

  // Attach parsed query options to res.locals
  res.locals.alertQueryOptions = {
    ...(q.status !== undefined && { status: q.status as string }),
    ...(q.employeeId !== undefined && { employeeId: q.employeeId as string }),
    ...(q.eventType !== undefined && { eventType: q.eventType as AlertEventType }),
    ...(fromDate !== undefined && { fromDate }),
    ...(toDate !== undefined && { toDate }),
    ...(limit !== undefined && { limit }),
    ...(offset !== undefined && { offset }),
  };

  next();
}

// ── UUID validator ────────────────────────────────────────────────────────────

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isValidUUID(value: string): boolean {
  return UUID_REGEX.test(value);
}