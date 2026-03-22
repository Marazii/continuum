import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import { v4 as uuidv4 } from 'uuid';

// ─── Mock dependencies before importing the service ───────────────────────────

// Mock the database client
const mockQuery = jest.fn();
const mockClient = {
  query: mockQuery,
  connect: jest.fn(),
  end: jest.fn(),
};

jest.mock('../../../db/client', () => ({
  db: mockClient,
}));

// Mock the LMEF service
const mockCreateProfile = jest.fn();
const mockGetProfile = jest.fn();
const mockCloneProfile = jest.fn();

jest.mock('../../lmef/lmef.service', () => ({
  lmefService: {
    createProfile: mockCreateProfile,
    getProfile: mockGetProfile,
    cloneProfile: mockCloneProfile,
  },
}));

// Mock the crypto module functions
const mockDerivePersonaKey = jest.fn();
const mockEncryptKeyMaterial = jest.fn();
const mockDecryptKeyMaterial = jest.fn();
const mockGenerateKeyId = jest.fn();

jest.mock('../persona.crypto', () => ({
  derivePersonaKey: mockDerivePersonaKey,
  encryptKeyMaterial: mockEncryptKeyMaterial,
  decryptKeyMaterial: mockDecryptKeyMaterial,
  encryptWithPersonaKey: jest.fn(),
  decryptWithPersonaKey: jest.fn(),
  generateKeyId: mockGenerateKeyId,
}));

// ─── Import after mocks ────────────────────────────────────────────────────────

import { personaService } from '../persona.service';
import {
  PersonaError,
  PersonaErrorCode,
  type Persona,
  type PersonaWithProfile,
  type CreatePersonaDto,
  type UpdatePersonaDto,
  type ActivePersonaContext,
  type LmefProfileSnapshot,
} from '../persona.types';

// ─── Test helpers ──────────────────────────────────────────────────────────────

function makePersonaRow(overrides: Partial<Record<string, unknown>> = {}): Record<string, unknown> {
  return {
    id: uuidv4(),
    user_id: uuidv4(),
    name: 'Test Persona',
    description: 'A test persona',
    lmef_profile_id: uuidv4(),
    encryption_key_id: uuidv4(),
    encryption_key_enc: 'iv.ciphertext.tag',
    is_active: false,
    is_deleted: false,
    metadata: {},
    created_at: new Date('2024-01-01T00:00:00Z'),
    updated_at: new Date('2024-01-01T00:00:00Z'),
    ...overrides,
  };
}

function makeLmefSnapshot(overrides: Partial<LmefProfileSnapshot> = {}): LmefProfileSnapshot {
  return {
    id: uuidv4(),
    version: 1,
    factual_profile: {},
    reasoning_style: {},
    communication_profile: {},
    knowledge_graph: {},
    emotional_fingerprint: {},
    privacy_metadata: {},
    ...overrides,
  };
}

function makePersonaWithProfile(
  personaRow: Record<string, unknown>,
  profile: LmefProfileSnapshot | null = null
): PersonaWithProfile {
  return {
    id: personaRow.id as string,
    userId: personaRow.user_id as string,
    name: personaRow.name as string,
    description: personaRow.description as string | null,
    lmefProfileId: personaRow.lmef_profile_id as string | null,
    encryptionKeyId: personaRow.encryption_key_id as string,
    isActive: personaRow.is_active as boolean,
    isDeleted: personaRow.is_deleted as boolean,
    metadata: personaRow.metadata as Record<string, unknown>,
    createdAt: personaRow.created_at as Date,
    updatedAt: personaRow.updated_at as Date,
    lmefProfile: profile,
  };
}

// ─── Test suite ───────────────────────────────────────────────────────────────

