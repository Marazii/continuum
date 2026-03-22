import request from 'supertest';
import express, { Router } from 'express';
import multer from 'multer';
import { encryptArchive, ArchivePayload, LMEFArchiveError } from '../../services/crypto/lmef-archive';
import { registerImportRoute } from './import';

// Mock the profile service
jest.mock('../../services/profiles', () => ({
  createProfile: jest.fn(),
}));

// Mock the audit log service
jest.mock('../../services/auditLog', () => ({
  writeAuditLog: jest.fn(),
}));

// Mock auth middleware
jest.mock('../../middleware/auth', () => ({
  requireAuth: (req: any, res: any, next: any) => {
    req.user = { id: 'test-user-id', role: 'user' };
    next();
  },
}));

import { createProfile } from '../../services/profiles';
import { writeAuditLog } from '../../services/auditLog';

const mockCreateProfile = createProfile as jest.MockedFunction<typeof createProfile>;
const mockWriteAuditLog = writeAuditLog as jest.MockedFunction<typeof writeAuditLog>;

function buildApp(): express.Application {
  const app = express();
  const router = Router();
  registerImportRoute(router);
  app.use('/api/profiles', router);
  return app;
}

function buildValidPayload(): ArchivePayload {
  return {
    metadata: {
      lmef_version: '1.0',
      exported_at: new Date().toISOString(),
      profile_id: 'original-profile-id',
      user_id: 'original-user-id',
      checksum: '',
    },
    profile: {
      id: 'original-profile-id',
      user_id: 'original-user-id',
      version: 1,
      factual_profile: { name: 'Test User', age: 30 },
      reasoning_style: { style: 'analytical' },
      communication_profile: { tone: 'formal' },
      knowledge_graph: { domains: ['tech', 'science'] },
      emotional_fingerprint: { baseline: 'calm' },
      privacy_metadata: { sensitivity: 'medium' },
      created_at: '2024-01-01T00:00:00.000Z',
      updated_at: '2024-01-02T00:00:00.000Z',
    },
  };
}

const VALID_PASSPHRASE = 'securepassphrase123';

