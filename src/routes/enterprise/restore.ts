import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth, requireAdminRole } from '../../middleware/auth';
import { requireOrgAdmin, assertSameOrg } from '../../middleware/enterpriseAuth';
import {
  executeRestore,
  dryRunRestore,
  getRestoreLogs,
} from '../../services/restoreService';
import { RestoreRequest } from '../../types/restore';

const router = Router({ mergeParams: true });

function isValidUUID(value: string): boolean {
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(value);
}

async function restoreHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { userId } = req.params;
    const body = req.body as RestoreRequest;

    // Validate body: snapshotId required
    if (!body || !body.snapshotId) {
      res.status(400).json({ error: 'snapshotId is required' });
      return;
    }

    // Validate UUID format
    if (!isValidUUID(body.snapshotId)) {
      res.status(400).json({ error: 'snapshotId must be a valid UUID' });
      return;
    }

    const adminUser = (req as any).user;
    if (!adminUser || !adminUser.id) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    // Assert same org
    try {
      await assertSameOrg(adminUser.id, userId);
    } catch (err: any) {
      res.status(403).json({ error: err.message || 'Forbidden: org mismatch' });
      return;
    }

    const { snapshotId, dryRun } = body;

    if (dryRun === true) {
      const dryRunResult = await dryRunRestore(userId, snapshotId);
      res.status(200).json(dryRunResult);
      return;
    }

    const result = await executeRestore(adminUser.id, userId, snapshotId);

    if (result.status === 'failed') {
      res.status(422).json(result);
      return;
    }

    res.status(200).json(result);
  } catch (err: any) {
    if (err.statusCode === 404 || err.status === 404 || err.message?.includes('404') || err.message?.toLowerCase().includes('not found')) {
      res.status(404).json({ error: err.message || 'Snapshot not found' });
      return;
    }
    if (err.statusCode === 403 || err.status === 403 || err.message?.includes('403') || err.message?.toLowerCase().includes('forbidden') || err.message?.toLowerCase().includes('mismatch')) {
      res.status(403).json({ error: err.message || 'Forbidden' });
      return;
    }
    console.error('[restoreHandler] Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

async function restoreLogsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { userId } = req.params;

    const adminUser = (req as any).user;
    if (!adminUser || !adminUser.id) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    // Assert same org
    try {
      await assertSameOrg(adminUser.id, userId);
    } catch (err: any) {
      res.status(403).json({ error: err.message || 'Forbidden: org mismatch' });
      return;
    }

    const pageParam = req.query.page;
    const pageSizeParam = req.query.pageSize;

    let page = 1;
    let pageSize = 20;

    if (pageParam !== undefined) {
      const parsed = parseInt(String(pageParam), 10);
      if (isNaN(parsed) || parsed < 1) {
        res.status(400).json({ error: 'page must be a positive integer' });
        return;
      }
      page = parsed;
    }

    if (pageSizeParam !== undefined) {
      const parsed = parseInt(String(pageSizeParam), 10);
      if (isNaN(parsed) || parsed < 1 || parsed > 100) {
        res.status(400).json({ error: 'pageSize must be an integer between 1 and 100' });
        return;
      }
      pageSize = parsed;
    }

    const result = await getRestoreLogs(userId, page, pageSize);
    res.status(200).json(result);
  } catch (err: any) {
    console.error('[restoreLogsHandler] Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

router.post('/restore', requireAuth, requireOrgAdmin, restoreHandler);
router.get('/restore/logs', requireAuth, requireOrgAdmin, restoreLogsHandler);

export default router;