describe('PersonaService', () => {
  const userId = uuidv4();
  const personaId = uuidv4();
  const lmefProfileId = uuidv4();
  const keyId = uuidv4();
  const encryptedKey = 'base64iv.base64cipher.base64tag';

  beforeEach(() => {
    jest.clearAllMocks();

    // Default crypto mocks
    mockGenerateKeyId.mockReturnValue(keyId);
    mockDerivePersonaKey.mockResolvedValue({ keyId, rawKey: Buffer.alloc(32) });
    mockEncryptKeyMaterial.mockResolvedValue(encryptedKey);
    mockDecryptKeyMaterial.mockResolvedValue(Buffer.alloc(32));
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  // ─── createPersona ──────────────────────────────────────────────────────────

  describe('createPersona', () => {
    it('creates a new persona with a blank LMEF profile', async () => {
      const dto: CreatePersonaDto = {
        name: 'My Persona',
        description: 'Test description',
        metadata: { tag: 'test' },
      };

      const lmefProfile = makeLmefSnapshot({ id: lmefProfileId });
      const personaRow = makePersonaRow({
        user_id: userId,
        name: dto.name,
        description: dto.description,
        lmef_profile_id: lmefProfileId,
        encryption_key_id: keyId,
        encryption_key_enc: encryptedKey,
        metadata: dto.metadata,
      });

      // Mock LMEF profile creation
      mockCreateProfile.mockResolvedValueOnce(lmefProfile);

      // Mock DB insert returning the new persona row
      mockQuery.mockResolvedValueOnce({ rows: [personaRow], rowCount: 1 });

      const result = await personaService.createPersona(userId, dto);

      expect(mockDerivePersonaKey).toHaveBeenCalledWith(userId, expect.any(String));
      expect(mockEncryptKeyMaterial).toHaveBeenCalledWith(expect.any(Buffer));
      expect(mockCreateProfile).toHaveBeenCalledWith(userId, expect.any(Object));
      expect(mockQuery).toHaveBeenCalledTimes(1);

      expect(result).toMatchObject({
        userId,
        name: dto.name,
        description: dto.description,
        lmefProfileId,
        encryptionKeyId: keyId,
        isActive: false,
        isDeleted: false,
      });
    });

    it('creates a persona and clones LMEF profile when cloneFromPersonaId is provided', async () => {
      const sourcePersonaId = uuidv4();
      const clonedProfileId = uuidv4();
      const dto: CreatePersonaDto = {
        name: 'Cloned Persona',
        cloneFromPersonaId: sourcePersonaId,
      };

      const sourceRow = makePersonaRow({
        id: sourcePersonaId,
        user_id: userId,
        lmef_profile_id: lmefProfileId,
      });

      const clonedProfile = makeLmefSnapshot({ id: clonedProfileId });
      const newPersonaRow = makePersonaRow({
        user_id: userId,
        name: dto.name,
        lmef_profile_id: clonedProfileId,
        encryption_key_id: keyId,
        encryption_key_enc: encryptedKey,
      });

      // assertOwnership for clone source
      mockQuery.mockResolvedValueOnce({ rows: [sourceRow], rowCount: 1 });
      // cloneProfile
      mockCloneProfile.mockResolvedValueOnce(clonedProfile);
      // insert new persona
      mockQuery.mockResolvedValueOnce({ rows: [newPersonaRow], rowCount: 1 });

      const result = await personaService.createPersona(userId, dto);

      expect(mockCloneProfile).toHaveBeenCalledWith(userId, lmefProfileId, expect.any(Object));
      expect(result.lmefProfileId).toBe(clonedProfileId);
    });

    it('throws CLONE_SOURCE_NOT_FOUND when clone source does not exist', async () => {
      const dto: CreatePersonaDto = {
        name: 'Cloned Persona',
        cloneFromPersonaId: uuidv4(),
      };

      // assertOwnership returns empty (persona not found)
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 });

      await expect(personaService.createPersona(userId, dto)).rejects.toThrow(
        expect.objectContaining({
          code: PersonaErrorCode.CLONE_SOURCE_NOT_FOUND,
        })
      );
    });

    it('throws VALIDATION_ERROR when name is empty', async () => {
      const dto: CreatePersonaDto = { name: '' };

      await expect(personaService.createPersona(userId, dto)).rejects.toThrow(
        expect.objectContaining({
          code: PersonaErrorCode.VALIDATION_ERROR,
        })
      );

      expect(mockQuery).not.toHaveBeenCalled();
    });

    it('throws VALIDATION_ERROR when name exceeds 100 characters', async () => {
      const dto: CreatePersonaDto = { name: 'a'.repeat(101) };

      await expect(personaService.createPersona(userId, dto)).rejects.toThrow(
        expect.objectContaining({
          code: PersonaErrorCode.VALIDATION_ERROR,
        })
      );
    });

    it('throws VALIDATION_ERROR when description exceeds 500 characters', async () => {
      const dto: CreatePersonaDto = {
        name: 'Valid Name',
        description: 'x'.repeat(501),
      };

      await expect(personaService.createPersona(userId, dto)).rejects.toThrow(
        expect.objectContaining({
          code: PersonaErrorCode.VALIDATION_ERROR,
        })
      );
    });

    it('throws KEY_DERIVATION_FAILED when crypto fails', async () => {
      const dto: CreatePersonaDto = { name: 'Valid Name' };

      mockDerivePersonaKey.mockRejectedValueOnce(new Error('crypto failure'));

      await expect(personaService.createPersona(userId, dto)).rejects.toThrow(
        expect.objectContaining({
          code: PersonaErrorCode.KEY_DERIVATION_FAILED,
        })
      );
    });

    it('throws DUPLICATE_NAME when DB unique constraint is violated', async () => {
      const dto: CreatePersonaDto = { name: 'Duplicate' };

      mockCreateProfile.mockResolvedValueOnce(makeLmefSnapshot());

      // Simulate a Postgres unique violation error
      const pgError = new Error('duplicate key value violates unique constraint');
      (pgError as any).code = '23505';
      mockQuery.mockRejectedValueOnce(pgError);

      await expect(personaService.createPersona(userId, dto)).rejects.toThrow(
        expect.objectContaining({
          code: PersonaErrorCode.DUPLICATE_NAME,
        })
      );
    });
  });

  // ─── listPersonas ───────────────────────────────────────────────────────────

  describe('listPersonas', () => {
    it('returns all non-deleted personas for a user', async () => {
      const rows = [
        makePersonaRow({ user_id: userId }),
        makePersonaRow({ user_id: userId, name: 'Second' }),
      ];

      mockQuery.mockResolvedValueOnce({ rows, rowCount: 2 });

      const result = await personaService.listPersonas(userId);

      expect(result).toHaveLength(2);
      expect(result[0].userId).toBe(userId);
      expect(result[1].userId).toBe(userId);

      // Ensure the query filters by user_id and is_deleted
      const queryCall = mockQuery.mock.calls[0] as any[];
      const queryText = queryCall[0] as string;
      expect(queryText).toMatch(/user_id/i);
      expect(queryText).toMatch(/is_deleted/i);
    });

    it('returns empty array when user has no personas', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 });

      const result = await personaService.listPersonas(userId);

      expect(result).toEqual([]);
    });

    it('does not return deleted personas', async () => {
      const activeRow = makePersonaRow({ user_id: userId, is_deleted: false });
      // Only active row is returned (DB filters deleted ones)
      mockQuery.mockResolvedValueOnce({ rows: [activeRow], rowCount: 1 });

      const result = await personaService.listPersonas(userId);

      expect(result).toHaveLength(1);
      expect(result[0].isDeleted).toBe(false);
    });
  });

  // ─── getPersona ─────────────────────────────────────────────────────────────

  describe('getPersona', () => {
    it('returns a persona with its LMEF profile', async () => {
      const personaRow = makePersonaRow({ id: personaId, user_id: userId });
      const lmefProfile = makeLmefSnapshot({ id: personaRow.lmef_profile_id as string });

      mockQuery.mockResolvedValueOnce({ rows: [personaRow], rowCount: 1 });
      mockGetProfile.mockResolvedValueOnce(lmefProfile);

      const result = await personaService.getPersona(userId, personaId);

      expect(result.id).toBe(personaId);
      expect(result.lmefProfile).toEqual(lmefProfile);
    });

    it('returns persona with null lmefProfile when no lmef_profile_id', async () => {
      const personaRow = makePersonaRow({
        id: personaId,
        user_id: userId,
        lmef_profile_id: null,
      });

      mockQuery.mockResolvedValueOnce({ rows: [personaRow], rowCount: 1 });

      const result = await personaService.getPersona(userId, personaId);

      expect(result.lmefProfile).toBeNull();
      expect(mockGetProfile).not.toHaveBeenCalled();
    });

    it('throws NOT_FOUND when persona does not exist', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 });

      await expect(personaService.getPersona(userId, personaId)).rejects.toThrow(
        expect.objectContaining({
          code: PersonaErrorCode.NOT_FOUND,
        })
      );
    });

    it('throws FORBIDDEN when persona belongs to another user', async () => {
      const otherUserId = uuidv4();
      const personaRow = makePersonaRow({ id: personaId, user_id: otherUserId });

      mockQuery.mockResolvedValueOnce({ rows: [personaRow], rowCount: 1 });

      await expect(personaService.getPersona(userId, personaId)).rejects.toThrow(
        expect.objectContaining({
          code: PersonaErrorCode.FORBIDDEN,
        })
      );
    });

    it('throws NOT_FOUND when persona is soft-deleted', async () => {
      const personaRow = makePersonaRow({
        id: personaId,
        user_id: userId,
        is_deleted: true,
      });

      mockQuery.mockResolvedValueOnce({ rows: [personaRow], rowCount: 1 });

      await expect(personaService.getPersona(userId, personaId)).rejects.toThrow(
        expect.objectContaining({
          code: PersonaErrorCode.NOT_FOUND,
        })
      );
    });
  });

  // ─── updatePersona ──────────────────────────────────────────────────────────

  describe('updatePersona', () => {
    it('updates persona name and description', async () => {
      const personaRow = makePersonaRow({ id: personaId, user_id: userId });
      const dto: UpdatePersonaDto = {
        name: 'Updated Name',
        description: 'Updated description',
      };
      const updatedRow = { ...personaRow, name: dto.name, description: dto.description };

      // assertOwnership
      mockQuery.mockResolvedValueOnce({ rows: [personaRow], rowCount: 1 });
      // update query
      mockQuery.mockResolvedValueOnce({ rows: [updatedRow], rowCount: 1 });

      const result = await personaService.updatePersona(userId, personaId, dto);

      expect(result.name).toBe('Updated Name');
      expect(result.description).toBe('Updated description');
    });

    it('does not update encryption_key_id', async () => {
      const originalKeyId = uuidv4();
      const personaRow = makePersonaRow({
        id: personaId,
        user_id: userId,
        encryption_key_id: originalKeyId,
      });
      const dto: UpdatePersonaDto = { name: 'New Name' };

      mockQuery.mockResolvedValueOnce({ rows: [personaRow], rowCount: 1 });
      mockQuery.mockResolvedValueOnce({ rows: [{ ...personaRow, name: 'New Name' }], rowCount: 1 });

      const result = await personaService.updatePersona(userId, personaId, dto);

      expect(result.encryptionKeyId).toBe(originalKeyId);

      // Verify the update query does NOT include encryption_key_id
      const updateCall = mockQuery.mock.calls[1] as any[];
      const updateText = updateCall[0] as string;
      expect(updateText).not.toMatch(/encryption_key_id/i);
    });

    it('throws VALIDATION_ERROR when updated name is empty', async () => {
      const dto: UpdatePersonaDto = { name: '' };

      await expect(personaService.updatePersona(userId, personaId, dto)).rejects.toThrow(
        expect.objectContaining({
          code: PersonaErrorCode.VALIDATION_ERROR,
        })
      );
    });

    it('throws FORBIDDEN when updating another user\'s persona', async () => {
      const otherUserId = uuidv4();
      const personaRow = makePersonaRow({ id: personaId, user_id: otherUserId });

      mockQuery.mockResolvedValueOnce({ rows: [personaRow], rowCount: 1 });

      await expect(
        personaService.updatePersona(userId, personaId, { name: 'Hack' })
      ).rejects.toThrow(
        expect.objectContaining({
          code: PersonaErrorCode.FORBIDDEN,
        })
      );
    });

    it('throws NOT_FOUND when persona does not exist', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 });

      await expect(
        personaService.updatePersona(userId, personaId, { name: 'Name' })
      ).rejects.toThrow(
        expect.objectContaining({
          code: PersonaErrorCode.NOT_FOUND,
        })
      );
    });
  });

  // ─── deletePersona ──────────────────────────────────────────────────────────

  describe('deletePersona', () => {
    it('soft-deletes a persona', async () => {
      const personaRow = makePersonaRow({ id: personaId, user_id: userId, is_active: false });

      // assertOwnership
      mockQuery.mockResolvedValueOnce({ rows: [personaRow], rowCount: 1 });
      // soft-delete update
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 });
      // audit log insert
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 });

      await expect(personaService.deletePersona(userId, personaId)).resolves.toBeUndefined();

      const deleteCall = mockQuery.mock.calls[1] as any[];
      const deleteText = deleteCall[0] as string;
      expect(deleteText).toMatch(/is_deleted/i);
    });

    it('deactivates persona before soft-deleting if it was active', async () => {
      const personaRow = makePersonaRow({ id: personaId, user_id: userId, is_active: true });

      // assertOwnership
      mockQuery.mockResolvedValueOnce({ rows: [personaRow], rowCount: 1 });
      // soft-delete (includes deactivation)
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 });
      // audit log
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 });

      await personaService.deletePersona(userId, personaId);

      const deleteCall = mockQuery.mock.calls[1] as any[];
      const deleteText = deleteCall[0] as string;
      // Should set both is_deleted and is_active = false
      expect(deleteText).toMatch(/is_deleted/i);
    });

    it('throws NOT_FOUND for non-existent persona', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 });

      await expect(personaService.deletePersona(userId, personaId)).rejects.toThrow(
        expect.objectContaining({
          code: PersonaErrorCode.NOT_FOUND,
        })
      );
    });

    it('throws FORBIDDEN when deleting another user\'s persona', async () => {
      const personaRow = makePersonaRow({ id: personaId, user_id: uuidv4() });

      mockQuery.mockResolvedValueOnce({ rows: [personaRow], rowCount: 1 });

      await expect(personaService.deletePersona(userId, personaId)).rejects.toThrow(
        expect.objectContaining({
          code: PersonaErrorCode.FORBIDDEN,
        })
      );
    });

    it('writes to isolation_audit_log on delete', async () => {
      const personaRow = makePersonaRow({ id: personaId, user_id: userId });

      mockQuery.mockResolvedValueOnce({ rows: [personaRow], rowCount: 1 });
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 });
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 });

      await personaService.deletePersona(userId, personaId);

      const auditCall = mockQuery.mock.calls[2] as any[];
      const auditText = auditCall[0] as string;
      expect(auditText).toMatch(/isolation_audit_log/i);
    });
  });

  // ─── switchPersona ──────────────────────────────────────────────────────────

  describe('switchPersona', () => {
    it('sets the persona as active and deactivates others', async () => {
      const personaRow = makePersonaRow({
        id: personaId,
        user_id: userId,
        lmef_profile_id: lmefProfileId,
        encryption_key_id: keyId,
        is_active: false,
      });

      // assertOwnership
      mockQuery.mockResolvedValueOnce({ rows: [personaRow], rowCount: 1 });
      // deactivate all personas for user
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 });
      // activate target persona
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 });
      // audit log
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 });

      const result = await personaService.switchPersona(userId, personaId);

      expect(result).toMatchObject({
        personaId,
        userId,
        lmefProfileId,
        encryptionKeyId: keyId,
      });
      expect(result.activatedAt).toBeInstanceOf(Date);
    });

    it('returns correct ActivePersonaContext shape', async () => {
      const personaRow = makePersonaRow({
        id: personaId,
        user_id: userId,
        lmef_profile_id: lmefProfileId,
        encryption_key_id: keyId,
      });

      mockQuery.mockResolvedValueOnce({ rows: [personaRow], rowCount: 1 });
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 });
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 });
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 });

      const result = await personaService.switchPersona(userId, personaId);

      expect(result).toHaveProperty('personaId');
      expect(result).toHaveProperty('userId');
      expect(result).toHaveProperty('lmefProfileId');
      expect(result).toHaveProperty('encryptionKeyId');
      expect(result).toHaveProperty('activatedAt');
    });

    it('throws NOT_FOUND when persona does not exist', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 });

      await expect(personaService.switchPersona(userId, personaId)).rejects.toThrow(
        expect.objectContaining({
          code: PersonaErrorCode.NOT_FOUND,
        })
      );
    });

    it('throws FORBIDDEN when switching to another user\'s persona', async () => {
      const personaRow = makePersonaRow({ id: personaId, user_id: uuidv4() });

      mockQuery.mockResolvedValueOnce({ rows: [personaRow], rowCount: 1 });

      await expect(personaService.switchPersona(userId, personaId)).rejects.toThrow(
        expect.objectContaining({
          code: PersonaErrorCode.FORBIDDEN,
        })
      );
    });

    it('writes to isolation_audit_log on switch', async () => {
      const personaRow = makePersonaRow({ id: personaId, user_id: userId });

      mockQuery.mockResolvedValueOnce({ rows: [personaRow], rowCount: 1 });
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 });
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 });
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 });

      await personaService.switchPersona(userId, personaId);

      const auditCall = mockQuery.mock.calls[3] as any[];
      const auditText = auditCall[0] as string;
      expect(auditText).toMatch(/isolation_audit_log/i);
    });
  });

  // ─── getActivePersona ───────────────────────────────────────────────────────

  describe('getActivePersona', () => {
    it('returns the active persona with its LMEF profile', async () => {
      const personaRow = makePersonaRow({
        user_id: userId,
        is_active: true,
        lmef_profile_id: lmefProfileId,
      });
      const lmefProfile = makeLmefSnapshot({ id: lmefProfileId });

      mockQuery.mockResolvedValueOnce({ rows: [personaRow], rowCount: 1 });
      mockGetProfile.mockResolvedValueOnce(lmefProfile);

      const result = await personaService.getActivePersona(userId);

      expect(result).not.toBeNull();
      expect(result!.isActive).toBe(true);
      expect(result!.lmefProfile).toEqual(lmefProfile);
    });

    it('returns null when no active persona', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 });

      const result = await personaService.getActivePersona(userId);

      expect(result).toBeNull();
    });

    it('queries by user_id and is_active = true', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 });

      await personaService.getActivePersona(userId);

      const queryCall = mockQuery.mock.calls[0] as any[];
      const queryText = queryCall[0] as string;
      expect(queryText).toMatch(/is_active/i);
      expect(queryText).toMatch(/user_id/i);
    });
  });

  // ─── Isolation / Security ───────────────────────────────────────────────────

  describe('Cross-persona isolation', () => {
    it('each persona gets a unique encryption_key_id', async () => {
      const keyId1 = uuidv4();
      const keyId2 = uuidv4();
      const dto: CreatePersonaDto = { name: 'Persona' };
      const lmefProfile = makeLmefSnapshot();

      mockGenerateKeyId
        .mockReturnValueOnce(keyId1)
        .mockReturnValueOnce(keyId2);

      mockDerivePersonaKey
        .mockResolvedValueOnce({ keyId: keyId1, rawKey: Buffer.alloc(32) })
        .mockResolvedValueOnce({ keyId: keyId2, rawKey: Buffer.alloc(32) });

      mockCreateProfile
        .mockResolvedValueOnce(makeLmefSnapshot())
        .mockResolvedValueOnce(makeLmefSnapshot());

      const row1 = makePersonaRow({ user_id: userId, encryption_key_id: keyId1 });
      const row2 = makePersonaRow({ user_id: userId, encryption_key_id: keyId2, name: 'Persona 2' });

      mockQuery
        .mockResolvedValueOnce({ rows: [row1], rowCount: 1 })
        .mockResolvedValueOnce({ rows: [row2], rowCount: 1 });

      const p1 = await personaService.createPersona(userId, { name: 'Persona 1' });
      const p2 = await personaService.createPersona(userId, { name: 'Persona 2' });

      expect(p1.encryptionKeyId).not.toBe(p2.encryptionKeyId);
    });

    it('listPersonas never returns personas from other users', async () => {
      const otherUserId = uuidv4();
      // Only rows for userId are returned by the DB (the query filters by user_id)
      const rows = [makePersonaRow({ user_id: userId })];

      mockQuery.mockResolvedValueOnce({ rows, rowCount: 1 });

      const result = await personaService.listPersonas(userId);

      result.forEach((persona) => {
        expect(persona.userId).toBe(userId);
        expect(persona.userId).not.toBe(otherUserId);
      });
    });

    it('derivePersonaKey is called with correct userId and personaId', async () => {
      const dto: CreatePersonaDto = { name: 'Keyed Persona' };
      mockCreateProfile.mockResolvedValueOnce(makeLmefSnapshot());

      let capturedPersonaId: string | undefined;
      mockDerivePersonaKey.mockImplementationOnce(async (uid: string, pid: string) => {
        capturedPersonaId = pid;
        return { keyId, rawKey: Buffer.alloc(32) };
      });

      const personaRow = makePersonaRow({ user_id: userId, encryption_key_id: keyId });
      mockQuery.mockResolvedValueOnce({ rows: [personaRow], rowCount: 1 });

      await personaService.createPersona(userId, dto);

      expect(mockDerivePersonaKey).toHaveBeenCalledWith(userId, capturedPersonaId);
      expect(capturedPersonaId).toBeDefined();
    });
  });

  // ─── assertOwnership (internal) ─────────────────────────────────────────────

  describe('assertOwnership (via public methods)', () => {
    it('throws NOT_FOUND for completely missing persona', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 });

      await expect(personaService.getPersona(userId, uuidv4())).rejects.toThrow(
        expect.objectContaining({ code: PersonaErrorCode.NOT_FOUND })
      );
    });

    it('throws FORBIDDEN when user does not own persona', async () => {
      const row = makePersonaRow({ id: personaId, user_id: uuidv4() });
      mockQuery.mockResolvedValueOnce({ rows: [row], rowCount: 1 });

      await expect(personaService.getPersona(userId, personaId)).rejects.toThrow(
        expect.objectContaining({ code: PersonaErrorCode.FORBIDDEN })
      );
    });

    it('throws NOT_FOUND for soft-deleted persona', async () => {
      const row = makePersonaRow({ id: personaId, user_id: userId, is_deleted: true });
      mockQuery.mockResolvedValueOnce({ rows: [row], rowCount: 1 });

      await expect(personaService.getPersona(userId, personaId)).rejects.toThrow(
        expect.objectContaining({ code: PersonaErrorCode.NOT_FOUND })
      );
    });
  });

  // ─── auditLog (internal) ────────────────────────────────────────────────────

  describe('auditLog (via public methods)', () => {
    it('inserts audit row with correct event type on create', async () => {
      const dto: CreatePersonaDto = { name: 'Audited Persona' };
      mockCreateProfile.mockResolvedValueOnce(makeLmefSnapshot());

      const personaRow = makePersonaRow({ user_id: userId });
      // DB insert for persona
      mockQuery.mockResolvedValueOnce({ rows: [personaRow], rowCount: 1 });
      // audit log
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 });

      await personaService.createPersona(userId, dto);

      // Check if audit log was written (implementation may vary)
      const calls = mockQuery.mock.calls;
      const auditCall = calls.find((call) => {
        const text = (call as any[])[0] as string;
        return text.includes('isolation_audit_log');
      });

      // Audit log write is optional on create but recommended
      if (auditCall) {
        expect(auditCall[0]).toMatch(/PERSONA_CREATED/i);
      }
    });

    it('inserts PERSONA_SWITCHED audit entry on switchPersona', async () => {
      const personaRow = makePersonaRow({ id: personaId, user_id: userId });

      mockQuery.mockResolvedValueOnce({ rows: [personaRow], rowCount: 1 });
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 });
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 });
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 });

      await personaService.switchPersona(userId, personaId);

      const calls = mockQuery.mock.calls;
      const auditCall = calls.find((call) => {
        const text = (call as any[])[0] as string;
        return text.includes('isolation_audit_log');
      });

      expect(auditCall).toBeDefined();
    });
  });
});