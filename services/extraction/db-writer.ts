import { Pool, PoolClient } from 'pg';
import { v4 as uuidv4 } from 'uuid';

// ---------------------------------------------------------------------------
// DB connection
// ---------------------------------------------------------------------------

let pool: Pool | null = null;

function getPool(): Pool {
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });

    pool.on('error', (err) => {
      console.error('[db-writer] Unexpected pool error', err);
    });
  }
  return pool;
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ExtractionJobState =
  | 'waiting'
  | 'active'
  | 'completed'
  | 'failed'
  | 'delayed';

export interface ExtractionJobRow {
  id: string;
  user_id: string;
  upload_id: string;
  state: ExtractionJobState;
  progress: number;
  profile_id: string | null;
  file_path: string;
  error_message: string | null;
  tokens_used: number | null;
  duration_ms: number | null;
  bull_job_id: string | null;
  requested_at: Date;
  completed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface CreateExtractionJobParams {
  userId: string;
  filePath: string;
  uploadId?: string;
  bullJobId?: string;
  existingProfileId?: string;
  requestedAt?: Date;
}

export interface UpdateExtractionJobParams {
  state?: ExtractionJobState;
  progress?: number;
  profileId?: string;
  errorMessage?: string;
  tokensUsed?: number;
  durationMs?: number;
  bullJobId?: string;
  completedAt?: Date;
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function toSnakeRow(row: Record<string, unknown>): ExtractionJobRow {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    upload_id: row.upload_id as string,
    state: row.state as ExtractionJobState,
    progress: row.progress as number,
    profile_id: (row.profile_id as string | null) ?? null,
    file_path: row.file_path as string,
    error_message: (row.error_message as string | null) ?? null,
    tokens_used: (row.tokens_used as number | null) ?? null,
    duration_ms: (row.duration_ms as number | null) ?? null,
    bull_job_id: (row.bull_job_id as string | null) ?? null,
    requested_at: new Date(row.requested_at as string),
    completed_at: row.completed_at ? new Date(row.completed_at as string) : null,
    created_at: new Date(row.created_at as string),
    updated_at: new Date(row.updated_at as string),
  };
}

async function withClient<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getPool().connect();
  try {
    return await fn(client);
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Create a new extraction_jobs row at the start of the pipeline.
 * Returns the full row including the generated id.
 */
export async function createExtractionJob(
  params: CreateExtractionJobParams
): Promise<ExtractionJobRow> {
  const id = uuidv4();
  const uploadId = params.uploadId ?? uuidv4();
  const requestedAt = params.requestedAt ?? new Date();

  const query = `
    INSERT INTO extraction_jobs (
      id,
      user_id,
      upload_id,
      state,
      progress,
      profile_id,
      file_path,
      error_message,
      tokens_used,
      duration_ms,
      bull_job_id,
      requested_at,
      completed_at,
      created_at,
      updated_at
    ) VALUES (
      $1, $2, $3,
      'waiting',
      0,
      $4,
      $5,
      NULL,
      NULL,
      NULL,
      $6,
      $7,
      NULL,
      NOW(),
      NOW()
    )
    RETURNING *
  `;

  const values = [
    id,
    params.userId,
    uploadId,
    params.existingProfileId ?? null,
    params.filePath,
    params.bullJobId ?? null,
    requestedAt,
  ];

  return withClient(async (client) => {
    const result = await client.query(query, values);
    if (result.rows.length === 0) {
      throw new Error('[db-writer] createExtractionJob: INSERT returned no rows');
    }
    return toSnakeRow(result.rows[0]);
  });
}

/**
 * Fetch a single extraction_jobs row by its primary key.
 * Returns null if not found.
 */
export async function getExtractionJob(
  jobId: string
): Promise<ExtractionJobRow | null> {
  const query = `
    SELECT *
    FROM extraction_jobs
    WHERE id = $1
    LIMIT 1
  `;

  return withClient(async (client) => {
    const result = await client.query(query, [jobId]);
    if (result.rows.length === 0) return null;
    return toSnakeRow(result.rows[0]);
  });
}

/**
 * Fetch an extraction_jobs row by its Bull job id.
 * Returns null if not found.
 */
export async function getExtractionJobByBullId(
  bullJobId: string
): Promise<ExtractionJobRow | null> {
  const query = `
    SELECT *
    FROM extraction_jobs
    WHERE bull_job_id = $1
    ORDER BY created_at DESC
    LIMIT 1
  `;

  return withClient(async (client) => {
    const result = await client.query(query, [bullJobId]);
    if (result.rows.length === 0) return null;
    return toSnakeRow(result.rows[0]);
  });
}

/**
 * List extraction_jobs rows for a given user, newest first.
 */
export async function listExtractionJobsForUser(
  userId: string,
  limit = 20,
  offset = 0
): Promise<ExtractionJobRow[]> {
  const query = `
    SELECT *
    FROM extraction_jobs
    WHERE user_id = $1
    ORDER BY created_at DESC
    LIMIT $2 OFFSET $3
  `;

  return withClient(async (client) => {
    const result = await client.query(query, [userId, limit, offset]);
    return result.rows.map(toSnakeRow);
  });
}

/**
 * Partial update of an extraction_jobs row.
 * Only the fields present in `params` are updated; updated_at is always refreshed.
 */
export async function updateExtractionJob(
  jobId: string,
  params: UpdateExtractionJobParams
): Promise<ExtractionJobRow> {
  const setClauses: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  function addField(column: string, value: unknown): void {
    setClauses.push(`${column} = $${idx++}`);
    values.push(value);
  }

  if (params.state !== undefined) addField('state', params.state);
  if (params.progress !== undefined) addField('progress', params.progress);
  if (params.profileId !== undefined) addField('profile_id', params.profileId);
  if (params.errorMessage !== undefined) addField('error_message', params.errorMessage);
  if (params.tokensUsed !== undefined) addField('tokens_used', params.tokensUsed);
  if (params.durationMs !== undefined) addField('duration_ms', params.durationMs);
  if (params.bullJobId !== undefined) addField('bull_job_id', params.bullJobId);
  if (params.completedAt !== undefined) addField('completed_at', params.completedAt);

  // Always bump updated_at
  setClauses.push(`updated_at = NOW()`);

  if (setClauses.length === 1) {
    // Only updated_at — still a valid update, proceed
  }

  values.push(jobId);
  const whereIdx = idx;

  const query = `
    UPDATE extraction_jobs
    SET ${setClauses.join(', ')}
    WHERE id = $${whereIdx}
    RETURNING *
  `;

  return withClient(async (client) => {
    const result = await client.query(query, values);
    if (result.rows.length === 0) {
      throw new Error(
        `[db-writer] updateExtractionJob: no row found with id=${jobId}`
      );
    }
    return toSnakeRow(result.rows[0]);
  });
}

/**
 * Convenience: mark a job as active with optional progress.
 */
export async function markJobActive(
  jobId: string,
  bullJobId?: string
): Promise<ExtractionJobRow> {
  return updateExtractionJob(jobId, {
    state: 'active',
    progress: 5,
    ...(bullJobId ? { bullJobId } : {}),
  });
}

/**
 * Convenience: update progress percentage while the job is running.
 */
export async function updateJobProgress(
  jobId: string,
  progress: number
): Promise<ExtractionJobRow> {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  return updateExtractionJob(jobId, { progress: clamped });
}

/**
 * Convenience: mark a job as completed with result data.
 */
export async function markJobCompleted(
  jobId: string,
  params: {
    profileId: string;
    tokensUsed: number;
    durationMs: number;
  }
): Promise<ExtractionJobRow> {
  return updateExtractionJob(jobId, {
    state: 'completed',
    progress: 100,
    profileId: params.profileId,
    tokensUsed: params.tokensUsed,
    durationMs: params.durationMs,
    completedAt: new Date(),
  });
}

/**
 * Convenience: mark a job as failed with an error message.
 */
export async function markJobFailed(
  jobId: string,
  errorMessage: string,
  partial?: { tokensUsed?: number; durationMs?: number }
): Promise<ExtractionJobRow> {
  return updateExtractionJob(jobId, {
    state: 'failed',
    errorMessage,
    completedAt: new Date(),
    ...(partial?.tokensUsed !== undefined ? { tokensUsed: partial.tokensUsed } : {}),
    ...(partial?.durationMs !== undefined ? { durationMs: partial.durationMs } : {}),
  });
}

/**
 * Count jobs in a given state — used for queue-depth checks in the API endpoint.
 */
export async function countJobsByState(
  state: ExtractionJobState
): Promise<number> {
  const query = `
    SELECT COUNT(*) AS cnt
    FROM extraction_jobs
    WHERE state = $1
  `;

  return withClient(async (client) => {
    const result = await client.query(query, [state]);
    return parseInt(result.rows[0].cnt as string, 10);
  });
}

/**
 * Count pending + active jobs for queue capacity enforcement.
 */
export async function countActiveQueueDepth(): Promise<number> {
  const query = `
    SELECT COUNT(*) AS cnt
    FROM extraction_jobs
    WHERE state IN ('waiting', 'active', 'delayed')
  `;

  return withClient(async (client) => {
    const result = await client.query(query);
    return parseInt(result.rows[0].cnt as string, 10);
  });
}

/**
 * Soft-delete / purge old completed or failed jobs beyond retention window.
 * Called from a periodic cleanup task.
 */
export async function purgeExpiredJobs(params: {
  completedOlderThanHours?: number; // default 24
  failedOlderThanHours?: number;    // default 72
}): Promise<{ purgedCount: number }> {
  const completedHours = params.completedOlderThanHours ?? 24;
  const failedHours = params.failedOlderThanHours ?? 72;

  const query = `
    DELETE FROM extraction_jobs
    WHERE
      (state = 'completed' AND completed_at < NOW() - ($1 || ' hours')::INTERVAL)
      OR
      (state = 'failed'    AND completed_at < NOW() - ($2 || ' hours')::INTERVAL)
  `;

  return withClient(async (client) => {
    const result = await client.query(query, [
      String(completedHours),
      String(failedHours),
    ]);
    return { purgedCount: result.rowCount ?? 0 };
  });
}

/**
 * Full upsert used when the Bull worker needs to write an authoritative
 * snapshot of job state (e.g., after process restart recovery).
 */
export async function writeExtractionJob(
  data: Partial<ExtractionJobRow> & Pick<ExtractionJobRow, 'id'>
): Promise<ExtractionJobRow> {
  // Build a targeted update for all provided fields
  const updateParams: UpdateExtractionJobParams = {};

  if (data.state !== undefined) updateParams.state = data.state;
  if (data.progress !== undefined) updateParams.progress = data.progress;
  if (data.profile_id !== undefined) updateParams.profileId = data.profile_id ?? undefined;
  if (data.error_message !== undefined) updateParams.errorMessage = data.error_message ?? undefined;
  if (data.tokens_used !== undefined) updateParams.tokensUsed = data.tokens_used ?? undefined;
  if (data.duration_ms !== undefined) updateParams.durationMs = data.duration_ms ?? undefined;
  if (data.bull_job_id !== undefined) updateParams.bullJobId = data.bull_job_id ?? undefined;
  if (data.completed_at !== undefined) updateParams.completedAt = data.completed_at ?? undefined;

  // If row already exists, update it
  const existing = await getExtractionJob(data.id);
  if (existing) {
    return updateExtractionJob(data.id, updateParams);
  }

  // Otherwise perform a full insert (used during recovery)
  if (!data.user_id || !data.file_path) {
    throw new Error(
      '[db-writer] writeExtractionJob: user_id and file_path required for new row insert'
    );
  }

  const query = `
    INSERT INTO extraction_jobs (
      id,
      user_id,
      upload_id,
      state,
      progress,
      profile_id,
      file_path,
      error_message,
      tokens_used,
      duration_ms,
      bull_job_id,
      requested_at,
      completed_at,
      created_at,
      updated_at
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW(), NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      state         = EXCLUDED.state,
      progress      = EXCLUDED.progress,
      profile_id    = EXCLUDED.profile_id,
      error_message = EXCLUDED.error_message,
      tokens_used   = EXCLUDED.tokens_used,
      duration_ms   = EXCLUDED.duration_ms,
      bull_job_id   = EXCLUDED.bull_job_id,
      completed_at  = EXCLUDED.completed_at,
      updated_at    = NOW()
    RETURNING *
  `;

  const values = [
    data.id,
    data.user_id,
    data.upload_id ?? uuidv4(),
    data.state ?? 'waiting',
    data.progress ?? 0,
    data.profile_id ?? null,
    data.file_path,
    data.error_message ?? null,
    data.tokens_used ?? null,
    data.duration_ms ?? null,
    data.bull_job_id ?? null,
    data.requested_at ?? new Date(),
    data.completed_at ?? null,
  ];

  return withClient(async (client) => {
    const result = await client.query(query, values);
    if (result.rows.length === 0) {
      throw new Error('[db-writer] writeExtractionJob: upsert returned no rows');
    }
    return toSnakeRow(result.rows[0]);
  });
}

/**
 * Associate a Bull job id with an existing extraction_jobs row.
 * Called immediately after `enqueueExtractionJob()` returns.
 */
export async function attachBullJobId(
  jobId: string,
  bullJobId: string
): Promise<ExtractionJobRow> {
  return updateExtractionJob(jobId, { bullJobId });
}

/**
 * Fetch jobs that are stuck in 'active' state older than a threshold.
 * Used by a watchdog to detect crashed workers.
 */
export async function findStuckJobs(
  olderThanMinutes = 30
): Promise<ExtractionJobRow[]> {
  const query = `
    SELECT *
    FROM extraction_jobs
    WHERE
      state = 'active'
      AND updated_at < NOW() - ($1 || ' minutes')::INTERVAL
    ORDER BY updated_at ASC
  `;

  return withClient(async (client) => {
    const result = await client.query(query, [String(olderThanMinutes)]);
    return result.rows.map(toSnakeRow);
  });
}

/**
 * Gracefully close the connection pool.
 * Call this during process shutdown.
 */
export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}