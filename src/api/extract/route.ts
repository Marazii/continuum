import { Router, Request, Response, NextFunction } from 'express';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { authenticate } from '../../middleware/auth';
import { uploadMiddleware, validateUploadedFile, UPLOAD_DIR } from '../../../services/extraction/upload-handler';
import { enqueueExtractionJob, getJobStatus, extractionQueue } from '../../../services/extraction/queue';
import { writeExtractionJob, getExtractionJobByBullId, getExtractionJobById } from '../../../services/extraction/db-writer';

const router = Router();

const MAX_QUEUE_DEPTH = parseInt(process.env.MAX_QUEUE_DEPTH || '100', 10);

// ─── POST /api/extract ───────────────────────────────────────────────────────

router.post(
  '/',
  authenticate,
  uploadMiddleware,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = (req as any).user?.id as string | undefined;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      // Validate file was uploaded
      if (!req.file) {
        res.status(400).json({ error: 'No file uploaded. Use field name "conversations".' });
        return;
      }

      const filePath = req.file.path;

      // Validate uploaded file content
      const validation = await validateUploadedFile(filePath);
      if (!validation.valid) {
        res.status(400).json({ error: validation.reason ?? 'Invalid file.' });
        return;
      }

      // Check queue depth before enqueuing
      const waitingCount = await extractionQueue.getWaitingCount();
      const activeCount = await extractionQueue.getActiveCount();
      const currentDepth = waitingCount + activeCount;

      if (currentDepth >= MAX_QUEUE_DEPTH) {
        res.status(429).json({ error: 'Queue at capacity. Please try again later.' });
        return;
      }

      // Optional: existingProfileId from multipart body
      const existingProfileId =
        typeof req.body?.existingProfileId === 'string' && req.body.existingProfileId.trim()
          ? req.body.existingProfileId.trim()
          : undefined;

      const uploadId = uuidv4();
      const requestedAt = new Date().toISOString();

      // Insert initial DB row before enqueuing
      const dbJob = await writeExtractionJob({
        user_id: userId,
        upload_id: uploadId,
        state: 'waiting',
        progress: 0,
        file_path: filePath,
        requested_at: new Date(),
      });

      // Enqueue the Bull job
      const bullJobId = await enqueueExtractionJob({
        userId,
        uploadId,
        filePath,
        existingProfileId,
        requestedAt,
      });

      // Update DB row with the Bull job ID
      await writeExtractionJob({
        id: dbJob.id,
        bull_job_id: bullJobId,
      });

      const jobId = dbJob.id;
      const statusUrl = `/api/extract/${jobId}`;

      res.status(202).json({ jobId, statusUrl });
    } catch (err) {
      next(err);
    }
  }
);

// ─── GET /api/extract/:jobId ─────────────────────────────────────────────────

router.get(
  '/:jobId',
  authenticate,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = (req as any).user?.id as string | undefined;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const { jobId } = req.params;
      if (!jobId) {
        res.status(400).json({ error: 'Missing jobId.' });
        return;
      }

      // Look up the DB record to verify ownership
      const dbJob = await getExtractionJobById(jobId);
      if (!dbJob) {
        res.status(404).json({ error: 'Job not found.' });
        return;
      }

      // Enforce ownership: user can only query their own jobs
      if (dbJob.user_id !== userId) {
        res.status(404).json({ error: 'Job not found.' });
        return;
      }

      // If we have a Bull job ID, get live status from Bull
      if (dbJob.bull_job_id) {
        try {
          const bullStatus = await getJobStatus(dbJob.bull_job_id);

          // Merge Bull status with DB metadata
          const response = {
            id: jobId,
            state: bullStatus.state,
            progress: bullStatus.progress,
            result: bullStatus.result,
            error: bullStatus.error ?? dbJob.error_message ?? undefined,
            profileId: dbJob.profile_id ?? bullStatus.result?.profileId ?? undefined,
            tokensUsed: dbJob.tokens_used ?? undefined,
            durationMs: dbJob.duration_ms ?? undefined,
            createdAt: dbJob.created_at instanceof Date ? dbJob.created_at.toISOString() : dbJob.created_at,
            updatedAt: dbJob.updated_at instanceof Date ? dbJob.updated_at.toISOString() : dbJob.updated_at,
            completedAt: dbJob.completed_at
              ? dbJob.completed_at instanceof Date
                ? dbJob.completed_at.toISOString()
                : dbJob.completed_at
              : undefined,
          };

          res.status(200).json(response);
          return;
        } catch (_bullErr) {
          // Fall through to DB-only response if Bull job is no longer available (expired)
        }
      }

      // Fall back to DB-only status
      const response = {
        id: jobId,
        state: dbJob.state,
        progress: dbJob.progress,
        result:
          dbJob.state === 'completed' && dbJob.profile_id
            ? { profileId: dbJob.profile_id, success: true }
            : dbJob.state === 'failed'
            ? { profileId: '', success: false, error: dbJob.error_message ?? 'Unknown error' }
            : undefined,
        error: dbJob.error_message ?? undefined,
        profileId: dbJob.profile_id ?? undefined,
        tokensUsed: dbJob.tokens_used ?? undefined,
        durationMs: dbJob.duration_ms ?? undefined,
        createdAt: dbJob.created_at instanceof Date ? dbJob.created_at.toISOString() : dbJob.created_at,
        updatedAt: dbJob.updated_at instanceof Date ? dbJob.updated_at.toISOString() : dbJob.updated_at,
        completedAt: dbJob.completed_at
          ? dbJob.completed_at instanceof Date
            ? dbJob.completed_at.toISOString()
            : dbJob.completed_at
          : undefined,
      };

      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }
);

export default router;