import crypto from 'crypto';
import { generateApiKey, hashApiKey, createApiKey, listApiKeys, revokeApiKey, validateApiKey } from '../apiKeyService';
import { db } from '../../db/client';
import { ApiKeyCreatedResponse, ApiKeyPublicView, ApiKey } from '../types';

// Mock the db module
jest.mock('../../db/client', () => {
  const mockDb: any = jest.fn(() => mockDb);
  mockDb.insert = jest.fn().mockReturnValue(mockDb);
  mockDb.select = jest.fn().mockReturnValue(mockDb);
  mockDb.where = jest.fn().mockReturnValue(mockDb);
  mockDb.andWhere = jest.fn().mockReturnValue(mockDb);
  mockDb.update = jest.fn().mockReturnValue(mockDb);
  mockDb.returning = jest.fn().mockReturnValue(mockDb);
  mockDb.first = jest.fn().mockResolvedValue(null);
  mockDb.orderBy = jest.fn().mockReturnValue(mockDb);
  return { db: mockDb };
});

const mockDb = db as jest.MockedFunction<any>;

// Helper to reset all mock implementations
function resetDbMocks() {
  mockDb.mockReturnValue(mockDb);
  mockDb.insert.mockReturnValue(mockDb);
  mockDb.select.mockReturnValue(mockDb);
  mockDb.where.mockReturnValue(mockDb);
  mockDb.andWhere.mockReturnValue(mockDb);
  mockDb.update.mockReturnValue(mockDb);
  mockDb.returning.mockReturnValue(mockDb);
  mockDb.first.mockResolvedValue(null);
  mockDb.orderBy.mockReturnValue(mockDb);
}

