import { Router, Request, Response } from 'express';
import { encryptArchive, ArchivePayload, LMEFArchiveError } from '../../services/crypto/lmef-archive';
import { getProfileById } from '../../services/profiles/lmef-profile-service';
import { logAuditEvent } from '../../services/audit/audit-log';

export function registerExportRoute(router: Router): void {
  router.get('/:id/export', async (req: Request, res: Response): Promise<void> => {
    try {
      // Step 1: Validate passphrase query param
      const passphrase = req.query.passphrase as string | undefined;

      if (!passphrase || typeof passphrase !== 'string' || passphrase.length < 8) {
        res.status(400).json({
          error: 'passphrase query parameter is required and must be at least 8 characters',
        });
        return;
      }

      // Step 2: Extract profileId from route params
      const profileId = req.params.id;

      if (!profileId) {
        res.status(400).json({ error: 'Profile ID is required' });
        return;
      }

      // Step 3: Load profile via service
      let profile: Awaited<ReturnType<typeof getProfileById>>;
      try {
        profile = await getProfileById(profileId);
      } catch (err) {
        // Service may throw on not found or DB error
        const message = err instanceof Error ? err.message : String(err);
        if (message.toLowerCase().includes('not found') || message.toLowerCase().includes('no rows')) {
          res.status(404).json({ error: 'Profile not found' });
          return;
        }
        throw err;
      }

      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }

      // Step 4: Authorization — user may only export their own profile (or admin)
      const requestingUser = (req as any).user as { id: string; role?: string } | undefined;

      if (!requestingUser) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const isOwner = profile.user_id === requestingUser.id;
      const isAdmin = requestingUser.role === 'admin';

      if (!isOwner && !isAdmin) {
        res.status(403).json({ error: 'Forbidden: you do not have permission to export this profile' });
        return;
      }

      // Step 5: Build ArchivePayload
      const payload: ArchivePayload = {
        metadata: {
          lmef_version: '1.0',
          exported_at: new Date().toISOString(),
          profile_id: profile.id,
          user_id: profile.user_id,
          checksum: '', // will be filled inside encryptArchive
        },
        profile,
      };

      // Step 6: Encrypt archive
      const archiveBuffer = encryptArchive(payload, passphrase);

      // Step 7: Write to audit_log
      try {
        await logAuditEvent({
          action: 'profile_exported',
          user_id: requestingUser.id,
          resource_id: profile.id,
          resource_type: 'lmef_profile',
          metadata: {
            profile_id: profile.id,
            exported_at: payload.metadata.exported_at,
          },
        });
      } catch (auditErr) {
        // Audit log failure should not block the export — log to console
        console.error('[export] Failed to write audit log:', auditErr instanceof Error ? auditErr.message : auditErr);
      }

      // Step 8: Set response headers
      const filename = `lmef-profile-${profileId}.lmef.enc`;
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', archiveBuffer.length.toString());
      res.setHeader('X-LMEF-Format-Version', '1');

      // Step 9: Send binary response
      res.status(200).end(archiveBuffer);
    } catch (err) {
      if (err instanceof LMEFArchiveError) {
        console.error('[export] LMEFArchiveError during export:', err.code, err.message);
        res.status(500).json({ error: 'Export failed' });
        return;
      }

      console.error('[export] Unexpected error during profile export:', err instanceof Error ? err.message : err);
      res.status(500).json({ error: 'Export failed' });
    }
  });
}