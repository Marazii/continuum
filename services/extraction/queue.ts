import { Queue, Worker, Job, QueueEvents } from 'bullmq';
import IORedis from 'ioredis';
import { parseChatGPTExport } from '../parser/chatgpt-parser';
import { extractLMEFProfile } from './nlp-extractor';
import { validateAgainstSchema } from './nlp-extractor';
import { encryptSensitiveFields } from '../../src/lib/encryption';
import { createProfile, updateProfile } from '../../src/api/profiles';
import { updateExtractionJob } from './db-writer';

// ---------------------------------------------------------------------------
// Redis connection
// ---------------------------------------------------------------------------

const redisConnection = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
});

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ExtractionJobData {
  userId: string;
  uploadId: string;
  filePath: string;
  existingProfileId?: string;
  requestedAt: string;
}

export interface ExtractionJobResult {
  profileId: string;
  success: boolean;
  error?: string;
}

export type JobState = 'waiting' | 'active' | 'completed' | 'failed' | 'delayed';

export type JobStatus = {
  id: string;
  state: JobState;
  progress: number;
  result?: ExtractionJobResult;
  error?: string;
  createdAt: string;
  updatedAt: string;
};

// ---------------------------------------------------------------------------
// Queue configuration
// ---------------------------------------------------------------------------

const QUEUE_NAME = 'lmef-extraction';

const defaultJobOptions = {
  attempts: 3,
  backoff: {
    type: 'exponential' as const,
    delay: 5000,
  },
  removeOnComplete: {
    age: 24 * 60 * 60, // 24 hours in seconds
    count: 1000,
  },
  removeOnFail: {
    age: 72 * 60 * 60, // 72 hours in seconds
    count: 5000,
  },
};

// ---------------------------------------------------------------------------
// Queue instance (singleton)
// ---------------------------------------------------------------------------

export const extractionQueue = new Queue<ExtractionJobData, ExtractionJobResult>(QUEUE_NAME, {
  connection: redisConnection,
  defaultJobOptions,
});

// ---------------------------------------------------------------------------
// Worker factory
// ---------------------------------------------------------------------------

export function createExtractionWorker(): Worker<ExtractionJobData, ExtractionJobResult> {
  const concurrency = parseInt(process.env.EXTRACTION_CONCURRENCY || '2', 10);

  const worker = new Worker<ExtractionJobData, ExtractionJobResult>(
    QUEUE_NAME,
    async (job: Job<ExtractionJobData, ExtractionJobResult>) => {
      const { userId, uploadId, filePath, existingProfileId, requestedAt } = job.data;
      const startTime = Date.now();

      try {
        // ----------------------------------------------------------------
        // Step 1 — Job started
        // ----------------------------------------------------------------
        await job.updateProgress(5);
        await updateExtractionJob(uploadId, {
          state: 'active',
          progress: 5,
          bull_job_id: job.id ?? null,
        });

        // ----------------------------------------------------------------
        // Step 2 — Parse uploaded file
        // ----------------------------------------------------------------
        const fs = await import('fs/promises');
        const fileContents = await fs.readFile(filePath, 'utf-8');
        const rawData = JSON.parse(fileContents);

        const signals = await parseChatGPTExport(rawData);

        await job.updateProgress(20);
        await updateExtractionJob(uploadId, {
          state: 'active',
          progress: 20,
        });

        // ----------------------------------------------------------------
        // Step 3 — Extract LMEF profile (long step)
        // ----------------------------------------------------------------
        const extractionResult = await extractLMEFProfile({
          userId,
          signals,
          existingProfileId,
          jobId: job.id ?? uploadId,
        });

        await job.updateProgress(80);
        await updateExtractionJob(uploadId, {
          state: 'active',
          progress: 80,
        });

        // ----------------------------------------------------------------
        // Step 4 — Validate
        // ----------------------------------------------------------------
        const validation = validateAgainstSchema(extractionResult.lmefProfile);
        if (!validation.valid) {
          throw new Error(`Schema validation failed: ${validation.errors.join('; ')}`);
        }

        // ----------------------------------------------------------------
        // Step 5 — Encrypt sensitive fields
        // ----------------------------------------------------------------
        const encryptedProfile = await encryptSensitiveFields(extractionResult.lmefProfile);

        // ----------------------------------------------------------------
        // Step 6 — Write to DB
        // ----------------------------------------------------------------
        let profileId: string;

        if (existingProfileId) {
          const updated = await updateProfile(existingProfileId, {
            userId,
            lmefData: encryptedProfile,
            tokensUsed: extractionResult.tokensUsed,
            sourceHash: encryptedProfile.privacy_metadata.source_hash,
          });
          profileId = updated.id;
        } else {
          const created = await createProfile({
            userId,
            lmefData: encryptedProfile,
            tokensUsed: extractionResult.tokensUsed,
            sourceHash: encryptedProfile.privacy_metadata.source_hash,
          });
          profileId = created.id;
        }

        const durationMs = Date.now() - startTime;

        // ----------------------------------------------------------------
        // Step 7 — Mark complete
        // ----------------------------------------------------------------
        await job.updateProgress(100);
        await updateExtractionJob(uploadId, {
          state: 'completed',
          progress: 100,
          profile_id: profileId,
          tokens_used: extractionResult.tokensUsed,
          duration_ms: durationMs,
          completed_at: new Date().toISOString(),
        });

        const result: ExtractionJobResult = {
          profileId,
          success: true,
        };

        return result;
      } catch (err: unknown) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        const durationMs = Date.now() - startTime;

        console.error(`[ExtractionWorker] Job ${job.id} failed:`, errorMessage);

        await updateExtractionJob(uploadId, {
          state: 'failed',
          error_message: errorMessage,
          duration_ms: durationMs,
        }).catch((dbErr: unknown) => {
          console.error('[ExtractionWorker] Failed to update job status in DB:', dbErr);
        });

        throw err;
      }
    },
    {
      connection: redisConnection,
      concurrency,
    }
  );

  // -----------------------------------------------------------------------
  // Worker event handlers
  // -----------------------------------------------------------------------

  worker.on('completed', (job: Job<ExtractionJobData, ExtractionJobResult>, result: ExtractionJobResult) => {
    console.info(`[ExtractionWorker] Job ${job.id} completed. profileId=${result.profileId}`);
  });

  worker.on('failed', (job: Job<ExtractionJobData, ExtractionJobResult> | undefined, err: Error) => {
    console.error(`[ExtractionWorker] Job ${job?.id ?? 'unknown'} failed after all attempts: ${err.message}`);
  });

  worker.on('error', (err: Error) => {
    console.error('[ExtractionWorker] Worker error:', err);
  });

  worker.on('active', (job: Job<ExtractionJobData, ExtractionJobResult>) => {
    console.info(`[ExtractionWorker] Job ${job.id} is now active`);
  });

  worker.on('stalled', (jobId: string) => {
    console.warn(`[ExtractionWorker] Job ${jobId} stalled`);
  });

  return worker;
}

