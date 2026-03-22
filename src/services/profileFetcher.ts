import { Pool } from 'pg';

// We import the db client — adjust the path if the project uses a different export
import pool from '../db';

interface ProfileRow {
  id: string;
  data: Record<string, unknown>;
  version: number;
}

/**
 * A lightweight 404-style error that carries an HTTP status code.
 */
export class NotFoundError extends Error {
  public readonly statusCode = 404;
  public readonly profileId: string;

  constructor(profileId: string) {
    super(`Profile not found: ${profileId}`);
    this.name = 'NotFoundError';
    this.profileId = profileId;
  }
}

/**
 * Decrypts / deserialises profile data coming from the database.
 *
 * The existing LMEF CRUD service is assumed to store JSON in a `data` column
 * (or equivalent serialised form).  If the project has a dedicated decrypt
 * helper, swap this function body for an import + call to that helper.
 *
 * For now we handle two common storage patterns:
 *   1. `data` column is already a parsed JS object (pg's jsonb auto-parse).
 *   2. `data` column is a JSON string that must be parsed manually.
 */
function deserialiseProfileData(raw: unknown): Record<string, unknown> {
  if (raw === null || raw === undefined) {
    return {};
  }
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // fall through to empty object
    }
  }
  return {};
}

/**
 * Fetches the latest version of an LMEF profile by profile ID from the
 * `lmef_profiles` table.  Falls back to the highest version in
 * `profile_versions` if the main table does not carry a `version` column.
 *
 * Throws a {@link NotFoundError} if the profile does not exist.
 */
export async function fetchProfileById(profileId: string): Promise<ProfileRow> {
  // Try the primary lmef_profiles table first.
  // Adjust column names to match the actual schema if they differ.
  const profileResult = await pool.query<{
    id: string;
    data: unknown;
    version: number | null;
    profile_data: unknown;
  }>(
    `SELECT
       id,
       COALESCE(data, profile_data)            AS data,
       COALESCE(version, current_version, 1)   AS version
     FROM lmef_profiles
     WHERE id = $1
     LIMIT 1`,
    [profileId]
  );

  if (profileResult.rows.length > 0) {
    const row = profileResult.rows[0];
    return {
      id: row.id,
      data: deserialiseProfileData(row.data),
      version: Number(row.version ?? 1),
    };
  }

  // Profile not found — check profile_versions for any row belonging to this id.
  const versionFallback = await pool.query<{
    profile_id: string;
    data: unknown;
    version: number;
  }>(
    `SELECT profile_id AS id, data, version
     FROM profile_versions
     WHERE profile_id = $1
     ORDER BY version DESC
     LIMIT 1`,
    [profileId]
  );

  if (versionFallback.rows.length > 0) {
    const row = versionFallback.rows[0];
    return {
      id: profileId,
      data: deserialiseProfileData(row.data),
      version: Number(row.version),
    };
  }

  throw new NotFoundError(profileId);
}

/**
 * Fetches a specific version of an LMEF profile from the `profile_versions`
 * table.
 *
 * Throws a {@link NotFoundError} if the profile / version combination does
 * not exist.
 */
export async function fetchProfileVersion(
  profileId: string,
  version: number
): Promise<ProfileRow> {
  // First look in profile_versions (canonical versioned store).
  const versionResult = await pool.query<{
    profile_id: string;
    data: unknown;
    version: number;
  }>(
    `SELECT profile_id AS id, data, version
     FROM profile_versions
     WHERE profile_id = $1
       AND version     = $2
     LIMIT 1`,
    [profileId, version]
  );

  if (versionResult.rows.length > 0) {
    const row = versionResult.rows[0];
    return {
      id: profileId,
      data: deserialiseProfileData(row.data),
      version: Number(row.version),
    };
  }

  // Fall back: if the requested version matches the current version stored in
  // lmef_profiles itself, return that row.
  const currentResult = await pool.query<{
    id: string;
    data: unknown;
    version: number | null;
    profile_data: unknown;
  }>(
    `SELECT
       id,
       COALESCE(data, profile_data)            AS data,
       COALESCE(version, current_version, 1)   AS version
     FROM lmef_profiles
     WHERE id = $1
     LIMIT 1`,
    [profileId]
  );

  if (currentResult.rows.length > 0) {
    const row = currentResult.rows[0];
    const currentVersion = Number(row.version ?? 1);
    if (currentVersion === version) {
      return {
        id: row.id,
        data: deserialiseProfileData(row.data),
        version: currentVersion,
      };
    }
  }

  throw new NotFoundError(profileId);
}