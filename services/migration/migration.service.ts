import { v4 as uuidv4 } from 'uuid';
import db from '../../db/client';
import * as chatgptParser from '../chatgpt/parser.service';
import * as extractionService from '../nlp/extraction.service';
import * as claudeAdapter from '../claude/claude.adapter';
import * as profileService from '../lmef/profile.service';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type MigrationStatus =
  | 'pending'
  | 'extracting'
  | 'packaging'
  | 'injecting'
  | 'completed'
  | 'failed';

export interface MigrationJob {
  id: string;
  userId: string;
  sourceModel: 'chatgpt';
  targetModel: 'claude';
  status: MigrationStatus;
  lmefProfileId: string | null;
  errorMessage: string | null;
  metadata: MigrationMetadata;
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
}

export interface MigrationMetadata {
  conversationFileSize?: number;
  messagesProcessed?: number;
  extractionDurationMs?: number;
  injectionDurationMs?: number;
  lmefVersion?: string;
  claudeProjectId?: string;
  systemPrompt?: string;
  successRate?: number;
  stagesCompleted?: MigrationStatus[];
}

export interface CreateMigrationInput {
  userId: string;
  conversationsJson: object;
  claudeProjectId?: string;
}

export interface MigrationResult {
  job: MigrationJob;
  lmefProfile?: object;
  systemPrompt?: string;
}

// ---------------------------------------------------------------------------
// Internal DB row shape
// ---------------------------------------------------------------------------

interface MigrationHistoryRow {
  id: string;
  user_id: string;
  source_model: string;
  target_model: string;
  status: string;
  lmef_profile_id: string | null;
  error_message: string | null;
  metadata: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
  completed_at: Date | null;
}

// ---------------------------------------------------------------------------
// Mapping helper
// ---------------------------------------------------------------------------

function rowToJob(row: MigrationHistoryRow): MigrationJob {
  return {
    id: row.id,
    userId: row.user_id,
    sourceModel: row.source_model as 'chatgpt',
    targetModel: row.target_model as 'claude',
    status: row.status as MigrationStatus,
    lmefProfileId: row.lmef_profile_id,
    errorMessage: row.error_message,
    metadata: (row.metadata as MigrationMetadata) ?? {},
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at,
  };
}

// ---------------------------------------------------------------------------
// Internal DB update helper
// ---------------------------------------------------------------------------

async function updateMigrationRecord(
  jobId: string,
  fields: Partial<
    Pick<
      MigrationJob,
      | 'status'
      | 'lmefProfileId'
      | 'errorMessage'
      | 'completedAt'
    > & { metadata: MigrationMetadata }
  >,
): Promise<void> {
  const setClauses: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (fields.status !== undefined) {
    setClauses.push(`status = $${paramIndex++}`);
    values.push(fields.status);
  }

  if (fields.lmefProfileId !== undefined) {
    setClauses.push(`lmef_profile_id = $${paramIndex++}`);
    values.push(fields.lmefProfileId);
  }

  if (fields.errorMessage !== undefined) {
    setClauses.push(`error_message = $${paramIndex++}`);
    values.push(fields.errorMessage);
  }

  if (fields.completedAt !== undefined) {
    setClauses.push(`completed_at = $${paramIndex++}`);
    values.push(fields.completedAt);
  }

  if (fields.metadata !== undefined) {
    setClauses.push(`metadata = $${paramIndex++}`);
    values.push(JSON.stringify(fields.metadata));
  }

  // Always update updated_at
  setClauses.push(`updated_at = NOW()`);

  if (setClauses.length === 1) {
    // Only updated_at — still run to refresh the timestamp
  }

  values.push(jobId);
  const query = `UPDATE migration_history SET ${setClauses.join(', ')} WHERE id = $${paramIndex}`;

  await db.query(query, values);
}

// ---------------------------------------------------------------------------
// Exported service functions
// ---------------------------------------------------------------------------

/**
 * Creates a new migration job record in `pending` state.
 * Does NOT start execution — caller must invoke runMigrationJob separately.
 */
export async function createMigrationJob(
  input: CreateMigrationInput,
): Promise<MigrationJob> {
  const { userId, conversationsJson, claudeProjectId } = input;
  const id = uuidv4();

  const initialMetadata: MigrationMetadata = {
    stagesCompleted: [],
    ...(claudeProjectId ? { claudeProjectId } : {}),
    ...(conversationsJson
      ? {
          conversationFileSize: Buffer.byteLength(
            JSON.stringify(conversationsJson),
            'utf8',
          ),
        }
      : {}),
  };

  const insertQuery = `
    INSERT INTO migration_history (
      id,
      user_id,
      source_model,
      target_model,
      status,
      lmef_profile_id,
      error_message,
      metadata,
      created_at,
      updated_at,
      completed_at
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW(), NULL
    )
    RETURNING *
  `;

  const result = await db.query<MigrationHistoryRow>(insertQuery, [
    id,
    userId,
    'chatgpt',
    'claude',
    'pending',
    null,
    null,
    JSON.stringify(initialMetadata),
  ]);

  const row = result.rows[0];
  if (!row) {
    throw new Error(`Failed to create migration job for user ${userId}`);
  }

  return rowToJob(row);
}

