import { Router, Request, Response, NextFunction } from 'express';
import { backupService } from '../../services/enterprise/backup.service';
import { authMiddleware } from '../../middleware/auth.middleware';

// ── Types ─────────────────────────────────────────────────────────────────────

interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    orgId: string;
    role: string;
  };
}

// ── Guard Middleware ──────────────────────────────────────────────────────────

/**
 * Ensures the authenticated caller has role `org_admin` for the target org.
 * The orgId is expected to be set on req.user.orgId by the auth middleware.
 */
function enterpriseAdminGuard(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  if (req.user.role !== 'org_admin') {
    res.status(403).json({ error: 'Forbidden: org_admin role required' });
    return;
  }

  if (!req.user.orgId) {
    res.status(403).json({ error: 'Forbidden: no organization associated with this account' });
    return;
  }

  next();
}

// ── Route Handlers ────────────────────────────────────────────────────────────

/**
 * GET /api/enterprise/backups
 * Query param: ?employeeUserId=<uuid> (optional)
 * If employeeUserId provided → listSnapshotsByEmployee(orgId, employeeUserId)
 * Else → listSnapshotsByOrg(orgId)
 * Response 200: { snapshots: SnapshotListItem[] }
 */
async function listBackups(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const orgId = req.user!.orgId;
    const { employeeUserId } = req.query as { employeeUserId?: string };

    let snapshots;

    if (employeeUserId) {
      snapshots = await backupService.listSnapshotsByEmployee(orgId, employeeUserId);
    } else {
      snapshots = await backupService.listSnapshotsByOrg(orgId);
    }

    res.status(200).json({ snapshots });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/enterprise/backups/schedule
 * Body: { cronExpression: string, retentionDays: number }
 * Response 201: BackupSchedule
 */
async function createSchedule(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const orgId = req.user!.orgId;
    const createdBy = req.user!.id;
    const { cronExpression, retentionDays } = req.body as {
      cronExpression?: string;
      retentionDays?: number;
    };

    if (!cronExpression || typeof cronExpression !== 'string') {
      res.status(400).json({ error: 'cronExpression is required and must be a string' });
      return;
    }

    if (retentionDays === undefined || retentionDays === null) {
      res.status(400).json({ error: 'retentionDays is required' });
      return;
    }

    if (typeof retentionDays !== 'number' || !Number.isInteger(retentionDays) || retentionDays < 1) {
      res.status(400).json({ error: 'retentionDays must be a positive integer' });
      return;
    }

    const schedule = await backupService.createSchedule({
      orgId,
      createdBy,
      cronExpression,
      retentionDays,
    });

    res.status(201).json(schedule);
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/enterprise/backups/schedules
 * Response 200: { schedules: BackupSchedule[] }
 */
async function listSchedules(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const orgId = req.user!.orgId;
    const schedules = await backupService.getSchedulesByOrg(orgId);
    res.status(200).json({ schedules });
  } catch (error) {
    next(error);
  }
}

/**
 * PUT /api/enterprise/backups/schedules/:scheduleId
 * Body: { cronExpression?: string, retentionDays?: number, isActive?: boolean }
 * Response 200: BackupSchedule
 */
async function updateSchedule(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const orgId = req.user!.orgId;
    const { scheduleId } = req.params;

    if (!scheduleId) {
      res.status(400).json({ error: 'scheduleId param is required' });
      return;
    }

    const { cronExpression, retentionDays, isActive } = req.body as {
      cronExpression?: string;
      retentionDays?: number;
      isActive?: boolean;
    };

    const updates: Partial<{
      cronExpression: string;
      retentionDays: number;
      isActive: boolean;
    }> = {};

    if (cronExpression !== undefined) {
      if (typeof cronExpression !== 'string' || cronExpression.trim() === '') {
        res.status(400).json({ error: 'cronExpression must be a non-empty string' });
        return;
      }
      updates.cronExpression = cronExpression;
    }

    if (retentionDays !== undefined) {
      if (typeof retentionDays !== 'number' || !Number.isInteger(retentionDays) || retentionDays < 1) {
        res.status(400).json({ error: 'retentionDays must be a positive integer' });
        return;
      }
      updates.retentionDays = retentionDays;
    }

    if (isActive !== undefined) {
      if (typeof isActive !== 'boolean') {
        res.status(400).json({ error: 'isActive must be a boolean' });
        return;
      }
      updates.isActive = isActive;
    }

    if (Object.keys(updates).length === 0) {
      res.status(400).json({ error: 'At least one field to update must be provided' });
      return;
    }

    const schedule = await backupService.updateSchedule(scheduleId, orgId, updates);
    res.status(200).json(schedule);
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/enterprise/backups/employees/:employeeUserId
 * Response 200: { snapshots: SnapshotListItem[] }
 */
async function listEmployeeSnapshots(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const orgId = req.user!.orgId;
    const { employeeUserId } = req.params;

    if (!employeeUserId) {
      res.status(400).json({ error: 'employeeUserId param is required' });
      return;
    }

    const snapshots = await backupService.listSnapshotsByEmployee(orgId, employeeUserId);
    res.status(200).json({ snapshots });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/enterprise/backups/run/:scheduleId
 * Manual trigger for a backup run.
 * Response 200: BackupRunResult
 */
async function triggerManualRun(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const orgId = req.user!.orgId;
    const { scheduleId } = req.params;

    if (!scheduleId) {
      res.status(400).json({ error: 'scheduleId param is required' });
      return;
    }

    // Verify the schedule belongs to this org before executing
    const schedules = await backupService.getSchedulesByOrg(orgId);
    const schedule = schedules.find((s) => s.id === scheduleId);

    if (!schedule) {
      res.status(404).json({ error: 'Schedule not found or does not belong to your organization' });
      return;
    }

    const result = await backupService.executeBackupRun(scheduleId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

// ── Router Setup ──────────────────────────────────────────────────────────────

const router = Router();

// Apply auth and admin guard to all routes
router.use(authMiddleware as unknown as (req: Request, res: Response, next: NextFunction) => void);
router.use(enterpriseAdminGuard as unknown as (req: Request, res: Response, next: NextFunction) => void);

// Routes
router.get(
  '/',
  listBackups as unknown as (req: Request, res: Response, next: NextFunction) => void
);

router.post(
  '/schedule',
  createSchedule as unknown as (req: Request, res: Response, next: NextFunction) => void
);

router.get(
  '/schedules',
  listSchedules as unknown as (req: Request, res: Response, next: NextFunction) => void
);

router.put(
  '/schedules/:scheduleId',
  updateSchedule as unknown as (req: Request, res: Response, next: NextFunction) => void
);

router.get(
  '/employees/:employeeUserId',
  listEmployeeSnapshots as unknown as (req: Request, res: Response, next: NextFunction) => void
);

router.post(
  '/run/:scheduleId',
  triggerManualRun as unknown as (req: Request, res: Response, next: NextFunction) => void
);

export default router;