import { Router, Request, Response } from 'express';
import multer from 'multer';
import { decryptArchive, LMEFArchiveError } from '../../services/crypto/lmef-archive';
import { createProfile } from '../../services/profiles/lmef-profile-service';
import { logAuditEvent } from '../../services/audit/audit-log-service';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB
  },
});

export function registerImportRoute(router: Router): void {
  router.post(
    '/import',
    (req: Request, res: Response, next: Function) => {
      upload.single('file')(req, res, (err: any) => {
        if (err) {
          if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ error: 'File too large. Maximum size is 10 MB.' });
          }
          return res.status(400).json({ error: 'File upload error', details: err.message });
        }
        next();
      });
    },
    async (req: Request, res: Response): Promise<void> => {
      try {
        // Validate passphrase field
        const passphrase = req.body?.passphrase;
        if (!passphrase || typeof passphrase !== 'string') {
          res.status(400).json({ error: 'passphrase field is required' });
          return;
        }
        if (passphrase.length < 8) {
          res.status(400).json({ error: 'passphrase must be at least 8 characters' });
          return;
        }

        // Validate file uploaded
        const file = (req as any).file as Express.Multer.File | undefined;
        if (!file || !file.buffer) {
          res.status(400).json({ error: 'file field is required' });
          return;
        }

        // Decrypt the archive
        let payload;
        try {
          payload = decryptArchive(file.buffer, passphrase);
        } catch (err) {
          if (err instanceof LMEFArchiveError) {
            if (err.code === 'BAD_TAG') {
              res.status(401).json({ error: 'Invalid passphrase or corrupt archive' });
              return;
            }
            res.status(400).json({ error: err.message });
            return;
          }
          throw err;
        }

        // Extract profile data, stripping fields that must not be carried over
        const sourceProfile = payload.profile;
        const sourceProfileId = payload.metadata.profile_id;

        const {
          id: _id,
          user_id: _userId,
          created_at: _createdAt,
          updated_at: _updatedAt,
          ...profileData
        } = sourceProfile as any;

        // Assign authenticated user as the owner
        const authenticatedUserId = (req as any).user?.id;
        if (!authenticatedUserId) {
          res.status(401).json({ error: 'Authentication required' });
          return;
        }

        const newProfileData = {
          ...profileData,
          user_id: authenticatedUserId,
        };

        // Create the new profile
        let newProfile;
        try {
          newProfile = await createProfile(newProfileData);
        } catch (dbErr) {
          console.error('[import] DB error creating profile:', dbErr);
          res.status(500).json({ error: 'Import failed' });
          return;
        }

        // Write audit log
        try {
          await logAuditEvent({
            action: 'profile_imported',
            user_id: authenticatedUserId,
            metadata: {
              source_profile_id: sourceProfileId,
              new_profile_id: newProfile.id,
            },
          });
        } catch (auditErr) {
          // Non-fatal: log but don't fail the request
          console.error('[import] Audit log error:', auditErr);
        }

        res.status(201).json({
          profile_id: newProfile.id,
          message: 'Profile imported successfully',
        });
      } catch (err) {
        console.error('[import] Unexpected error:', err);
        res.status(500).json({ error: 'Import failed' });
      }
    }
  );
}