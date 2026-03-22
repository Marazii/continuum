import { db } from '../db/client';
import { getSnapshot } from './backupService';
import { getActiveProfile, saveProfileVersion, overwriteActiveProfile } from './profileService';
import { injectProfile as injectClaude } from '../adapters/claudeAdapter';
import { injectProfile as injectGemini } from '../adapters/geminiAdapter';
import { LMEFProfile } from '../types/lmef';
import { ConnectedModel } from '../types/models';
import {
  RestoreJobResult,
  PropagationResult,
  RestoreLogEntry,
  DryRunResult,
} from '../types/restore';

/**
 * Returns all connected + active models for a given user.
 */
export async function getActiveConnectedModels(userId: string): Promise<ConnectedModel[]> {
  const rows = await db('connected_models')
    .where({ user_id: userId, active: true })
    .select('*');

  return rows.map((row: any) => ({
    id: row.id,
    userId: row.user_id,
    provider: row.provider,
    modelConfig: row.model_config,
    active: row.active,
  }));
}

/**
 * Dispatches injection to the correct adapter based on provider.
 * Returns a PropagationResult.
 */
async function propagateToModel(
  model: ConnectedModel,
  profile: LMEFProfile
): Promise<PropagationResult> {
  const base: Omit<PropagationResult, 'status' | 'error'> = {
    connectedModelId: model.id,
    provider: model.provider,
  };

  try {
    let result;
    const provider = model.provider.toLowerCase();

    if (provider === 'claude' || provider === 'anthropic') {
      result = await injectClaude(model, profile);
    } else if (provider === 'gemini' || provider === 'google') {
      result = await injectGemini(model, profile);
    } else {
      return {
        ...base,
        status: 'skipped',
        error: `Unsupported provider: ${model.provider}`,
      };
    }

    if (result && result.success) {
      return { ...base, status: 'success' };
    } else {
      return {
        ...base,
        status: 'failed',
        error: (result && result.error) ? result.error : 'Injection returned unsuccessful result',
      };
    }
  } catch (err: any) {
    return {
      ...base,
      status: 'failed',
      error: err?.message || 'Unknown error during profile injection',
    };
  }
}

/**
 * Core restore job:
 * 1. Fetch snapshot via backupService.getSnapshot(snapshotId); throw 404 if not found.
 * 2. Assert snapshot.userId === employeeId; throw 403 if mismatch.
 * 3. Fetch current active profile via profileService.getActiveProfile(employeeId).
 * 4. Save current profile as a new version with reason='pre_restore' via profileService.saveProfileVersion.
 * 5. Overwrite active profile with snapshot.profileData via profileService.overwriteActiveProfile.
 * 6. Fetch all active connected models for employeeId.
 * 7. Propagate restored profile to each connected model via propagateToModel(); collect PropagationResult[].
 * 8. Determine overall status: 'success' if all propagations succeeded; 'partial' if ≥1 succeeded and ≥1 failed; 'failed' if all failed or profile overwrite failed.
 * 9. Write restore_log row via writeRestoreLog().
 * 10. Write audit_log row (action='context_restore', metadata includes snapshotId, preRestoreVersionId, status).
 * 11. Return RestoreJobResult.
 *
 * If step 5 (overwriteActiveProfile) throws, set status='failed', skip propagation, still write logs.
 */
