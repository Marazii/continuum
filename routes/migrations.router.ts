import { Router, Request, Response } from 'express';
import {
  createMigrationJob,
  runMigrationJob,
  getMigrationJob,
  listMigrationJobs,
  getMigrationStatus,
  MigrationStatus,
  MigrationMetadata,
  MigrationJob,
} from '../services/migration/migration.service';

const router = Router();

// POST /api/migrations
// Body: { conversations_json: object, claude_project_id?: string }
// Response 202: { job_id: string, status: 'pending', created_at: string }
async function createMigration(req: Request, res: Response): Promise<void> {
  try {
    const { conversations_json, claude_project_id } = req.body;

    if (!conversations_json || typeof conversations_json !== 'object') {
      res.status(400).json({ error: 'conversations_json is required and must be an object' });
      return;
    }

    const userId: string = (req as any).user?.id || (req as any).userId;

    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const job = await createMigrationJob({
      userId,
      conversationsJson: conversations_json,
      claudeProjectId: claude_project_id,
    });

    // Kick off the migration job asynchronously — do NOT await
    runMigrationJob(job.id)
      .then(() => {
        console.error(`[Migration] jobId=${job.id} completed successfully`);
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        console.error(`[Migration] jobId=${job.id} failed with error: ${message}`);
      });

    res.status(202).json({
      job_id: job.id,
      status: 'pending',
      created_at: job.createdAt.toISOString(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[Migration] createMigration error: ${message}`);
    res.status(500).json({ error: 'Failed to create migration job' });
  }
}

// GET /api/migrations
// Query: ?limit=20&offset=0
// Response 200: { jobs: MigrationJob[], total: number, limit: number, offset: number }
async function listMigrations(req: Request, res: Response): Promise<void> {
  try {
    const userId: string = (req as any).user?.id || (req as any).userId;

    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const limitParam = req.query.limit;
    const offsetParam = req.query.offset;

    const limit = limitParam !== undefined ? parseInt(String(limitParam), 10) : 20;
    const offset = offsetParam !== undefined ? parseInt(String(offsetParam), 10) : 0;

    if (isNaN(limit) || limit < 0) {
      res.status(400).json({ error: 'limit must be a non-negative integer' });
      return;
    }

    if (isNaN(offset) || offset < 0) {
      res.status(400).json({ error: 'offset must be a non-negative integer' });
      return;
    }

    const { jobs, total } = await listMigrationJobs(userId, limit, offset);

    res.status(200).json({
      jobs,
      total,
      limit,
      offset,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[Migration] listMigrations error: ${message}`);
    res.status(500).json({ error: 'Failed to list migration jobs' });
  }
}

// GET /api/migrations/:id/status
// Response 200: { job_id: string, status: MigrationStatus, metadata: MigrationMetadata, error_message: string | null, updated_at: string }
// Response 404: { error: 'Migration not found' }
async function getMigrationStatusRoute(req: Request, res: Response): Promise<void> {
  try {
    const userId: string = (req as any).user?.id || (req as any).userId;

    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const { id } = req.params;

    if (!id) {
      res.status(400).json({ error: 'Migration ID is required' });
      return;
    }

    // First check the job exists and belongs to the user
    const job = await getMigrationJob(id, userId);

    if (!job) {
      res.status(404).json({ error: 'Migration not found' });
      return;
    }

    const statusResult = await getMigrationStatus(id, userId);

    res.status(200).json({
      job_id: id,
      status: statusResult.status,
      metadata: statusResult.metadata,
      error_message: statusResult.errorMessage,
      updated_at: job.updatedAt.toISOString(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[Migration] getMigrationStatusRoute error for id=${req.params.id}: ${message}`);
    res.status(500).json({ error: 'Failed to retrieve migration status' });
  }
}

// GET /api/migrations/:id
// Response 200: MigrationJob (full object)
// Response 404: { error: 'Migration not found' }
async function getMigrationById(req: Request, res: Response): Promise<void> {
  try {
    const userId: string = (req as any).user?.id || (req as any).userId;

    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const { id } = req.params;

    if (!id) {
      res.status(400).json({ error: 'Migration ID is required' });
      return;
    }

    const job = await getMigrationJob(id, userId);

    if (!job) {
      res.status(404).json({ error: 'Migration not found' });
      return;
    }

    res.status(200).json(job);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[Migration] getMigrationById error for id=${req.params.id}: ${message}`);
    res.status(500).json({ error: 'Failed to retrieve migration job' });
  }
}

// Route wiring
router.post('/', createMigration);
router.get('/', listMigrations);
router.get('/:id/status', getMigrationStatusRoute);
router.get('/:id', getMigrationById);

export default router;