describe('POST /api/profiles/import', () => {
  let app: express.Application;

  beforeEach(() => {
    jest.clearAllMocks();
    app = buildApp();

    mockCreateProfile.mockResolvedValue({
      id: 'new-profile-id',
      user_id: 'test-user-id',
      version: 1,
      factual_profile: { name: 'Test User', age: 30 },
      reasoning_style: { style: 'analytical' },
      communication_profile: { tone: 'formal' },
      knowledge_graph: { domains: ['tech', 'science'] },
      emotional_fingerprint: { baseline: 'calm' },
      privacy_metadata: { sensitivity: 'medium' },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    } as any);

    mockWriteAuditLog.mockResolvedValue(undefined as any);
  });

  describe('Test 1: POST valid .lmef.enc file with correct passphrase → 201', () => {
    it('should return 201 with new profile id when valid archive and passphrase provided', async () => {
      const payload = buildValidPayload();
      const archiveBuffer = encryptArchive(payload, VALID_PASSPHRASE);

      const response = await request(app)
        .post('/api/profiles/import')
        .field('passphrase', VALID_PASSPHRASE)
        .attach('file', archiveBuffer, { filename: 'profile.lmef.enc', contentType: 'application/octet-stream' });

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('profile_id', 'new-profile-id');
      expect(response.body).toHaveProperty('message', 'Profile imported successfully');
    });

    it('should strip id, user_id, created_at, updated_at from the imported profile', async () => {
      const payload = buildValidPayload();
      const archiveBuffer = encryptArchive(payload, VALID_PASSPHRASE);

      await request(app)
        .post('/api/profiles/import')
        .field('passphrase', VALID_PASSPHRASE)
        .attach('file', archiveBuffer, { filename: 'profile.lmef.enc', contentType: 'application/octet-stream' });

      expect(mockCreateProfile).toHaveBeenCalledTimes(1);
      const calledWith = mockCreateProfile.mock.calls[0][0];
      expect(calledWith).not.toHaveProperty('id');
      expect(calledWith).not.toHaveProperty('created_at');
      expect(calledWith).not.toHaveProperty('updated_at');
    });

    it('should set user_id to the authenticated user id, not the original user_id', async () => {
      const payload = buildValidPayload();
      const archiveBuffer = encryptArchive(payload, VALID_PASSPHRASE);

      await request(app)
        .post('/api/profiles/import')
        .field('passphrase', VALID_PASSPHRASE)
        .attach('file', archiveBuffer, { filename: 'profile.lmef.enc', contentType: 'application/octet-stream' });

      expect(mockCreateProfile).toHaveBeenCalledTimes(1);
      const calledWith = mockCreateProfile.mock.calls[0][0];
      expect(calledWith.user_id).toBe('test-user-id');
      expect(calledWith.user_id).not.toBe('original-user-id');
    });

    it('should write audit log entry with profile_imported action', async () => {
      const payload = buildValidPayload();
      const archiveBuffer = encryptArchive(payload, VALID_PASSPHRASE);

      await request(app)
        .post('/api/profiles/import')
        .field('passphrase', VALID_PASSPHRASE)
        .attach('file', archiveBuffer, { filename: 'profile.lmef.enc', contentType: 'application/octet-stream' });

      expect(mockWriteAuditLog).toHaveBeenCalledTimes(1);
      const auditCall = mockWriteAuditLog.mock.calls[0][0];
      expect(auditCall.action).toBe('profile_imported');
      expect(auditCall.user_id).toBe('test-user-id');
      expect(auditCall.source_profile_id).toBe('original-profile-id');
      expect(auditCall.new_profile_id).toBe('new-profile-id');
    });

    it('should preserve profile data fields (factual_profile, reasoning_style, etc.)', async () => {
      const payload = buildValidPayload();
      const archiveBuffer = encryptArchive(payload, VALID_PASSPHRASE);

      await request(app)
        .post('/api/profiles/import')
        .field('passphrase', VALID_PASSPHRASE)
        .attach('file', archiveBuffer, { filename: 'profile.lmef.enc', contentType: 'application/octet-stream' });

      const calledWith = mockCreateProfile.mock.calls[0][0];
      expect(calledWith.factual_profile).toEqual({ name: 'Test User', age: 30 });
      expect(calledWith.reasoning_style).toEqual({ style: 'analytical' });
      expect(calledWith.communication_profile).toEqual({ tone: 'formal' });
      expect(calledWith.knowledge_graph).toEqual({ domains: ['tech', 'science'] });
      expect(calledWith.emotional_fingerprint).toEqual({ baseline: 'calm' });
      expect(calledWith.privacy_metadata).toEqual({ sensitivity: 'medium' });
    });
  });

  describe('Test 2: Wrong passphrase → 401', () => {
    it('should return 401 when wrong passphrase is provided', async () => {
      const payload = buildValidPayload();
      const archiveBuffer = encryptArchive(payload, VALID_PASSPHRASE);

      const response = await request(app)
        .post('/api/profiles/import')
        .field('passphrase', 'wrongpassphrase')
        .attach('file', archiveBuffer, { filename: 'profile.lmef.enc', contentType: 'application/octet-stream' });

      expect(response.status).toBe(401);
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toMatch(/passphrase|corrupt/i);
    });

    it('should not create a profile when passphrase is wrong', async () => {
      const payload = buildValidPayload();
      const archiveBuffer = encryptArchive(payload, VALID_PASSPHRASE);

      await request(app)
        .post('/api/profiles/import')
        .field('passphrase', 'wrongpassphrase')
        .attach('file', archiveBuffer, { filename: 'profile.lmef.enc', contentType: 'application/octet-stream' });

      expect(mockCreateProfile).not.toHaveBeenCalled();
    });
  });

  describe('Test 3: Missing passphrase → 400', () => {
    it('should return 400 when passphrase field is missing', async () => {
      const payload = buildValidPayload();
      const archiveBuffer = encryptArchive(payload, VALID_PASSPHRASE);

      const response = await request(app)
        .post('/api/profiles/import')
        .attach('file', archiveBuffer, { filename: 'profile.lmef.enc', contentType: 'application/octet-stream' });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });

    it('should return 400 when passphrase is shorter than 8 characters', async () => {
      const payload = buildValidPayload();
      const archiveBuffer = encryptArchive(payload, VALID_PASSPHRASE);

      const response = await request(app)
        .post('/api/profiles/import')
        .field('passphrase', 'short')
        .attach('file', archiveBuffer, { filename: 'profile.lmef.enc', contentType: 'application/octet-stream' });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });

    it('should return 400 when passphrase is exactly 7 characters', async () => {
      const payload = buildValidPayload();
      const archiveBuffer = encryptArchive(payload, VALID_PASSPHRASE);

      const response = await request(app)
        .post('/api/profiles/import')
        .field('passphrase', 'abc1234')
        .attach('file', archiveBuffer, { filename: 'profile.lmef.enc', contentType: 'application/octet-stream' });

      expect(response.status).toBe(400);
    });

    it('should accept passphrase of exactly 8 characters', async () => {
      const shortButValidPassphrase = 'abcd1234';
      const payload = buildValidPayload();
      const archiveBuffer = encryptArchive(payload, shortButValidPassphrase);

      const response = await request(app)
        .post('/api/profiles/import')
        .field('passphrase', shortButValidPassphrase)
        .attach('file', archiveBuffer, { filename: 'profile.lmef.enc', contentType: 'application/octet-stream' });

      expect(response.status).toBe(201);
    });
  });

  describe('Test 4: Missing file → 400', () => {
    it('should return 400 when no file is uploaded', async () => {
      const response = await request(app)
        .post('/api/profiles/import')
        .field('passphrase', VALID_PASSPHRASE);

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });

    it('should not create a profile when no file is uploaded', async () => {
      await request(app)
        .post('/api/profiles/import')
        .field('passphrase', VALID_PASSPHRASE);

      expect(mockCreateProfile).not.toHaveBeenCalled();
    });
  });

  describe('Test 5: Corrupt archive → 400', () => {
    it('should return 400 when archive has invalid magic bytes', async () => {
      const corruptBuffer = Buffer.alloc(100);
      corruptBuffer.fill(0xff); // Invalid magic bytes

      const response = await request(app)
        .post('/api/profiles/import')
        .field('passphrase', VALID_PASSPHRASE)
        .attach('file', corruptBuffer, { filename: 'corrupt.lmef.enc', contentType: 'application/octet-stream' });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });

    it('should return 400 when archive is truncated', async () => {
      const payload = buildValidPayload();
      const archiveBuffer = encryptArchive(payload, VALID_PASSPHRASE);
      const truncatedBuffer = archiveBuffer.slice(0, 30); // Truncate to 30 bytes

      const response = await request(app)
        .post('/api/profiles/import')
        .field('passphrase', VALID_PASSPHRASE)
        .attach('file', truncatedBuffer, { filename: 'truncated.lmef.enc', contentType: 'application/octet-stream' });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });

    it('should return 400 or 401 when archive ciphertext is corrupted', async () => {
      const payload = buildValidPayload();
      const archiveBuffer = encryptArchive(payload, VALID_PASSPHRASE);

      // Corrupt the ciphertext portion (after header)
      const corruptBuffer = Buffer.from(archiveBuffer);
      const headerSize = 4 + 2 + 1 + 32 + 12 + 4; // magic + version + kdf + salt + iv + payloadLen
      corruptBuffer[headerSize + 10] ^= 0xff;
      corruptBuffer[headerSize + 20] ^= 0xaa;

      const response = await request(app)
        .post('/api/profiles/import')
        .field('passphrase', VALID_PASSPHRASE)
        .attach('file', corruptBuffer, { filename: 'corrupt.lmef.enc', contentType: 'application/octet-stream' });

      expect([400, 401]).toContain(response.status);
      expect(response.body).toHaveProperty('error');
    });
  });

  describe('Test 6: DB creation error → 500', () => {
    it('should return 500 when database creation fails', async () => {
      const dbError = new Error('Database connection failed');
      mockCreateProfile.mockRejectedValue(dbError);

      const payload = buildValidPayload();
      const archiveBuffer = encryptArchive(payload, VALID_PASSPHRASE);

      const response = await request(app)
        .post('/api/profiles/import')
        .field('passphrase', VALID_PASSPHRASE)
        .attach('file', archiveBuffer, { filename: 'profile.lmef.enc', contentType: 'application/octet-stream' });

      expect(response.status).toBe(500);
      expect(response.body).toHaveProperty('error', 'Import failed');
    });

    it('should not expose internal error details in 500 response', async () => {
      const dbError = new Error('Internal DB error with sensitive info');
      mockCreateProfile.mockRejectedValue(dbError);

      const payload = buildValidPayload();
      const archiveBuffer = encryptArchive(payload, VALID_PASSPHRASE);

      const response = await request(app)
        .post('/api/profiles/import')
        .field('passphrase', VALID_PASSPHRASE)
        .attach('file', archiveBuffer, { filename: 'profile.lmef.enc', contentType: 'application/octet-stream' });

      expect(response.status).toBe(500);
      expect(response.body.error).not.toContain('sensitive info');
      expect(response.body.error).toBe('Import failed');
    });
  });

  describe('Test 7: File size limit', () => {
    it('should reject files larger than 10 MB', async () => {
      // Create a buffer slightly over 10 MB
      const oversizedBuffer = Buffer.alloc(11 * 1024 * 1024, 0x41); // 11 MB of 'A'

      const response = await request(app)
        .post('/api/profiles/import')
        .field('passphrase', VALID_PASSPHRASE)
        .attach('file', oversizedBuffer, { filename: 'large.lmef.enc', contentType: 'application/octet-stream' });

      expect(response.status).toBe(400);
    });
  });

  describe('Test 8: LMEFArchiveError with non-BAD_TAG codes → 400', () => {
    it('should return 400 for BAD_MAGIC error code', async () => {
      // Buffer with wrong magic but correct structure otherwise
      const badMagicBuffer = Buffer.alloc(100);
      badMagicBuffer.write('XXXX', 0, 'ascii'); // Wrong magic
      badMagicBuffer.writeUInt16LE(1, 4); // Correct version

      const response = await request(app)
        .post('/api/profiles/import')
        .field('passphrase', VALID_PASSPHRASE)
        .attach('file', badMagicBuffer, { filename: 'badmagic.lmef.enc', contentType: 'application/octet-stream' });

      expect(response.status).toBe(400);
    });

    it('should return 400 for BAD_VERSION error code with correct LMEF magic', async () => {
      // Buffer with correct LMEF magic but wrong version
      const badVersionBuffer = Buffer.alloc(100);
      badVersionBuffer[0] = 0x4c; // L
      badVersionBuffer[1] = 0x4d; // M
      badVersionBuffer[2] = 0x45; // E
      badVersionBuffer[3] = 0x46; // F
      badVersionBuffer.writeUInt16LE(99, 4); // Version 99 - unsupported

      const response = await request(app)
        .post('/api/profiles/import')
        .field('passphrase', VALID_PASSPHRASE)
        .attach('file', badVersionBuffer, { filename: 'badversion.lmef.enc', contentType: 'application/octet-stream' });

      expect(response.status).toBe(400);
    });
  });

  describe('Test 9: Content-type and response format', () => {
    it('should return JSON content type on success', async () => {
      const payload = buildValidPayload();
      const archiveBuffer = encryptArchive(payload, VALID_PASSPHRASE);

      const response = await request(app)
        .post('/api/profiles/import')
        .field('passphrase', VALID_PASSPHRASE)
        .attach('file', archiveBuffer, { filename: 'profile.lmef.enc', contentType: 'application/octet-stream' });

      expect(response.status).toBe(201);
      expect(response.headers['content-type']).toMatch(/application\/json/);
    });

    it('should return JSON content type on error', async () => {
      const response = await request(app)
        .post('/api/profiles/import')
        .field('passphrase', VALID_PASSPHRASE);

      expect(response.status).toBe(400);
      expect(response.headers['content-type']).toMatch(/application\/json/);
    });
  });

  describe('Test 10: Passphrase security', () => {
    it('should handle passphrase with special characters', async () => {
      const specialPassphrase = 'p@$$w0rd!#%^&*()';
      const payload = buildValidPayload();
      const archiveBuffer = encryptArchive(payload, specialPassphrase);

      const response = await request(app)
        .post('/api/profiles/import')
        .field('passphrase', specialPassphrase)
        .attach('file', archiveBuffer, { filename: 'profile.lmef.enc', contentType: 'application/octet-stream' });

      expect(response.status).toBe(201);
    });

    it('should handle passphrase with unicode characters', async () => {
      const unicodePassphrase = 'pässwörд123!';
      const payload = buildValidPayload();
      const archiveBuffer = encryptArchive(payload, unicodePassphrase);

      const response = await request(app)
        .post('/api/profiles/import')
        .field('passphrase', unicodePassphrase)
        .attach('file', archiveBuffer, { filename: 'profile.lmef.enc', contentType: 'application/octet-stream' });

      expect(response.status).toBe(201);
    });

    it('should handle passphrase with maximum length', async () => {
      const longPassphrase = 'a'.repeat(1000);
      const payload = buildValidPayload();
      const archiveBuffer = encryptArchive(payload, longPassphrase);

      const response = await request(app)
        .post('/api/profiles/import')
        .field('passphrase', longPassphrase)
        .attach('file', archiveBuffer, { filename: 'profile.lmef.enc', contentType: 'application/octet-stream' });

      expect(response.status).toBe(201);
    });
  });
});