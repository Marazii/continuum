import { v4 as uuidv4 } from 'uuid';
import { db } from '@continuum/db';
import { AppError } from '@continuum/shared/src/errors';
import { assertValidLmefProfile } from '../validators/profileValidator';
import { encryptSensitiveFields, decryptSensitiveFields } from './encryptionService';
import {
  CreateProfileBody,
  UpdateProfileBody,
  ProfileResponse,
  VersionListResponse,
  LmefProfileRow,
  ProfileVersionRow,
  EncryptedLmefPayload,
} from '../types/profile';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function toProfileResponse(
  row: LmefProfileRow,
  currentVersion: number
): ProfileResponse {
  const decrypted = decryptSensitiveFields(row.profile_data);
  return {
    id: row.id,
    user_id: row.user_id,
    profile_data: decrypted,
    created_at: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    updated_at: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
    current_version: currentVersion,
  };
}

async function fetchProfileRow(
  profileId: string,
  requestingUserId: string,
  trx?: ReturnType<typeof db.transaction> extends Promise<infer T> ? T : never
): Promise<LmefProfileRow> {
  const query = trx
    ? trx<LmefProfileRow>('lmef_profiles')
    : db<LmefProfileRow>('lmef_profiles');

  const row = await query
    .where({ id: profileId, is_deleted: false })
    .first();

  if (!row) {
    throw new AppError('Profile not found', 404);
  }

  if (row.user_id !== requestingUserId) {
    throw new AppError('Forbidden', 403);
  }

  return row;
}

async function getMaxVersion(
  profileId: string,
  trx?: Parameters<typeof db.transaction>[0] extends (trx: infer T) => unknown ? T : never
): Promise<number> {
  const queryBuilder = trx
    ? (trx as unknown as typeof db)('profile_versions')
    : db('profile_versions');

  const result = await queryBuilder
    .where({ profile_id: profileId })
    .max('version_number as max_version')
    .first();

  const maxVersion = result?.max_version;
  return maxVersion !== null && maxVersion !== undefined ? Number(maxVersion) : 0;
}

// ---------------------------------------------------------------------------
// createProfile
// ---------------------------------------------------------------------------

export async function createProfile(
  userId: string,
  body: CreateProfileBody
): Promise<ProfileResponse> {
  assertValidLmefProfile(body.profile_data);

  const encrypted: EncryptedLmefPayload = encryptSensitiveFields(body.profile_data);

  const profileId = uuidv4();
  const versionId = uuidv4();
  const now = new Date();

  let createdRow: LmefProfileRow | undefined;

  await db.transaction(async (trx) => {
    const inserted = await trx<LmefProfileRow>('lmef_profiles')
      .insert({
        id: profileId,
        user_id: userId,
        profile_data: JSON.stringify(encrypted),
        is_deleted: false,
        created_at: now,
        updated_at: now,
      })
      .returning('*');

    createdRow = inserted[0];

    await trx<ProfileVersionRow>('profile_versions').insert({
      id: versionId,
      profile_id: profileId,
      version_number: 1,
      profile_data: JSON.stringify(encrypted),
      created_by: userId,
      created_at: now,
      change_summary: body.change_summary ?? null,
    });
  });

  if (!createdRow) {
    throw new AppError('Failed to create profile', 500);
  }

  // Normalise profile_data from JSONB (may come back as object or string)
  const profileData: EncryptedLmefPayload =
    typeof createdRow.profile_data === 'string'
      ? JSON.parse(createdRow.profile_data)
      : createdRow.profile_data;

  return toProfileResponse({ ...createdRow, profile_data: profileData }, 1);
}

// ---------------------------------------------------------------------------
// getProfile
// ---------------------------------------------------------------------------

export async function getProfile(
  profileId: string,
  requestingUserId: string
): Promise<ProfileResponse> {
  const row = await fetchProfileRow(profileId, requestingUserId);

  const maxVersion = await getMaxVersion(profileId);

  const profileData: EncryptedLmefPayload =
    typeof row.profile_data === 'string'
      ? JSON.parse(row.profile_data as unknown as string)
      : row.profile_data;

  return toProfileResponse({ ...row, profile_data: profileData }, maxVersion);
}

