import { db } from '../../db';
import { LmefProfile, ProfileVersion } from './types';

export async function findProfileById(id: string): Promise<LmefProfile | null> {
  const result = await db.raw(
    `SELECT * FROM lmef_profiles WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
    [id]
  );
  const rows = result.rows ?? result;
  if (!rows || rows.length === 0) {
    return null;
  }
  return rows[0] as LmefProfile;
}

export async function findProfilesByUser(userId: string): Promise<LmefProfile[]> {
  const result = await db.raw(
    `SELECT * FROM lmef_profiles WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC`,
    [userId]
  );
  const rows = result.rows ?? result;
  return (rows ?? []) as LmefProfile[];
}

export async function insertProfile(
  userId: string,
  profileData: object,
  encryptedFields: string[]
): Promise<LmefProfile> {
  const result = await db.raw(
    `INSERT INTO lmef_profiles (id, user_id, profile_data, encrypted_fields, created_at, updated_at)
     VALUES (uuid_generate_v4(), ?, ?::jsonb, ?, NOW(), NOW())
     RETURNING *`,
    [userId, JSON.stringify(profileData), JSON.stringify(encryptedFields)]
  );
  const rows = result.rows ?? result;
  if (!rows || rows.length === 0) {
    throw new Error('Failed to insert profile: no rows returned');
  }
  return rows[0] as LmefProfile;
}

export async function updateProfileById(
  id: string,
  profileData: object,
  encryptedFields: string[]
): Promise<LmefProfile> {
  const result = await db.raw(
    `UPDATE lmef_profiles
     SET profile_data = ?::jsonb, encrypted_fields = ?, updated_at = NOW()
     WHERE id = ? AND deleted_at IS NULL
     RETURNING *`,
    [JSON.stringify(profileData), JSON.stringify(encryptedFields), id]
  );
  const rows = result.rows ?? result;
  if (!rows || rows.length === 0) {
    throw new Error(`Failed to update profile ${id}: not found or deleted`);
  }
  return rows[0] as LmefProfile;
}

export async function softDeleteProfile(id: string): Promise<void> {
  await db.raw(
    `UPDATE lmef_profiles SET deleted_at = NOW() WHERE id = ?`,
    [id]
  );
}

export async function getNextVersionNumber(profileId: string): Promise<number> {
  const result = await db.raw(
    `SELECT COALESCE(MAX(version_number), 0) + 1 AS next FROM profile_versions WHERE profile_id = ?`,
    [profileId]
  );
  const rows = result.rows ?? result;
  if (!rows || rows.length === 0) {
    return 1;
  }
  const next = rows[0].next;
  return typeof next === 'number' ? next : parseInt(next, 10);
}

export async function insertProfileVersion(
  profileId: string,
  versionNumber: number,
  profileData: object,
  encryptedFields: string[],
  createdBy: string,
  changeSummary: string | null
): Promise<ProfileVersion> {
  const result = await db.raw(
    `INSERT INTO profile_versions
       (id, profile_id, version_number, profile_data, encrypted_fields, created_by, created_at, change_summary)
     VALUES (uuid_generate_v4(), ?, ?, ?::jsonb, ?, ?, NOW(), ?)
     RETURNING *`,
    [
      profileId,
      versionNumber,
      JSON.stringify(profileData),
      JSON.stringify(encryptedFields),
      createdBy,
      changeSummary ?? null,
    ]
  );
  const rows = result.rows ?? result;
  if (!rows || rows.length === 0) {
    throw new Error('Failed to insert profile version: no rows returned');
  }
  return rows[0] as ProfileVersion;
}

export async function findVersionsByProfileId(profileId: string): Promise<ProfileVersion[]> {
  const result = await db.raw(
    `SELECT * FROM profile_versions WHERE profile_id = ? ORDER BY version_number ASC`,
    [profileId]
  );
  const rows = result.rows ?? result;
  return (rows ?? []) as ProfileVersion[];
}

export async function insertAuditLog(
  userId: string,
  action: string,
  resourceId: string,
  metadata: object
): Promise<void> {
  await db.raw(
    `INSERT INTO audit_log (id, user_id, action, resource_type, resource_id, metadata, created_at)
     VALUES (uuid_generate_v4(), ?, ?, 'lmef_profile', ?, ?::jsonb, NOW())`,
    [userId, action, resourceId, JSON.stringify(metadata)]
  );
}