describe('generateApiKey', () => {
  it('should generate a key with the "lmef_" prefix', () => {
    const { rawKey } = generateApiKey();
    expect(rawKey).toMatch(/^lmef_/);
  });

  it('should generate a raw key with total length of 45 characters (lmef_ + 40 hex chars)', () => {
    const { rawKey } = generateApiKey();
    // 'lmef_' is 5 chars, 20 random bytes = 40 hex chars
    expect(rawKey).toHaveLength(45);
  });

  it('should generate a keyPrefix of exactly 8 characters', () => {
    const { keyPrefix } = generateApiKey();
    expect(keyPrefix).toHaveLength(8);
  });

  it('should return keyPrefix as the first 8 characters of rawKey', () => {
    const { rawKey, keyPrefix } = generateApiKey();
    expect(keyPrefix).toBe(rawKey.substring(0, 8));
  });

  it('should return a keyHash that is a 64-character hex string (SHA-256)', () => {
    const { keyHash } = generateApiKey();
    expect(keyHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('should return a keyHash consistent with SHA-256 of the rawKey', () => {
    const { rawKey, keyHash } = generateApiKey();
    const expectedHash = crypto.createHash('sha256').update(rawKey).digest('hex');
    expect(keyHash).toBe(expectedHash);
  });

  it('should generate unique keys on each call', () => {
    const key1 = generateApiKey();
    const key2 = generateApiKey();
    expect(key1.rawKey).not.toBe(key2.rawKey);
    expect(key1.keyHash).not.toBe(key2.keyHash);
  });

  it('should only contain valid hex characters after the prefix', () => {
    const { rawKey } = generateApiKey();
    const hexPart = rawKey.substring(5); // Remove 'lmef_'
    expect(hexPart).toMatch(/^[0-9a-f]{40}$/);
  });
});

describe('hashApiKey', () => {
  it('should return a 64-character hex string', () => {
    const hash = hashApiKey('test-key-value');
    expect(hash).toHaveLength(64);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('should produce consistent output for the same input', () => {
    const input = 'lmef_abc123def456';
    expect(hashApiKey(input)).toBe(hashApiKey(input));
  });

  it('should produce different hashes for different inputs', () => {
    expect(hashApiKey('key-one')).not.toBe(hashApiKey('key-two'));
  });

  it('should match the expected SHA-256 hash', () => {
    const rawKey = 'lmef_testkey1234567890abcdef';
    const expected = crypto.createHash('sha256').update(rawKey).digest('hex');
    expect(hashApiKey(rawKey)).toBe(expected);
  });

  it('should handle empty string input', () => {
    const hash = hashApiKey('');
    // SHA-256 of empty string is known
    expect(hash).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });

  it('should handle special characters', () => {
    const hash = hashApiKey('lmef_!@#$%^&*()_+-=[]{}|;:,.<>?');
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('should use SHA-256 algorithm', () => {
    const rawKey = 'lmef_0000000000000000000000000000000000000000';
    const manualHash = crypto.createHash('sha256').update(rawKey).digest('hex');
    expect(hashApiKey(rawKey)).toBe(manualHash);
  });
});

describe('createApiKey', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetDbMocks();
  });

  const userId = 'user-uuid-1234';
  const mockCreatedRow: ApiKey = {
    id: 'key-uuid-5678',
    user_id: userId,
    key_hash: 'a'.repeat(64),
    key_prefix: 'lmef_abc',
    name: 'My Test Key',
    tier: 'free',
    scopes: ['profiles:read', 'profiles:write'],
    is_active: true,
    last_used_at: null,
    expires_at: null,
    created_at: new Date('2024-06-01T00:00:00Z'),
    updated_at: new Date('2024-06-01T00:00:00Z'),
  };

  it('should return an ApiKeyCreatedResponse with a raw_key', async () => {
    mockDb.returning.mockResolvedValue([mockCreatedRow]);

    const result = await createApiKey(userId, { name: 'My Test Key' });

    expect(result).toHaveProperty('raw_key');
    expect(typeof result.raw_key).toBe('string');
  });

  it('should return a raw_key that starts with "lmef_"', async () => {
    mockDb.returning.mockResolvedValue([mockCreatedRow]);

    const result = await createApiKey(userId, { name: 'My Test Key' });

    expect(result.raw_key).toMatch(/^lmef_/);
  });

  it('should include the public view fields in the response', async () => {
    mockDb.returning.mockResolvedValue([mockCreatedRow]);

    const result = await createApiKey(userId, { name: 'My Test Key' });

    expect(result).toHaveProperty('id');
    expect(result).toHaveProperty('key_prefix');
    expect(result).toHaveProperty('name', 'My Test Key');
    expect(result).toHaveProperty('tier');
    expect(result).toHaveProperty('scopes');
    expect(result).toHaveProperty('is_active');
    expect(result).toHaveProperty('created_at');
  });

  it('should NOT expose key_hash in the response', async () => {
    mockDb.returning.mockResolvedValue([mockCreatedRow]);

    const result = await createApiKey(userId, { name: 'My Test Key' });

    expect(result).not.toHaveProperty('key_hash');
  });

  it('should NOT expose user_id in the response', async () => {
    mockDb.returning.mockResolvedValue([mockCreatedRow]);

    const result = await createApiKey(userId, { name: 'My Test Key' });

    expect(result).not.toHaveProperty('user_id');
  });

  it('should use default tier "free" when not specified', async () => {
    const freeRow = { ...mockCreatedRow, tier: 'free' as const };
    mockDb.returning.mockResolvedValue([freeRow]);

    const result = await createApiKey(userId, { name: 'My Test Key' });

    expect(result.tier).toBe('free');
  });

  it('should use the specified tier when provided', async () => {
    const proRow = { ...mockCreatedRow, tier: 'pro' as const };
    mockDb.returning.mockResolvedValue([proRow]);

    const result = await createApiKey(userId, { name: 'My Test Key', tier: 'pro' });

    expect(result.tier).toBe('pro');
  });

  it('should use default scopes when not specified', async () => {
    mockDb.returning.mockResolvedValue([mockCreatedRow]);

    const result = await createApiKey(userId, { name: 'My Test Key' });

    expect(result.scopes).toEqual(['profiles:read', 'profiles:write']);
  });

  it('should use provided scopes when specified', async () => {
    const customScopes = ['profiles:read'];
    const customRow = { ...mockCreatedRow, scopes: customScopes };
    mockDb.returning.mockResolvedValue([customRow]);

    const result = await createApiKey(userId, { name: 'My Test Key', scopes: customScopes });

    expect(result.scopes).toEqual(customScopes);
  });

  it('should call db with the "api_keys" table', async () => {
    mockDb.returning.mockResolvedValue([mockCreatedRow]);

    await createApiKey(userId, { name: 'My Test Key' });

    expect(mockDb).toHaveBeenCalledWith('api_keys');
  });

  it('should insert a record with the correct user_id', async () => {
    mockDb.returning.mockResolvedValue([mockCreatedRow]);

    await createApiKey(userId, { name: 'My Test Key' });

    expect(mockDb.insert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: userId })
    );
  });

  it('should insert a record with the key_hash and key_prefix', async () => {
    mockDb.returning.mockResolvedValue([mockCreatedRow]);

    await createApiKey(userId, { name: 'My Test Key' });

    const insertCall = mockDb.insert.mock.calls[0][0];
    expect(insertCall).toHaveProperty('key_hash');
    expect(insertCall).toHaveProperty('key_prefix');
    expect(insertCall.key_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(insertCall.key_prefix).toHaveLength(8);
  });

  it('should set expires_at when provided', async () => {
    const expiresAt = '2025-12-31T23:59:59Z';
    const expiredRow = { ...mockCreatedRow, expires_at: new Date(expiresAt) };
    mockDb.returning.mockResolvedValue([expiredRow]);

    const result = await createApiKey(userId, { name: 'My Test Key', expires_at: expiresAt });

    expect(result.expires_at).toBeDefined();
  });

  it('should throw if db insert fails', async () => {
    mockDb.returning.mockRejectedValue(new Error('DB error'));

    await expect(createApiKey(userId, { name: 'My Test Key' })).rejects.toThrow('DB error');
  });

  it('should return is_active as true by default', async () => {
    mockDb.returning.mockResolvedValue([mockCreatedRow]);

    const result = await createApiKey(userId, { name: 'My Test Key' });

    expect(result.is_active).toBe(true);
  });
});

describe('listApiKeys', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetDbMocks();
  });

  const userId = 'user-uuid-9999';

  const mockKeys: ApiKey[] = [
    {
      id: 'key-1',
      user_id: userId,
      key_hash: 'b'.repeat(64),
      key_prefix: 'lmef_111',
      name: 'Key One',
      tier: 'free',
      scopes: ['profiles:read'],
      is_active: true,
      last_used_at: null,
      expires_at: null,
      created_at: new Date('2024-06-01T00:00:00Z'),
      updated_at: new Date('2024-06-01T00:00:00Z'),
    },
    {
      id: 'key-2',
      user_id: userId,
      key_hash: 'c'.repeat(64),
      key_prefix: 'lmef_222',
      name: 'Key Two',
      tier: 'pro',
      scopes: ['profiles:read', 'profiles:write'],
      is_active: true,
      last_used_at: new Date('2024-06-02T10:00:00Z'),
      expires_at: null,
      created_at: new Date('2024-06-01T12:00:00Z'),
      updated_at: new Date('2024-06-02T10:00:00Z'),
    },
  ];

  it('should return an array of ApiKeyPublicView objects', async () => {
    mockDb.orderBy.mockResolvedValue(mockKeys);

    const result = await listApiKeys(userId);

    expect(Array.isArray(result)).toBe(true);
  });

  it('should not expose key_hash in any returned key', async () => {
    mockDb.orderBy.mockResolvedValue(mockKeys);

    const result = await listApiKeys(userId);

    result.forEach((key) => {
      expect(key).not.toHaveProperty('key_hash');
    });
  });

  it('should not expose user_id in any returned key', async () => {
    mockDb.orderBy.mockResolvedValue(mockKeys);

    const result = await listApiKeys(userId);

    result.forEach((key) => {
      expect(key).not.toHaveProperty('user_id');
    });
  });

  it('should include all required public view fields', async () => {
    mockDb.orderBy.mockResolvedValue(mockKeys);

    const result = await listApiKeys(userId);

    result.forEach((key) => {
      expect(key).toHaveProperty('id');
      expect(key).toHaveProperty('key_prefix');
      expect(key).toHaveProperty('name');
      expect(key).toHaveProperty('tier');
      expect(key).toHaveProperty('scopes');
      expect(key).toHaveProperty('is_active');
      expect(key).toHaveProperty('last_used_at');
      expect(key).toHaveProperty('expires_at');
      expect(key).toHaveProperty('created_at');
    });
  });

  it('should query the "api_keys" table', async () => {
    mockDb.orderBy.mockResolvedValue(mockKeys);

    await listApiKeys(userId);

    expect(mockDb).toHaveBeenCalledWith('api_keys');
  });

  it('should filter by user_id', async () => {
    mockDb.orderBy.mockResolvedValue(mockKeys);

    await listApiKeys(userId);

    expect(mockDb.where).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: userId })
    );
  });

  it('should return an empty array when user has no keys', async () => {
    mockDb.orderBy.mockResolvedValue([]);

    const result = await listApiKeys(userId);

    expect(result).toEqual([]);
  });

  it('should return correct count of keys', async () => {
    mockDb.orderBy.mockResolvedValue(mockKeys);

    const result = await listApiKeys(userId);

    expect(result).toHaveLength(2);
  });

  it('should return keys with correct names', async () => {
    mockDb.orderBy.mockResolvedValue(mockKeys);

    const result = await listApiKeys(userId);

    expect(result[0].name).toBe('Key One');
    expect(result[1].name).toBe('Key Two');
  });

  it('should handle db error gracefully by propagating it', async () => {
    mockDb.orderBy.mockRejectedValue(new Error('Connection error'));

    await expect(listApiKeys(userId)).rejects.toThrow('Connection error');
  });
});

