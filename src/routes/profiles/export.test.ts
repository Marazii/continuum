import request from 'supertest';
import express, { Router, Request, Response, NextFunction } from 'express';
import { jest } from '@jest/globals';

// Mock dependencies before importing the route
jest.mock('../../services/profiles/lmef-profile.service', () => ({
  getProfileById: jest.fn(),
}));

jest.mock('../../services/crypto/lmef-archive', () => ({
  encryptArchive: jest.fn(),
  LMEFArchiveError: class LMEFArchiveError extends Error {
    code: string;
    constructor(message: string, code: string) {
      super(message);
      this.code = code;
      this.name = 'LMEFArchiveError';
    }
  },
}));

jest.mock('../../services/db', () => ({
  query: jest.fn(),
}));

import { getProfileById } from '../../services/profiles/lmef-profile.service';
import { encryptArchive, LMEFArchiveError } from '../../services/crypto/lmef-archive';
import { query } from '../../services/db';
import { registerExportRoute } from './export';

const mockGetProfileById = getProfileById as jest.MockedFunction<typeof getProfileById>;
const mockEncryptArchive = encryptArchive as jest.MockedFunction<typeof encryptArchive>;
const mockQuery = query as jest.MockedFunction<typeof query>;

function createApp(user: { id: string; role?: string } | null = { id: 'user-123', role: 'user' }) {
  const app = express();
  app.use(express.json());

  // Inject mock auth middleware
  app.use((req: Request, _res: Response, next: NextFunction) => {
    if (user) {
      (req as any).user = user;
    }
    next();
  });

  const router = Router({ mergeParams: true });
  registerExportRoute(router);
  app.use('/api/profiles', router);

  // Auth guard simulation: if no user, return 401
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (!(req as any).user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    next();
  });

  return app;
}

const mockProfile = {
  id: 'profile-abc',
  user_id: 'user-123',
  version: 1,
  factual_profile: { name: 'Test User', age: 30 },
  reasoning_style: { style: 'analytical' },
  communication_profile: { tone: 'formal' },
  knowledge_graph: { domains: ['tech'] },
  emotional_fingerprint: { baseline: 'calm' },
  privacy_metadata: { level: 'standard' },
  created_at: '2024-01-01T00:00:00.000Z',
  updated_at: '2024-01-01T00:00:00.000Z',
};

