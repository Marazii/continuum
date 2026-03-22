import { v4 as uuidv4 } from 'uuid';
import { getProfile, updateProfile, versionProfile } from '../api/profiles';
import { propagateToAllModels } from './propagationService';
import { db } from '../lib/db';
import {
  EditOperation,
  UserEditLogEntry,
  MutationResult,
  PropagationResult,
} from '../types/contextEdit';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface LMEFProfile {
  schema_version: string;
  factual_profile: Record<string, unknown>;
  reasoning_style: Record<string, unknown>;
  communication_profile: Record<string, unknown>;
  knowledge_graph: Record<string, unknown>;
  emotional_fingerprint: Record<string, unknown>;
  privacy: {
    user_edits_log: UserEditLogEntry[];
    sensitivity_flags: unknown[];
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface MutateElementParams {
  userId: string;
  elementId: string;
  operation: EditOperation;
  newValue?: unknown;
}

export interface ResolvedElementPath {
  dimension: string;
  key: string;
  pathSegments: string[];
  exists: boolean;
}

// ---------------------------------------------------------------------------
// Public: resolveElementPath
// ---------------------------------------------------------------------------

/**
 * Parses a dot-separated elementId such as "factual_profile.location.city".
 * The first segment is the LMEF dimension; the remainder form the nested key path.
 * Returns `exists: false` when the path does not resolve to a defined value.
 */
export function resolveElementPath(
  profile: LMEFProfile,
  elementId: string,
): ResolvedElementPath {
  const segments = elementId.split('.');

  if (segments.length < 2) {
    return {
      dimension: segments[0] ?? '',
      key: '',
      pathSegments: [],
      exists: false,
    };
  }

  const dimension = segments[0];
  const pathSegments = segments.slice(1);
  const key = pathSegments[pathSegments.length - 1];

  const dimensionObj = profile[dimension];

  if (dimensionObj === undefined || dimensionObj === null || typeof dimensionObj !== 'object') {
    return { dimension, key, pathSegments, exists: false };
  }

  const value = getNestedValue(
    dimensionObj as Record<string, unknown>,
    pathSegments,
  );

  return {
    dimension,
    key,
    pathSegments,
    exists: value !== undefined,
  };
}

// ---------------------------------------------------------------------------
// Public: mutateElement
// ---------------------------------------------------------------------------

export async function mutateElement(params: MutateElementParams): Promise<MutationResult> {
  const { userId, elementId, operation, newValue } = params;

  // 1. Load current LMEF profile
  const profile = (await getProfile(userId)) as LMEFProfile;

  if (!profile) {
    throw Object.assign(new Error('Profile not found'), { code: 'NOT_FOUND', statusCode: 404 });
  }

  // 2. Resolve element path
  const resolved = resolveElementPath(profile, elementId);

  if (!resolved.exists) {
    throw Object.assign(
      new Error(`Context element "${elementId}" not found in profile`),
      { code: 'NOT_FOUND', statusCode: 404 },
    );
  }

  const { dimension, key, pathSegments } = resolved;

  // Ensure dimension object exists and is a plain object
  if (
    typeof profile[dimension] !== 'object' ||
    profile[dimension] === null ||
    Array.isArray(profile[dimension])
  ) {
    throw Object.assign(
      new Error(`Dimension "${dimension}" is not a mutable object`),
      { code: 'BAD_REQUEST', statusCode: 400 },
    );
  }

  const dimensionObj = profile[dimension] as Record<string, unknown>;

  // 3. Capture previous value
  const previousValue = getNestedValue(dimensionObj, pathSegments);

  // 4. Apply mutation
  let loggedNewValue: unknown;

  switch (operation) {
    case 'edit': {
      setNestedValue(dimensionObj, pathSegments, newValue);
      loggedNewValue = newValue;
      break;
    }
    case 'delete': {
      deleteNestedKey(dimensionObj, pathSegments);
      loggedNewValue = null;
      break;
    }
    case 'redact': {
      setNestedValue(dimensionObj, pathSegments, null);
      loggedNewValue = null;
      break;
    }
    default: {
      throw Object.assign(
        new Error(`Unknown operation: ${operation}`),
        { code: 'BAD_REQUEST', statusCode: 400 },
      );
    }
  }

  // 5. Build UserEditLogEntry
  const logId = uuidv4();
  const logEntry: UserEditLogEntry = {
    logId,
    timestamp: new Date().toISOString(),
    operation,
    elementId,
    dimension,
    key,
    previousValue,
    newValue: loggedNewValue,
    userId,
  };

  // 6. Append to privacy.user_edits_log
  if (!profile.privacy) {
    (profile as Record<string, unknown>).privacy = {
      user_edits_log: [],
      sensitivity_flags: [],
    };
  }

  if (!Array.isArray(profile.privacy.user_edits_log)) {
    profile.privacy.user_edits_log = [];
  }

  profile.privacy.user_edits_log.push(logEntry);

  // 7. Persist updated profile (updateProfile internally calls versionProfile)
  await updateProfile(userId, profile);

  // Also explicitly version the snapshot for auditability
  try {
    await versionProfile(userId, profile);
  } catch (versionErr) {
    // Non-fatal: versioning failure should not block the mutation
    console.warn('[contextMutationService] versionProfile failed:', versionErr);
  }

  // 8. Propagate to all connected models
  let propagationResults: PropagationResult[];
  try {
    propagationResults = await propagateToAllModels(userId, profile);
  } catch (propErr) {
    // propagateToAllModels should never throw, but guard defensively
    console.error('[contextMutationService] propagateToAllModels threw unexpectedly:', propErr);
    propagationResults = [];
  }

  // 9. Log to audit_log
  try {
    await db.query(
      `INSERT INTO audit_log (user_id, action, metadata, created_at)
       VALUES ($1, $2, $3, NOW())`,
      [
        userId,
        `context_${operation}`,
        JSON.stringify({ elementId, logId }),
      ],
    );
  } catch (auditErr) {
    // Non-fatal: audit logging failure should not block the response
    console.error('[contextMutationService] audit_log insert failed:', auditErr);
  }

  // 10. Return MutationResult
  return {
    elementId,
    operation,
    logEntry,
    propagationResults,
  };
}

// ---------------------------------------------------------------------------
// Private deep-path helpers
// ---------------------------------------------------------------------------

function getNestedValue(
  obj: Record<string, unknown>,
  pathSegments: string[],
): unknown {
  if (pathSegments.length === 0) return undefined;

  let current: unknown = obj;

  for (const segment of pathSegments) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }

  return current;
}

function setNestedValue(
  obj: Record<string, unknown>,
  pathSegments: string[],
  value: unknown,
): void {
  if (pathSegments.length === 0) return;

  let current: Record<string, unknown> = obj;

  for (let i = 0; i < pathSegments.length - 1; i++) {
    const segment = pathSegments[i];
    const next = current[segment];

    if (next === null || next === undefined || typeof next !== 'object') {
      // Create intermediate object if missing
      current[segment] = {};
    }

    current = current[segment] as Record<string, unknown>;
  }

  const lastSegment = pathSegments[pathSegments.length - 1];
  current[lastSegment] = value;
}

function deleteNestedKey(
  obj: Record<string, unknown>,
  pathSegments: string[],
): void {
  if (pathSegments.length === 0) return;

  let current: Record<string, unknown> = obj;

  for (let i = 0; i < pathSegments.length - 1; i++) {
    const segment = pathSegments[i];
    const next = current[segment];

    if (next === null || next === undefined || typeof next !== 'object') {
      // Path doesn't exist — nothing to delete
      return;
    }

    current = next as Record<string, unknown>;
  }

  const lastSegment = pathSegments[pathSegments.length - 1];
  delete current[lastSegment];
}