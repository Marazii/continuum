import crypto from 'crypto';
import { db } from '../db/client';
import type { ApiKey, ApiKeyCreateInput, ApiKeyCreatedResponse, ApiKeyPublicView } from './types';

/**
 * Generates a secure random API key.
 * Format: "lmef_" + 40 hex chars (20 random bytes)
 * Returns the raw key, its SHA-256 hash, and the first 8 chars as a display prefix.
 */
export function generateApiKey(): { rawKey: string; keyHash: string; keyPrefix: string } {
  const rawKey = 'lmef_' + crypto.randomBytes(20).toString('hex');
  const keyHash = hashApiKey(rawKey);
  const keyPrefix = rawKey.substring(0, 8);
  return { rawKey, keyHash, keyPrefix };
}

/**
 * Hash a raw API key using SHA-256.
 * Returns the hex digest string (64 chars).
 */
export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

/**
 * Create a new API key record in the database for the given userId.
 * Returns the public view of the key plus the raw key (shown once only).
 */
export async function createApiKey(
  userId: string,
  input: ApiKeyCreateInput
): Promise<ApiKeyCreatedResponse> {
  const { rawKey, keyHash, keyPrefix } = generateApiKey();

  const defaultScopes = ['profiles:read', 'profiles:write'];
  const tier = input.tier ?? 'free';
  const scopes = input.scopes ?? defaultScopes;
  const expiresAt = input.expires_at ? new Date(input.expires_at) : null;

  const [record] = await db<ApiKey>('api_keys')
    .insert({
      user_id: userId,
      key_hash: keyHash,
      key_prefix: keyPrefix,
      name: input.name,
      tier,
      scopes,
      is_active: true,
      last_used_at: null,
      expires_at: expiresAt,
    })
    .returning('*');

  const publicView: ApiKeyPublicView = {
    id: record.id,
    key_prefix: record.key_prefix,
    name: record.name,
    tier: record.tier,
    scopes: record.scopes,
    is_active: record.is_active,
    last_used_at: record.last_used_at,
    expires_at: record.expires_at,
    created_at: record.created_at,
  };

  return {
    ...publicView,
    raw_key: rawKey,
  };
}

/**
 * List all active API keys for a user.
 * Does not expose raw keys or key hashes.
 */
export async function listApiKeys(userId: string): Promise<ApiKeyPublicView[]> {
  const records = await db<ApiKey>('api_keys')
    .where({ user_id: userId, is_active: true })
    .orderBy('created_at', 'desc')
    .select(
      'id',
      'key_prefix',
      'name',
      'tier',
      'scopes',
      'is_active',
      'last_used_at',
      'expires_at',
      'created_at'
    );

  return records.map((record) => ({
    id: record.id,
    key_prefix: record.key_prefix,
    name: record.name,
    tier: record.tier,
    scopes: record.scopes,
    is_active: record.is_active,
    last_used_at: record.last_used_at,
    expires_at: record.expires_at,
    created_at: record.created_at,
  }));
}

/**
 * Revoke (soft-delete) an API key by setting is_active = false.
 * Verifies that the key belongs to the given userId before revoking.
 * Throws an error if the key is not found or not owned by the user.
 */
export async function revokeApiKey(userId: string, keyId: string): Promise<void> {
  const record = await db<ApiKey>('api_keys')
    .where({ id: keyId, user_id: userId })
    .first();

  if (!record) {
    const err = new Error('API key not found or not owned by user');
    (err as NodeJS.ErrnoException).code = 'NOT_FOUND';
    throw err;
  }

  await db<ApiKey>('api_keys')
    .where({ id: keyId, user_id: userId })
    .update({
      is_active: false,
      updated_at: new Date(),
    });
}

/**
 * Validate a raw API key submitted in a request.
 * - Hashes the raw key and looks it up in the database.
 * - Checks that the key is active.
 * - Checks that the key has not expired.
 * - Updates last_used_at on successful validation.
 * Returns the full ApiKey record on success, or null if invalid.
 */
export async function validateApiKey(rawKey: string): Promise<ApiKey | null> {
  if (!rawKey || typeof rawKey !== 'string') {
    return null;
  }

  const keyHash = hashApiKey(rawKey);

  const record = await db<ApiKey>('api_keys')
    .where({ key_hash: keyHash })
    .first();

  if (!record) {
    return null;
  }

  // Check that the key is active
  if (!record.is_active) {
    return null;
  }

  // Check that the key has not expired
  if (record.expires_at !== null && new Date(record.expires_at) < new Date()) {
    return null;
  }

  // Update last_used_at asynchronously (fire and forget with error swallowing
  // to avoid blocking the request on a non-critical update)
  db<ApiKey>('api_keys')
    .where({ id: record.id })
    .update({
      last_used_at: new Date(),
      updated_at: new Date(),
    })
    .catch((err: unknown) => {
      console.error('[apiKeyService] Failed to update last_used_at:', err);
    });

  return record;
}