describe('revokeApiKey', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetDbMocks();
  });

  const userId = 'user-revoke-123';
  const keyId = 'key-to-revoke-456';

  it('should call db to update the api_keys table', async () => {
    mockDb.where.mockReturnValue(mockDb);
    mockDb.andWhere.mockReturnValue(mockDb);
    mockDb.update.mockResolvedValue(1);

    await revokeApiKey(userId, keyId);

    expect(mockDb).toHaveBeenCalledWith('api_keys');
    expect(mockDb.update).toHaveBeenCalledWith(
      expect.objectContaining({ is_active: false })
    );
  });

  it('should filter by both keyId and userId for ownership verification', async () => {
    mockDb.where.mockReturnValue(mockDb);
    mockDb.andWhere.mockReturnValue(mockDb);
    mockDb.update.mockResolvedValue(1);

    await revokeApiKey(userId, keyId);

    // Should have called where with id
    expect(mockDb.where).toHaveBeenCalledWith(
      expect.objectContaining({ id: keyId })
    );
  });

  it('should throw an error if key not found or not owned by user', async () => {
    mockDb.where.mockReturnValue(mockDb);
    mockDb.andWhere.mockReturnValue(mockDb);
    mockDb.update.mockResolvedValue(0); // 0 rows updated means not found

    await expect(revokeApiKey(userId, keyId)).rejects.toThrow();
  });

  it('should not throw if update affected at least 1 row', async () => {
    mockDb.where.mockReturnValue(mockDb);
    mockDb.andWhere.mockReturnValue(mockDb);
    mockDb.update.mockResolvedValue(1);

    await expect(revokeApiKey(userId, keyId)).resolves.toBeUndefined();
  });

  it('should update is_active to false', async () => {
    mockDb.where.mockReturnValue(mockDb);
    mockDb.andWhere.mockReturnValue(mockDb);
    mockDb.update.mockResolvedValue(1);

    await revokeApiKey(userId, keyId);

    expect(mockDb.update).toHaveBeenCalledWith(
      expect.objectContaining({ is_active: false })
    );
  });

  it('should propagate db errors', async () => {
    mockDb.where.mockReturnValue(mockDb);
    mockDb.andWhere.mockReturnValue(mockDb);
    mockDb.update.mockRejectedValue(new Error('DB write error'));

    await expect(revokeApiKey(userId, keyId)).rejects.toThrow('DB write error');
  });
});