/**
 * Executes the full migration pipeline for a given job ID.
 * Transitions through: pending → extracting → packaging → injecting → completed
 * On any error, transitions to failed and re-throws.
 */
export async function runMigrationJob(jobId: string): Promise<MigrationResult> {
  // Load the job to get conversationsJson from metadata or re-fetch input.
  // We store conversationsJson in a separate ephemeral store or pass it in.
  // Since we can't store large blobs in DB, we keep a in-process map for the
  // duration of the job (caller must have stored it before calling runMigrationJob).
  const conversationsJson = pendingConversations.get(jobId);
  if (!conversationsJson) {
    const errMsg = `No conversation data found in memory for jobId=${jobId}. Data may have been lost on restart.`;
    console.error(`[migration] ${errMsg} jobId=${jobId}`);
    await updateMigrationRecord(jobId, {
      status: 'failed',
      errorMessage: errMsg,
      completedAt: new Date(),
    });
    throw new Error(errMsg);
  }

  // Fetch current job record
  const jobResult = await db.query<MigrationHistoryRow>(
    'SELECT * FROM migration_history WHERE id = $1',
    [jobId],
  );
  const jobRow = jobResult.rows[0];
  if (!jobRow) {
    throw new Error(`Migration job not found: ${jobId}`);
  }

  const job = rowToJob(jobRow);
  const userId = job.userId;
  const claudeProjectId = job.metadata.claudeProjectId;
  const stagesCompleted: MigrationStatus[] = [];

  let currentMetadata: MigrationMetadata = { ...job.metadata, stagesCompleted };

  try {
    // ------------------------------------------------------------------
    // Stage 1 — EXTRACTING
    // ------------------------------------------------------------------
    await updateMigrationRecord(jobId, { status: 'extracting', metadata: currentMetadata });
    const extractStart = Date.now();

    let rawSignals: unknown;
    try {
      rawSignals = await chatgptParser.parseConversations(conversationsJson);
    } catch (err) {
      throw new Error(
        `ChatGPT parsing failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    let lmefProfile: object;
    try {
      lmefProfile = await extractionService.extractLMEFProfile(rawSignals, userId);
    } catch (err) {
      throw new Error(
        `LMEF extraction failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    const extractionDurationMs = Date.now() - extractStart;
    const messagesProcessed =
      (rawSignals as { messagesProcessed?: number })?.messagesProcessed ??
      Array.isArray(rawSignals)
        ? (rawSignals as unknown[]).length
        : undefined;

    let profileId: string;
    try {
      const createdProfile = await profileService.createProfile(userId, lmefProfile);
      profileId = createdProfile.id ?? createdProfile.profileId ?? createdProfile._id;
      if (!profileId) {
        throw new Error('Profile service did not return a valid id');
      }
    } catch (err) {
      throw new Error(
        `LMEF profile creation failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    await updateMigrationRecord(jobId, { lmefProfileId: profileId });

    stagesCompleted.push('extracting');
    currentMetadata = {
      ...currentMetadata,
      extractionDurationMs,
      messagesProcessed: typeof messagesProcessed === 'number' ? messagesProcessed : currentMetadata.messagesProcessed,
      stagesCompleted: [...stagesCompleted],
    };

    await updateMigrationRecord(jobId, {
      lmefProfileId: profileId,
      metadata: currentMetadata,
    });

    // ------------------------------------------------------------------
    // Stage 2 — PACKAGING
    // ------------------------------------------------------------------
    await updateMigrationRecord(jobId, { status: 'packaging', metadata: currentMetadata });

    // Validate LMEF profile — check for required top-level fields
    validateLmefProfile(lmefProfile);

    const lmefVersion =
      (lmefProfile as { version?: string }).version ?? '1.0';

    stagesCompleted.push('packaging');
    currentMetadata = {
      ...currentMetadata,
      lmefVersion,
      stagesCompleted: [...stagesCompleted],
    };

    await updateMigrationRecord(jobId, { status: 'packaging', metadata: currentMetadata });

    // ------------------------------------------------------------------
    // Stage 3 — INJECTING
    // ------------------------------------------------------------------
    await updateMigrationRecord(jobId, { status: 'injecting', metadata: currentMetadata });
    const injectStart = Date.now();

    let injectionResult: { systemPrompt?: string; projectId?: string };
    try {
      injectionResult = await claudeAdapter.injectProfile(lmefProfile, {
        projectId: claudeProjectId,
      });
    } catch (err) {
      throw new Error(
        `Claude injection failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    const injectionDurationMs = Date.now() - injectStart;
    const systemPrompt = injectionResult?.systemPrompt;
    const resolvedProjectId = injectionResult?.projectId ?? claudeProjectId;

    stagesCompleted.push('injecting');
    currentMetadata = {
      ...currentMetadata,
      injectionDurationMs,
      claudeProjectId: resolvedProjectId,
      systemPrompt,
      stagesCompleted: [...stagesCompleted],
    };

    // ------------------------------------------------------------------
    // Stage 4 — COMPLETED
    // ------------------------------------------------------------------
    const successRate = stagesCompleted.length >= 3 ? 1.0 : stagesCompleted.length / 3;
    stagesCompleted.push('completed');

    currentMetadata = {
      ...currentMetadata,
      successRate,
      stagesCompleted: [...stagesCompleted],
    };

    await updateMigrationRecord(jobId, {
      status: 'completed',
      completedAt: new Date(),
      metadata: currentMetadata,
    });

    // Clean up in-process conversation data
    pendingConversations.delete(jobId);

    // Fetch final job state
    const finalResult = await db.query<MigrationHistoryRow>(
      'SELECT * FROM migration_history WHERE id = $1',
      [jobId],
    );
    const finalJob = rowToJob(finalResult.rows[0]);

    return {
      job: finalJob,
      lmefProfile,
      systemPrompt,
    };
  } catch (err) {
    const errorMessage =
      err instanceof Error ? err.message : String(err);

    console.error(
      `[migration] runMigrationJob failed jobId=${jobId} error="${errorMessage}"`,
    );

    try {
      await updateMigrationRecord(jobId, {
        status: 'failed',
        errorMessage,
        completedAt: new Date(),
        metadata: {
          ...currentMetadata,
          stagesCompleted: [...stagesCompleted],
          successRate: stagesCompleted.length > 0 ? stagesCompleted.length / 3 : 0,
        },
      });
    } catch (dbErr) {
      console.error(
        `[migration] Failed to persist failure state jobId=${jobId}`,
        dbErr,
      );
    }

    // Clean up in-process conversation data on failure too
    pendingConversations.delete(jobId);

    throw err;
  }
}

/**
 * Retrieves a single migration job by ID, scoped to a specific user.
 */
export async function getMigrationJob(
  jobId: string,
  userId: string,
): Promise<MigrationJob | null> {
  const result = await db.query<MigrationHistoryRow>(
    'SELECT * FROM migration_history WHERE id = $1 AND user_id = $2',
    [jobId, userId],
  );

  if (result.rows.length === 0) {
    return null;
  }

  return rowToJob(result.rows[0]);
}

/**
 * Lists migration jobs for a user with pagination.
 */
export async function listMigrationJobs(
  userId: string,
  limit: number = 20,
  offset: number = 0,
): Promise<{ jobs: MigrationJob[]; total: number }> {
  const [dataResult, countResult] = await Promise.all([
    db.query<MigrationHistoryRow>(
      `SELECT * FROM migration_history
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset],
    ),
    db.query<{ count: string }>(
      'SELECT COUNT(*) as count FROM migration_history WHERE user_id = $1',
      [userId],
    ),
  ]);

  const jobs = dataResult.rows.map(rowToJob);
  const total = parseInt(countResult.rows[0]?.count ?? '0', 10);

  return { jobs, total };
}

/**
 * Returns the current status, metadata, and error message for a migration job.
 * Returns null-equivalent shaped object or throws if not found / not owned.
 */
export async function getMigrationStatus(
  jobId: string,
  userId: string,
): Promise<{
  status: MigrationStatus;
  metadata: MigrationMetadata;
  errorMessage: string | null;
} | null> {
  const result = await db.query<MigrationHistoryRow>(
    'SELECT status, metadata, error_message FROM migration_history WHERE id = $1 AND user_id = $2',
    [jobId, userId],
  );

  if (result.rows.length === 0) {
    return null;
  }

  const row = result.rows[0];

  return {
    status: row.status as MigrationStatus,
    metadata: (row.metadata as MigrationMetadata) ?? {},
    errorMessage: row.error_message,
  };
}

// ---------------------------------------------------------------------------
// In-process conversation storage
// (Keeps large JSON out of DB; scoped to process lifetime)
// ---------------------------------------------------------------------------

const pendingConversations = new Map<string, object>();

/**
 * Store conversation data for a job before running it.
 * Called internally by the router after createMigrationJob.
 */
export function storeConversationData(jobId: string, data: object): void {
  pendingConversations.set(jobId, data);
}

/**
 * Retrieve conversation data for a job (used in tests / debugging).
 */
export function getConversationData(jobId: string): object | undefined {
  return pendingConversations.get(jobId);
}

// ---------------------------------------------------------------------------
// LMEF validation (minimal v1 schema check)
// ---------------------------------------------------------------------------

function validateLmefProfile(profile: object): void {
  if (!profile || typeof profile !== 'object') {
    throw new Error('LMEF profile validation failed: profile must be a non-null object');
  }

  const required = ['communicationStyle', 'vocabulary', 'topics'];
  const missing = required.filter(
    (key) => !(key in profile),
  );

  // We do a best-effort check; if none of the expected keys exist at all,
  // treat it as a malformed profile. Individual downstream systems may do
  // stricter validation.
  if (missing.length === required.length) {
    throw new Error(
      `LMEF profile validation failed: missing required fields [${required.join(', ')}]`,
    );
  }
}