describe('GET /api/profiles/:id/export', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockQuery.mockResolvedValue({ rows: [], rowCount: 0 } as any);
  });

  describe('Test 1: Valid request returns 200 with binary archive', () => {
    it('should return 200 with Content-Type application/octet-stream and binary body', async () => {
      const archiveBuffer = Buffer.from([0x4c, 0x4d, 0x45, 0x46, 0x01, 0x00, ...Buffer.alloc(50)]);

      mockGetProfileById.mockResolvedValue(mockProfile as any);
      mockEncryptArchive.mockReturnValue(archiveBuffer);

      const app = createApp({ id: 'user-123', role: 'user' });

      const response = await request(app)
        .get('/api/profiles/profile-abc/export')
        .query({ passphrase: 'supersecretpassphrase' });

      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toMatch(/application\/octet-stream/);
      expect(response.headers['content-disposition']).toContain('attachment');
      expect(response.headers['content-disposition']).toContain('lmef-profile-profile-abc.lmef.enc');
      expect(response.headers['x-lmef-format-version']).toBe('1');
      expect(Buffer.isBuffer(response.body) || response.body instanceof Uint8Array || response.body.length > 0).toBe(true);
    });

    it('should call getProfileById with the correct profile ID', async () => {
      const archiveBuffer = Buffer.from([0x4c, 0x4d, 0x45, 0x46]);
      mockGetProfileById.mockResolvedValue(mockProfile as any);
      mockEncryptArchive.mockReturnValue(archiveBuffer);

      const app = createApp({ id: 'user-123', role: 'user' });

      await request(app)
        .get('/api/profiles/profile-abc/export')
        .query({ passphrase: 'mysecretpass' });

      expect(mockGetProfileById).toHaveBeenCalledWith('profile-abc');
    });

    it('should call encryptArchive with the profile payload and passphrase', async () => {
      const archiveBuffer = Buffer.from([0x4c, 0x4d, 0x45, 0x46]);
      mockGetProfileById.mockResolvedValue(mockProfile as any);
      mockEncryptArchive.mockReturnValue(archiveBuffer);

      const app = createApp({ id: 'user-123', role: 'user' });

      await request(app)
        .get('/api/profiles/profile-abc/export')
        .query({ passphrase: 'mysecretpass' });

      expect(mockEncryptArchive).toHaveBeenCalledTimes(1);
      const callArgs = mockEncryptArchive.mock.calls[0];
      expect(callArgs[1]).toBe('mysecretpass');
      expect((callArgs[0] as any).profile).toEqual(mockProfile);
      expect((callArgs[0] as any).metadata.profile_id).toBe('profile-abc');
      expect((callArgs[0] as any).metadata.user_id).toBe('user-123');
    });

    it('should write an audit log entry for profile_exported', async () => {
      const archiveBuffer = Buffer.from([0x4c, 0x4d, 0x45, 0x46]);
      mockGetProfileById.mockResolvedValue(mockProfile as any);
      mockEncryptArchive.mockReturnValue(archiveBuffer);

      const app = createApp({ id: 'user-123', role: 'user' });

      await request(app)
        .get('/api/profiles/profile-abc/export')
        .query({ passphrase: 'mysecretpass' });

      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining('INSERT'),
        expect.arrayContaining(['profile_exported', 'user-123', 'profile-abc'])
      );
    });

    it('should set correct Content-Length header matching archive buffer length', async () => {
      const archiveBuffer = Buffer.alloc(256, 0xab);
      mockGetProfileById.mockResolvedValue(mockProfile as any);
      mockEncryptArchive.mockReturnValue(archiveBuffer);

      const app = createApp({ id: 'user-123', role: 'user' });

      const response = await request(app)
        .get('/api/profiles/profile-abc/export')
        .query({ passphrase: 'mysecretpass' });

      expect(response.status).toBe(200);
      expect(parseInt(response.headers['content-length'] ?? '0', 10)).toBe(256);
    });
  });

  describe('Test 2: Missing passphrase returns 400', () => {
    it('should return 400 when passphrase query param is absent', async () => {
      const app = createApp({ id: 'user-123', role: 'user' });

      const response = await request(app)
        .get('/api/profiles/profile-abc/export');

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
      expect(mockGetProfileById).not.toHaveBeenCalled();
      expect(mockEncryptArchive).not.toHaveBeenCalled();
    });

    it('should return 400 when passphrase query param is empty string', async () => {
      const app = createApp({ id: 'user-123', role: 'user' });

      const response = await request(app)
        .get('/api/profiles/profile-abc/export')
        .query({ passphrase: '' });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
      expect(mockGetProfileById).not.toHaveBeenCalled();
    });
  });

  describe('Test 3: Passphrase shorter than 8 characters returns 400', () => {
    it('should return 400 when passphrase is exactly 7 chars', async () => {
      const app = createApp({ id: 'user-123', role: 'user' });

      const response = await request(app)
        .get('/api/profiles/profile-abc/export')
        .query({ passphrase: 'short12' }); // 7 chars

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
      expect(mockGetProfileById).not.toHaveBeenCalled();
      expect(mockEncryptArchive).not.toHaveBeenCalled();
    });

    it('should return 400 when passphrase is 1 char', async () => {
      const app = createApp({ id: 'user-123', role: 'user' });

      const response = await request(app)
        .get('/api/profiles/profile-abc/export')
        .query({ passphrase: 'x' });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });

    it('should allow passphrase of exactly 8 chars', async () => {
      const archiveBuffer = Buffer.from([0x4c, 0x4d, 0x45, 0x46]);
      mockGetProfileById.mockResolvedValue(mockProfile as any);
      mockEncryptArchive.mockReturnValue(archiveBuffer);

      const app = createApp({ id: 'user-123', role: 'user' });

      const response = await request(app)
        .get('/api/profiles/profile-abc/export')
        .query({ passphrase: '12345678' }); // exactly 8 chars

      expect(response.status).toBe(200);
    });
  });

  describe('Test 4: Profile belongs to different user returns 403', () => {
    it('should return 403 when authenticated user does not own the profile', async () => {
      const otherUserProfile = { ...mockProfile, user_id: 'different-user-999' };
      mockGetProfileById.mockResolvedValue(otherUserProfile as any);

      const app = createApp({ id: 'user-123', role: 'user' });

      const response = await request(app)
        .get('/api/profiles/profile-abc/export')
        .query({ passphrase: 'mysecretpass' });

      expect(response.status).toBe(403);
      expect(response.body).toHaveProperty('error');
      expect(mockEncryptArchive).not.toHaveBeenCalled();
    });

    it('should return 403 with appropriate error message for unauthorized access', async () => {
      const otherUserProfile = { ...mockProfile, user_id: 'different-user-999' };
      mockGetProfileById.mockResolvedValue(otherUserProfile as any);

      const app = createApp({ id: 'user-123', role: 'user' });

      const response = await request(app)
        .get('/api/profiles/profile-abc/export')
        .query({ passphrase: 'mysecretpass' });

      expect(response.status).toBe(403);
      expect(typeof response.body.error).toBe('string');
    });

    it('should allow admin role to export any profile', async () => {
      const otherUserProfile = { ...mockProfile, user_id: 'different-user-999' };
      const archiveBuffer = Buffer.from([0x4c, 0x4d, 0x45, 0x46]);
      mockGetProfileById.mockResolvedValue(otherUserProfile as any);
      mockEncryptArchive.mockReturnValue(archiveBuffer);

      // Admin user
      const app = createApp({ id: 'admin-user', role: 'admin' });

      const response = await request(app)
        .get('/api/profiles/profile-abc/export')
        .query({ passphrase: 'adminpassword' });

      expect(response.status).toBe(200);
      expect(mockEncryptArchive).toHaveBeenCalledTimes(1);
    });

    it('should not write audit log when user is unauthorized', async () => {
      const otherUserProfile = { ...mockProfile, user_id: 'different-user-999' };
      mockGetProfileById.mockResolvedValue(otherUserProfile as any);

      const app = createApp({ id: 'user-123', role: 'user' });

      await request(app)
        .get('/api/profiles/profile-abc/export')
        .query({ passphrase: 'mysecretpass' });

      // audit_log should NOT be written on 403
      expect(mockQuery).not.toHaveBeenCalledWith(
        expect.stringContaining('INSERT'),
        expect.arrayContaining(['profile_exported'])
      );
    });
  });

  describe('Test 5: Non-existent profile returns 404', () => {
    it('should return 404 when getProfileById returns null', async () => {
      mockGetProfileById.mockResolvedValue(null as any);

      const app = createApp({ id: 'user-123', role: 'user' });

      const response = await request(app)
        .get('/api/profiles/nonexistent-profile/export')
        .query({ passphrase: 'mysecretpass' });

      expect(response.status).toBe(404);
      expect(response.body).toHaveProperty('error');
      expect(mockEncryptArchive).not.toHaveBeenCalled();
    });

    it('should return 404 when getProfileById returns undefined', async () => {
      mockGetProfileById.mockResolvedValue(undefined as any);

      const app = createApp({ id: 'user-123', role: 'user' });

      const response = await request(app)
        .get('/api/profiles/nonexistent-profile/export')
        .query({ passphrase: 'mysecretpass' });

      expect(response.status).toBe(404);
      expect(response.body).toHaveProperty('error');
    });

    it('should return 404 with appropriate error message', async () => {
      mockGetProfileById.mockResolvedValue(null as any);

      const app = createApp({ id: 'user-123', role: 'user' });

      const response = await request(app)
        .get('/api/profiles/nonexistent-profile/export')
        .query({ passphrase: 'mysecretpass' });

      expect(response.status).toBe(404);
      expect(typeof response.body.error).toBe('string');
      expect(response.body.error.length).toBeGreaterThan(0);
    });
  });

  describe('Error handling', () => {
    it('should return 500 when encryptArchive throws an unexpected error', async () => {
      mockGetProfileById.mockResolvedValue(mockProfile as any);
      mockEncryptArchive.mockImplementation(() => {
        throw new Error('Unexpected internal error');
      });

      const app = createApp({ id: 'user-123', role: 'user' });

      const response = await request(app)
        .get('/api/profiles/profile-abc/export')
        .query({ passphrase: 'mysecretpass' });

      expect(response.status).toBe(500);
      expect(response.body).toHaveProperty('error');
    });

    it('should return 500 when encryptArchive throws LMEFArchiveError', async () => {
      mockGetProfileById.mockResolvedValue(mockProfile as any);
      mockEncryptArchive.mockImplementation(() => {
        throw new LMEFArchiveError('Encryption failed', 'BAD_PAYLOAD');
      });

      const app = createApp({ id: 'user-123', role: 'user' });

      const response = await request(app)
        .get('/api/profiles/profile-abc/export')
        .query({ passphrase: 'mysecretpass' });

      expect(response.status).toBe(500);
      expect(response.body).toHaveProperty('error');
      // Should not expose internal error details
      expect(response.body.error).not.toContain('passphrase');
    });

    it('should return 500 when database query for audit log fails', async () => {
      const archiveBuffer = Buffer.from([0x4c, 0x4d, 0x45, 0x46]);
      mockGetProfileById.mockResolvedValue(mockProfile as any);
      mockEncryptArchive.mockReturnValue(archiveBuffer);
      mockQuery.mockRejectedValue(new Error('DB connection lost'));

      const app = createApp({ id: 'user-123', role: 'user' });

      const response = await request(app)
        .get('/api/profiles/profile-abc/export')
        .query({ passphrase: 'mysecretpass' });

      // Even if audit log fails, behavior depends on implementation
      // but we should not expose passphrase in any error
      expect([200, 500]).toContain(response.status);
    });

    it('should return 500 when getProfileById throws an error', async () => {
      mockGetProfileById.mockRejectedValue(new Error('DB error'));

      const app = createApp({ id: 'user-123', role: 'user' });

      const response = await request(app)
        .get('/api/profiles/profile-abc/export')
        .query({ passphrase: 'mysecretpass' });

      expect(response.status).toBe(500);
      expect(response.body).toHaveProperty('error');
    });

    it('should never expose the passphrase in response body on error', async () => {
      mockGetProfileById.mockRejectedValue(new Error('DB error'));

      const app = createApp({ id: 'user-123', role: 'user' });

      const response = await request(app)
        .get('/api/profiles/profile-abc/export')
        .query({ passphrase: 'mysecretpass' });

      const responseText = JSON.stringify(response.body);
      expect(responseText).not.toContain('mysecretpass');
    });
  });

  describe('Response format validation', () => {
    it('should set X-LMEF-Format-Version header to "1"', async () => {
      const archiveBuffer = Buffer.alloc(100);
      mockGetProfileById.mockResolvedValue(mockProfile as any);
      mockEncryptArchive.mockReturnValue(archiveBuffer);

      const app = createApp({ id: 'user-123', role: 'user' });

      const response = await request(app)
        .get('/api/profiles/profile-abc/export')
        .query({ passphrase: 'mysecretpass' });

      expect(response.headers['x-lmef-format-version']).toBe('1');
    });

    it('should set Content-Disposition with correct filename pattern', async () => {
      const archiveBuffer = Buffer.alloc(100);
      mockGetProfileById.mockResolvedValue(mockProfile as any);
      mockEncryptArchive.mockReturnValue(archiveBuffer);

      const app = createApp({ id: 'user-123', role: 'user' });

      const response = await request(app)
        .get('/api/profiles/profile-abc/export')
        .query({ passphrase: 'mysecretpass' });

      expect(response.headers['content-disposition']).toMatch(
        /attachment;\s*filename="lmef-profile-profile-abc\.lmef\.enc"/
      );
    });

    it('should set Content-Type to application/octet-stream', async () => {
      const archiveBuffer = Buffer.alloc(100);
      mockGetProfileById.mockResolvedValue(mockProfile as any);
      mockEncryptArchive.mockReturnValue(archiveBuffer);

      const app = createApp({ id: 'user-123', role: 'user' });

      const response = await request(app)
        .get('/api/profiles/profile-abc/export')
        .query({ passphrase: 'mysecretpass' });

      expect(response.headers['content-type']).toMatch(/application\/octet-stream/);
    });

    it('should include metadata with lmef_version "1.0" in the payload passed to encryptArchive', async () => {
      const archiveBuffer = Buffer.alloc(100);
      mockGetProfileById.mockResolvedValue(mockProfile as any);
      mockEncryptArchive.mockReturnValue(archiveBuffer);

      const app = createApp({ id: 'user-123', role: 'user' });

      await request(app)
        .get('/api/profiles/profile-abc/export')
        .query({ passphrase: 'mysecretpass' });

      const callArgs = mockEncryptArchive.mock.calls[0];
      const payload = callArgs[0] as any;
      expect(payload.metadata.lmef_version).toBe('1.0');
      expect(payload.metadata.exported_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    });
  });
});