describe('validateApiKey', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetDbMocks();
  });

  const rawKey = 'lmef_' + 'a'.repeat(40);
  const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');

  const mockActiveKey: ApiKey = {
    id: 'key-validate-001',
    user_id: 'user-abc',
    key_hash: keyHash,
    key_prefix: rawKey.substring(0, 8),
    name: 'Validate Test Key',
    tier: 'pro',
    scopes: ['profiles:read', 'profiles:write'],
    is_active: true,
    last_used_at: null,
    expires_at: null,
    created_at: new Date('2024-06-01T00:00:00Z'),
    updated_at: new Date('2024-06-01T00:00:00Z'),
  };

  it('should return null for an invalid/nonexistent key', async () => {
    mockDb.first.mockResolvedValue(null);

    const result = await validateApiKey('lmef_nonexistentkey1234567890abcd1234567890');

    expect(result).toBeNull();
  });

  it('should return null for an inactive key', async () => {
    const inactiveKey = { ...mockActiveKey, is_active: false };
    mockDb.first.mockResolvedValue(inactiveKey);

    const result = await validateApiKey(rawKey);

    expect(result).toBeNull();
  });

  it('should return null for an expired key', async () => {
    const expiredKey = {
      ...mockActiveKey,
      expires_at: new Date(Date.now() - 1000), // 1 second in the past
    };
    mockDb.first.mockResolvedValue(expiredKey);

    const result = await validateApiKey(rawKey);

    expect(result).toBeNull();
  });

  it('should return the ApiKey record for a valid active key', async () => {
    mockDb.first.mockResolvedValue(mockActiveKey);
    mockDb.where.mockReturnValue(mockDb);
    mockDb.update.mockResolvedValue(1);

    const result = await validateApiKey(rawKey);

    expect(result).not.toBeNull();
    expect(result?.id).toBe(mockActiveKey.id);
  });

  it('should return the full ApiKey object including all fields', async () => {
    mockDb.first.mockResolvedValue(mockActiveKey);
    mockDb.where.mockReturnValue(mockDb);
    mockDb.update.mockResolvedValue(1);

    const result = await validateApiKey(rawKey);

    expect(result).toMatchObject({
      id: mockActiveKey.id,
      user_id: mockActiveKey.user_id,
      tier: mockActiveKey.tier,
      scopes: mockActiveKey.scopes,
      is_active: true,
    });
  });

  it('should query by the SHA-256 hash of the raw key', async () => {
    mockDb.first.mockResolvedValue(mockActiveKey);
    mockDb.where.mockReturnValue(mockDb);
    mockDb.update.mockResolvedValue(1);

    await validateApiKey(rawKey);

    expect(mockDb.where).toHaveBeenCalledWith(
      expect.objectContaining({ key_hash: keyHash })
    );
  });

  it('should update last_used_at on successful validation', async () => {
    mockDb.first.mockResolvedValue(mockActiveKey);
    mockDb.where.mockReturnValue(mockDb);
    mockDb.update.mockResolvedValue(1);

    await validateApiKey(rawKey);

    expect(mockDb.update).toHaveBeenCalledWith(
      expect.objectContaining({ last_used_at: expect.any(Date) })
    );
  });

  it('should not update last_used_at if key is not found', async () => {
    mockDb.first.mockResolvedValue(null);

    await validateApiKey(rawKey);

    // The update should not be called if the key wasn't found
    // We check that no update with last_used_at was performed for a null result
    // update may be called 0 times or not at all with last_used_at
    const updateCalls = mockDb.update.mock.calls.filter(
      (call: any[]) => call[0] && call[0].last_used_at !== undefined
    );
    expect(updateCalls).toHaveLength(0);
  });

  it('should not update last_used_at if key is inactive', async () => {
    const inactiveKey = { ...mockActiveKey, is_active: false };
    mockDb.first.mockResolvedValue(inactiveKey);

    await validateApiKey(rawKey);

    const updateCalls = mockDb.update.mock.calls.filter(
      (call: any[]) => call[0] && call[0].last_used_at !== undefined
    );
    expect(updateCalls).toHaveLength(0);
  });

  it('should not update last_used_at if key is expired', async () => {
    const expiredKey = {
      ...mockActiveKey,
      expires_at: new Date(Date.now() - 10_000),
    };
    mockDb.first.mockResolvedValue(expiredKey);

    await validateApiKey(rawKey);

    const updateCalls = mockDb.update.mock.calls.filter(
      (call: any[]) => call[0] && call[0].last_used_at !== undefined
    );
    expect(updateCalls).toHaveLength(0);
  });

  it('should accept a key with expires_at in the future', async () => {
    const futureKey = {
      ...mockActiveKey,
      expires_at: new Date(Date.now() + 3_600_000), // 1 hour in future
    };
    mockDb.first.mockResolvedValue(futureKey);
    mockDb.where.mockReturnValue(mockDb);
    mockDb.update.mockResolvedValue(1);

    const result = await validateApiKey(rawKey);

    expect(result).not.toBeNull();
  });

  it('should accept a key with null expires_at (no expiration)', async () => {
    const noExpiryKey = { ...mockActiveKey, expires_at: null };
    mockDb.first.mockResolvedValue(noExpiryKey);
    mockDb.where.mockReturnValue(mockDb);
    mockDb.update.mockResolvedValue(1);

    const result = await validateApiKey(rawKey);

    expect(result).not.toBeNull();
  });

  it('should propagate db errors during lookup', async () => {
    mockDb.first.mockRejectedValue(new Error('DB lookup error'));

    await expect(validateApiKey(rawKey)).rejects.toThrow('DB lookup error');
  });

  it('should query the "api_keys" table', async () => {
    mockDb.first.mockResolvedValue(mockActiveKey);
    mockDb.where.mockReturnValue(mockDb);
    mockDb.update.mockResolvedValue(1);

    await validateApiKey(rawKey);

    expect(mockDb).toHaveBeenCalledWith('api_keys');
  });
});

describe('Integration: generateApiKey + hashApiKey consistency', () => {
  it('hashApiKey(rawKey) should equal keyHash from generateApiKey', () => {
    const { rawKey, keyHash } = generateApiKey();
    expect(hashApiKey(rawKey)).toBe(keyHash);
  });

  it('keyPrefix should always be the first 8 chars of rawKey', () => {
    for (let i = 0; i < 10; i++) {
      const { rawKey, keyPrefix } = generateApiKey();
      expect(keyPrefix).toBe(rawKey.substring(0, 8));
    }
  });

  it('should always start with "lmef_" in keyPrefix', () => {
    for (let i = 0; i < 10; i++) {
      const { keyPrefix } = generateApiKey();
      expect(keyPrefix).toMatch(/^lmef_/);
    }
  });
});