// ---------------------------------------------------------------------------
// Enqueue helper
// ---------------------------------------------------------------------------

/**
 * Enqueues a new extraction job and returns the BullMQ job ID.
 */
export async function enqueueExtractionJob(data: ExtractionJobData): Promise<string> {
  const job = await extractionQueue.add(
    'extract',
    data,
    {
      // Use uploadId as the job ID dedup key to prevent double-enqueue
      jobId: `upload-${data.uploadId}`,
    }
  );

  if (!job.id) {
    throw new Error('Failed to enqueue extraction job: no job ID returned');
  }

  return job.id;
}

// ---------------------------------------------------------------------------
// Status helper
// ---------------------------------------------------------------------------

/**
 * Returns the current status of an extraction job by BullMQ job ID.
 */
export async function getJobStatus(jobId: string): Promise<JobStatus> {
  const job = await extractionQueue.getJob(jobId);

  if (!job) {
    throw new Error(`Job not found: ${jobId}`);
  }

  const rawState = await job.getState();

  // BullMQ getState() returns: 'waiting' | 'active' | 'completed' | 'failed' |
  // 'delayed' | 'prioritized' | 'unknown' — map to our subset
  const stateMap: Record<string, JobState> = {
    waiting: 'waiting',
    active: 'active',
    completed: 'completed',
    failed: 'failed',
    delayed: 'delayed',
    prioritized: 'waiting',
    unknown: 'waiting',
  };

  const state: JobState = stateMap[rawState] ?? 'waiting';

  const progress =
    typeof job.progress === 'number'
      ? job.progress
      : typeof job.progress === 'object' && job.progress !== null
      ? (job.progress as { value?: number }).value ?? 0
      : 0;

  const createdAt = job.timestamp ? new Date(job.timestamp).toISOString() : new Date().toISOString();
  const processedOn = job.processedOn ? new Date(job.processedOn).toISOString() : createdAt;
  const finishedOn = job.finishedOn ? new Date(job.finishedOn).toISOString() : processedOn;

  const updatedAt =
    rawState === 'completed' || rawState === 'failed' ? finishedOn : processedOn;

  const status: JobStatus = {
    id: job.id ?? jobId,
    state,
    progress,
    createdAt,
    updatedAt,
  };

  if (rawState === 'completed' && job.returnvalue) {
    status.result = job.returnvalue as ExtractionJobResult;
  }

  if (rawState === 'failed') {
    status.error = job.failedReason ?? 'Unknown error';
    status.result = {
      profileId: '',
      success: false,
      error: job.failedReason ?? 'Unknown error',
    };
  }

  return status;
}

// ---------------------------------------------------------------------------
// Queue depth helper
// ---------------------------------------------------------------------------

/**
 * Returns the total number of jobs currently waiting or active in the queue.
 */
export async function getQueueDepth(): Promise<number> {
  const [waiting, active, delayed] = await Promise.all([
    extractionQueue.getWaitingCount(),
    extractionQueue.getActiveCount(),
    extractionQueue.getDelayedCount(),
  ]);

  return waiting + active + delayed;
}

// ---------------------------------------------------------------------------
// Graceful shutdown helpers
// ---------------------------------------------------------------------------

/**
 * Closes the queue and its Redis connection gracefully.
 * Call during process shutdown (SIGTERM/SIGINT).
 */
export async function closeQueue(): Promise<void> {
  await extractionQueue.close();
}

/**
 * Closes the Redis connection used by this module.
 * Should be called after closeQueue() during shutdown.
 */
export async function closeRedisConnection(): Promise<void> {
  await redisConnection.quit();
}