export async function executeRestore(
  adminId: string,
  employeeId: string,
  snapshotId: string
): Promise<RestoreJobResult> {
  // Step 1: Fetch snapshot
  const snapshot = await getSnapshot(snapshotId);
  if (!snapshot) {
    const err: any = new Error(`Snapshot not found: ${snapshotId}`);
    err.statusCode = 404;
    throw err;
  }

  // Step 2: Assert ownership
  const snapshotUserId = snapshot.userId || snapshot.user_id;
  if (snapshotUserId !== employeeId) {
    const err: any = new Error('Snapshot does not belong to the specified employee');
    err.statusCode = 403;
    throw err;
  }

  // Step 3: Fetch current active profile
  const currentProfile = await getActiveProfile(employeeId);

  // Step 4: Save current profile as pre-restore version
  let preRestoreVersionId: string | null = null;
  if (currentProfile) {
    const savedVersion = await saveProfileVersion(employeeId, currentProfile, 'pre_restore');
    preRestoreVersionId = savedVersion?.id || null;
  }

  // Step 5: Overwrite active profile
  let propagationResults: PropagationResult[] = [];
  let overwriteFailed = false;
  let overwriteError: string | undefined;

  try {
    await overwriteActiveProfile(employeeId, snapshot.profileData || snapshot.profile_data);
  } catch (err: any) {
    overwriteFailed = true;
    overwriteError = err?.message || 'Failed to overwrite active profile';
  }

  // Step 6 & 7: Propagate if overwrite succeeded
  if (!overwriteFailed) {
    const connectedModels = await getActiveConnectedModels(employeeId);
    const restoredProfile = snapshot.profileData || snapshot.profile_data;

    propagationResults = await Promise.all(
      connectedModels.map((model) => propagateToModel(model, restoredProfile))
    );
  }

  // Step 8: Determine overall status
  let status: 'success' | 'partial' | 'failed';
  if (overwriteFailed) {
    status = 'failed';
  } else if (propagationResults.length === 0) {
    // No connected models — restore itself succeeded
    status = 'success';
  } else {
    const successCount = propagationResults.filter((r) => r.status === 'success').length;
    const failedCount = propagationResults.filter((r) => r.status === 'failed').length;

    if (failedCount === 0) {
      status = 'success';
    } else if (successCount === 0) {
      status = 'failed';
    } else {
      status = 'partial';
    }
  }

  // Step 9: Write restore_log
  const logEntry = await writeRestoreLog({
    adminId,
    employeeId,
    snapshotId,
    preRestoreVersionId,
    propagationResults,
    status,
    errorMessage: overwriteError,
  });

  // Step 10: Write audit_log
  try {
    await db('audit_log').insert({
      actor_id: adminId,
      target_user_id: employeeId,
      action: 'context_restore',
      metadata: JSON.stringify({
        snapshotId,
        preRestoreVersionId,
        status,
        restoreLogId: logEntry.id,
        propagationResults,
        ...(overwriteError ? { error: overwriteError } : {}),
      }),
    });
  } catch (auditErr: any) {
    // Audit log failure should not block the restore result
    console.error('Failed to write audit_log for restore:', auditErr?.message);
  }

  // Step 11: Return result
  return {
    restoreLogId: logEntry.id,
    employeeId,
    snapshotId,
    preRestoreVersionId,
    propagationResults,
    status,
    restoredAt: logEntry.createdAt,
  };
}

/**
 * Validates a restore request without writing anything.
 * Fetches snapshot, verifies ownership, counts connected models.
 * Returns DryRunResult with valid=true or validation errors.
 */
