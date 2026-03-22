import { Request, Response, NextFunction } from 'express';
import { fetchProfileById, fetchProfileVersion } from '../services/profileFetcher';
import { diffProfiles } from '../services/diffService';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUUID(value: string): boolean {
  return UUID_REGEX.test(value);
}

function parseOptionalVersion(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    return NaN;
  }
  return parsed;
}

/**
 * GET /api/migrations/diff
 * Controller for migration diff endpoint.
 */
export async function getMigrationDiff(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const {
      sourceProfileId,
      targetProfileId,
      sourceVersion: sourceVersionRaw,
      targetVersion: targetVersionRaw,
    } = req.query as Record<string, string | undefined>;

    // Validate required params
    if (!sourceProfileId || !targetProfileId) {
      res.status(400).json({ error: 'sourceProfileId and targetProfileId are required' });
      return;
    }

    // Validate UUID format
    if (!isValidUUID(sourceProfileId)) {
      res.status(400).json({ error: 'sourceProfileId must be a valid UUID' });
      return;
    }

    if (!isValidUUID(targetProfileId)) {
      res.status(400).json({ error: 'targetProfileId must be a valid UUID' });
      return;
    }

    // Validate they are different
    if (sourceProfileId === targetProfileId) {
      res.status(400).json({ error: 'sourceProfileId and targetProfileId must be different' });
      return;
    }

    // Parse optional version params
    const sourceVersionParsed = parseOptionalVersion(sourceVersionRaw);
    const targetVersionParsed = parseOptionalVersion(targetVersionRaw);

    if (sourceVersionRaw !== undefined && sourceVersionRaw !== '' && Number.isNaN(sourceVersionParsed)) {
      res.status(400).json({ error: 'sourceVersion must be a positive integer' });
      return;
    }

    if (targetVersionRaw !== undefined && targetVersionRaw !== '' && Number.isNaN(targetVersionParsed)) {
      res.status(400).json({ error: 'targetVersion must be a positive integer' });
      return;
    }

    // Fetch source profile
    let sourceProfile: { id: string; data: Record<string, unknown>; version: number };
    try {
      if (sourceVersionParsed !== undefined) {
        sourceProfile = await fetchProfileVersion(sourceProfileId, sourceVersionParsed);
      } else {
        sourceProfile = await fetchProfileById(sourceProfileId);
      }
    } catch (err: unknown) {
      if (isNotFoundError(err)) {
        res.status(404).json({ error: 'Profile not found', profileId: sourceProfileId });
        return;
      }
      throw err;
    }

    // Fetch target profile
    let targetProfile: { id: string; data: Record<string, unknown>; version: number };
    try {
      if (targetVersionParsed !== undefined) {
        targetProfile = await fetchProfileVersion(targetProfileId, targetVersionParsed);
      } else {
        targetProfile = await fetchProfileById(targetProfileId);
      }
    } catch (err: unknown) {
      if (isNotFoundError(err)) {
        res.status(404).json({ error: 'Profile not found', profileId: targetProfileId });
        return;
      }
      throw err;
    }

    // Authorization: check both profiles belong to the requesting user
    const userId = (req as Request & { user?: { id: string } }).user?.id;

    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const sourceOwned = await isProfileOwnedByUser(sourceProfileId, userId);
    if (!sourceOwned) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const targetOwned = await isProfileOwnedByUser(targetProfileId, userId);
    if (!targetOwned) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    // Compute diff
    const profileDiff = diffProfiles({
      sourceProfileId: sourceProfile.id,
      sourceVersion: sourceProfile.version,
      sourceData: sourceProfile.data,
      targetProfileId: targetProfile.id,
      targetVersion: targetProfile.version,
      targetData: targetProfile.data,
    });

    res.status(200).json(profileDiff);
  } catch (err: unknown) {
    next(err);
  }
}

/**
 * Checks whether a given error is a "not found" style error,
 * which is thrown by fetchProfileById / fetchProfileVersion when the record doesn't exist.
 */
function isNotFoundError(err: unknown): boolean {
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    if (
      msg.includes('not found') ||
      msg.includes('no rows') ||
      msg.includes('does not exist')
    ) {
      return true;
    }
    // Support statusCode / status property convention
    const errWithStatus = err as Error & { statusCode?: number; status?: number };
    if (errWithStatus.statusCode === 404 || errWithStatus.status === 404) {
      return true;
    }
  }
  return false;
}

/**
 * Checks whether a profile belongs to a given user by querying the database.
 * Imported lazily to avoid circular dependencies and allow easy mocking in tests.
 */
async function isProfileOwnedByUser(profileId: string, userId: string): Promise<boolean> {
  // Dynamic import to avoid circular dependency issues at module load time
  // and to gracefully degrade if the db module path differs across environments.
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { db } = require('../db') as { db: { query: (sql: string, params: unknown[]) => Promise<{ rows: unknown[] }> } };
    const result = await db.query(
      'SELECT id FROM lmef_profiles WHERE id = $1 AND user_id = $2 LIMIT 1',
      [profileId, userId]
    );
    return result.rows.length > 0;
  } catch {
    // If db is not available (e.g., test environment without mock), deny access
    return false;
  }
}