// ---------------------------------------------------------------------------
// updateProfile
// ---------------------------------------------------------------------------

export async function updateProfile(
  profileId: string,
  requestingUserId: string,
  body: UpdateProfileBody
): Promise<ProfileResponse> {
  // Ownership check outside transaction (read-only, acceptable)
  await fetchProfileRow(profileId, requestingUserId);

  assertValidLmefProfile(body.profile_data);

  const encrypted: EncryptedLmefPayload = encryptSensitiveFields(body.profile_data);
  const now = new Date();

  let nextVersion = 1;
  let updatedRow: LmefProfileRow | undefined;

  await db.transaction(async (trx) => {
    // Re-fetch inside transaction for consistent read
    const existingRows = await trx<LmefProfileRow>('lmef_profiles')
      .where({ id: profileId, is_deleted: false })
      .forUpdate()
      .select('*');

    if (!existingRows || existingRows.length === 0) {
      throw new AppError('Profile not found', 404);
    }

    const existing = existingRows[0];
    if (existing.user_id !== requestingUserId) {
      throw new AppError('Forbidden', 403);
    }

    // Get max version inside transaction
    const versionResult = await trx('profile_versions')
      .where({ profile_id: profileId })
      .max('version_number as max_version')
      .first();

    const currentMax =
      versionResult?.max_version !== null && versionResult?.max_version !== undefined
        ? Number(versionResult.max_version)
        : 0;

    nextVersion = currentMax + 1;

    const updated = await trx<LmefProfileRow>('lmef_profiles')
      .where({ id: profileId })
      .update({
        profile_data: JSON.stringify(encrypted),
        updated_at: now,
      })
      .returning('*');

    updatedRow = updated[0];

    await trx<ProfileVersionRow>('profile_versions').insert({
      id: uuidv4(),
      profile_id: profileId,
      version_number: nextVersion,
      profile_data: JSON.stringify(encrypted),
      created_by: requestingUserId,
      created_at: now,
      change_summary: body.change_summary ?? null,
    });
  });

  if (!updatedRow) {
    throw new AppError('Failed to update profile', 500);
  }

  const profileData: EncryptedLmefPayload =
    typeof updatedRow.profile_data === 'string'
      ? JSON.parse(updatedRow.profile_data as unknown as string)
      : updatedRow.profile_data;

  return toProfileResponse({ ...updatedRow, profile_data: profileData }, nextVersion);
}

// ---------------------------------------------------------------------------
// deleteProfile
// ---------------------------------------------------------------------------

export async function deleteProfile(
  profileId: string,
  requestingUserId: string
): Promise<void> {
  // Ownership check
  await fetchProfileRow(profileId, requestingUserId);

  const now = new Date();

  const affectedRows = await db<LmefProfileRow>('lmef_profiles')
    .where({ id: profileId, is_deleted: false })
    .update({
      is_deleted: true,
      updated_at: now,
    });

  if (affectedRows === 0) {
    throw new AppError('Profile not found', 404);
  }
}

// ---------------------------------------------------------------------------
// getProfileVersions
// ---------------------------------------------------------------------------

export async function getProfileVersions(
  profileId: string,
  requestingUserId: string
): Promise<VersionListResponse> {
  // Ownership check — also validates profile exists and is not deleted
  await fetchProfileRow(profileId, requestingUserId);

  const versionRows = await db<ProfileVersionRow>('profile_versions')
    .where({ profile_id: profileId })
    .select('version_number', 'created_by', 'created_at', 'change_summary')
    .orderBy('version_number', 'asc');

  return {
    profile_id: profileId,
    versions: versionRows.map((v) => ({
      version_number: v.version_number,
      created_by: v.created_by,
      created_at:
        v.created_at instanceof Date
          ? v.created_at.toISOString()
          : String(v.created_at),
      change_summary: v.change_summary ?? null,
    })),
  };
}