export async function dryRunRestore(
  employeeId: string,
  snapshotId: string
): Promise<DryRunResult> {
  const validationErrors: string[] = [];
  let snapshotCreatedAt = '';
  let activeProfileUpdatedAt = '';
  let connectedModelCount = 0;

  // Attempt to fetch snapshot
  let snapshot: any = null;
  try {
    snapshot = await getSnapshot(snapshotId);
    if (!snapshot) {
      validationErrors.push(`Snapshot not found: ${snapshotId}`);
    }
  } catch (err: any) {
    validationErrors.push(`Failed to fetch snapshot: ${err?.message || 'unknown error'}`);
  }

  if (snapshot) {
    snapshotCreatedAt = snapshot.createdAt || snapshot.created_at || '';

    // Check ownership
    const snapshotUserId = snapshot.userId || snapshot.user_id;
    if (snapshotUserId !== employeeId) {
      validationErrors.push('Snapshot does not belong to the specified employee');
    }

    // Validate snapshot profile data exists
    const profileData = snapshot.profileData || snapshot.profile_data;
    if (!profileData) {
      validationErrors.push('Snapshot has no profile data');
    }
  }

  // Fetch active profile
  try {
    const activeProfile = await getActiveProfile(employeeId);
    if (!activeProfile) {
      validationErrors.push(`No active profile found for employee: ${employeeId}`);
    } else {
      activeProfileUpdatedAt = (activeProfile as any).updatedAt || (activeProfile as any).updated_at || '';
    }
  } catch (err: any) {
    validationErrors.push(`Failed to fetch active profile: ${err?.message || 'unknown error'}`);
  }

  // Count connected models
  try {
    const models = await getActiveConnectedModels(employeeId);
    connectedModelCount = models.length;
  } catch (err: any) {
    validationErrors.push(`Failed to fetch connected models: ${err?.message || 'unknown error'}`);
  }

  return {
    employeeId,
    snapshotId,
    snapshotCreatedAt,
    activeProfileUpdatedAt,
    connectedModelCount,
    valid: validationErrors.length === 0,
    validationErrors,
  };
}

/**
 * Inserts a row into restore_log. Returns the inserted RestoreLogEntry.
 */
export async function writeRestoreLog(
  entry: Omit<RestoreLogEntry, 'id' | 'createdAt'>
): Promise<RestoreLogEntry> {
  const rows = await db('restore_log')
    .insert({
      admin_id: entry.adminId,
      employee_id: entry.employeeId,
      snapshot_id: entry.snapshotId,
      pre_restore_version_id: entry.preRestoreVersionId || null,
      propagation_results: JSON.stringify(entry.propagationResults),
      status: entry.status,
      error_message: entry.errorMessage || null,
    })
    .returning('*');

  const row = rows[0];
  return {
    id: row.id,
    adminId: row.admin_id,
    employeeId: row.employee_id,
    snapshotId: row.snapshot_id,
    preRestoreVersionId: row.pre_restore_version_id,
    propagationResults: typeof row.propagation_results === 'string'
      ? JSON.parse(row.propagation_results)
      : row.propagation_results,
    status: row.status,
    errorMessage: row.error_message || undefined,
    createdAt: row.created_at instanceof Date
      ? row.created_at.toISOString()
      : String(row.created_at),
  };
}

/**
 * Fetches paginated restore log entries for an employee.
 * page is 1-indexed; pageSize defaults to 20.
 */
export async function getRestoreLogs(
  employeeId: string,
  page: number = 1,
  pageSize: number = 20
): Promise<{ entries: RestoreLogEntry[]; total: number }> {
  const safePage = Math.max(1, page);
  const safePageSize = Math.max(1, pageSize);
  const offset = (safePage - 1) * safePageSize;

  const [countResult, rows] = await Promise.all([
    db('restore_log').where({ employee_id: employeeId }).count('id as count').first(),
    db('restore_log')
      .where({ employee_id: employeeId })
      .orderBy('created_at', 'desc')
      .limit(safePageSize)
      .offset(offset)
      .select('*'),
  ]);

  const total = parseInt(String((countResult as any)?.count ?? '0'), 10);

  const entries: RestoreLogEntry[] = rows.map((row: any) => ({
    id: row.id,
    adminId: row.admin_id,
    employeeId: row.employee_id,
    snapshotId: row.snapshot_id,
    preRestoreVersionId: row.pre_restore_version_id,
    propagationResults: typeof row.propagation_results === 'string'
      ? JSON.parse(row.propagation_results)
      : row.propagation_results,
    status: row.status,
    errorMessage: row.error_message || undefined,
    createdAt: row.created_at instanceof Date
      ? row.created_at.toISOString()
      : String(row.created_at),
  }));

  return { entries, total };
}