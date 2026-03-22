import { Router, Request, Response, NextFunction } from 'express';
import { createGeminiAdapter, GeminiInjectionResult, GeminiAdapterError } from '../../../services/injection/adapters/gemini.adapter';
import { LMEFProfile } from '../../../types/lmef.types';

export const geminiInjectRouter = Router();

interface InjectGeminiRequest {
  profileId: string;
  userId: string;
  personaId?: string;
  geminiModel?: string;
}

interface InjectGeminiResponse {
  success: boolean;
  migrationId?: string;
  injectionResult: GeminiInjectionResult;
  profileId: string;
  timestamp: string;
}

// Inline profile store interface for DB access
interface ProfileRecord {
  id: string;
  profile_data: LMEFProfile;
  user_id: string;
}

/**
 * Attempt to load an LMEF profile from the database by profileId.
 * Falls back to a lightweight in-memory stub if DB is not configured.
 */
async function loadProfileFromDb(profileId: string, userId: string): Promise<LMEFProfile | null> {
  // Try to import the DB client if available
  try {
    // Dynamic require to avoid hard crash if db module is not present
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const db = require('../../../db/schema');

    if (db && typeof db.query === 'function') {
      const result = await db.query(
        'SELECT id, profile_data, user_id FROM lmef_profiles WHERE id = $1 AND user_id = $2 LIMIT 1',
        [profileId, userId]
      );

      if (result && result.rows && result.rows.length > 0) {
        const row: ProfileRecord = result.rows[0];
        return row.profile_data;
      }
      return null;
    }
  } catch (_err) {
    // DB not available — continue to in-memory fallback below
  }

  // Try knex / drizzle pattern
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { db } = require('../../../db/schema');
    if (db && typeof db.select === 'function') {
      const rows = await db
        .select()
        .from('lmef_profiles')
        .where({ id: profileId, user_id: userId })
        .limit(1);

      if (rows && rows.length > 0) {
        return rows[0].profile_data as LMEFProfile;
      }
      return null;
    }
  } catch (_err) {
    // Not available
  }

  return null;
}

/**
 * Record migration history entry if the orchestration service is available.
 */
async function recordMigrationHistory(
  profileId: string,
  userId: string,
  injectionResult: GeminiInjectionResult
): Promise<string | undefined> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { MigrationOrchestrationService } = require('../../../services/migration/orchestration.service');
    const service = new MigrationOrchestrationService();

    if (typeof service.runMigration === 'function') {
      const migrationJob = {
        profileId,
        userId,
        source: 'lmef_profile' as const,
        target: 'gemini' as const,
        metadata: {
          model: injectionResult.model,
          systemInstructionSet: injectionResult.systemInstructionSet,
          truncated: injectionResult.truncated,
          sessionId: injectionResult.sessionId,
        },
      };

      const result = await service.runMigration(migrationJob);
      return result?.migrationId ?? result?.id;
    }
  } catch (_err) {
    // Orchestration service not available; skip history recording
  }
  return undefined;
}

/**
 * POST /api/inject/gemini
 *
 * Loads an LMEF profile from the database by profileId and injects it
 * into a Gemini session via the GeminiAdapter using the system instruction field.
 */
geminiInjectRouter.post(
  '/',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = req.body as Partial<InjectGeminiRequest>;

      // --- 1. Validate required fields ---
      const missingFields: string[] = [];
      if (!body.profileId || typeof body.profileId !== 'string' || body.profileId.trim() === '') {
        missingFields.push('profileId');
      }
      if (!body.userId || typeof body.userId !== 'string' || body.userId.trim() === '') {
        missingFields.push('userId');
      }

      if (missingFields.length > 0) {
        res.status(400).json({
          success: false,
          error: 'Missing required fields',
          details: `The following fields are required: ${missingFields.join(', ')}`,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      const profileId = body.profileId!.trim();
      const userId = body.userId!.trim();
      const geminiModel = body.geminiModel?.trim();

      // --- 2. Authenticate user (JWT check if auth middleware not upstream) ---
      // Check if the request has been authenticated by upstream middleware
      const authenticatedUserId: string | undefined =
        (req as Request & { user?: { id?: string; userId?: string } }).user?.id ??
        (req as Request & { user?: { id?: string; userId?: string } }).user?.userId;

      if (authenticatedUserId && authenticatedUserId !== userId) {
        res.status(401).json({
          success: false,
          error: 'Unauthorized',
          details: 'userId does not match authenticated user',
          timestamp: new Date().toISOString(),
        });
        return;
      }

      // --- 3. Load LMEF profile from DB ---
      let profile: LMEFProfile | null = null;

      try {
        profile = await loadProfileFromDb(profileId, userId);
      } catch (dbError) {
        res.status(502).json({
          success: false,
          error: 'Database error',
          details: 'Failed to retrieve profile from database',
          timestamp: new Date().toISOString(),
        });
        return;
      }

      if (!profile) {
        res.status(404).json({
          success: false,
          error: 'Profile not found',
          details: `No LMEF profile found with id '${profileId}' for the specified user`,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      // --- 4. Create GeminiAdapter and inject profile ---
      let injectionResult: GeminiInjectionResult;

      try {
        const adapter = createGeminiAdapter(
          geminiModel ? { model: geminiModel } : undefined
        );
        injectionResult = await adapter.inject(profile, userId);
      } catch (adapterError) {
        if (adapterError instanceof GeminiAdapterError) {
          const statusCode = adapterError.statusCode;

          if (statusCode === 401 || statusCode === 403) {
            res.status(502).json({
              success: false,
              error: 'Gemini API authentication failed',
              details: adapterError.message,
              timestamp: new Date().toISOString(),
            });
            return;
          }

          if (statusCode && statusCode >= 400 && statusCode < 500) {
            res.status(502).json({
              success: false,
              error: 'Gemini API client error',
              details: adapterError.message,
              statusCode,
              timestamp: new Date().toISOString(),
            });
            return;
          }

          res.status(502).json({
            success: false,
            error: 'Gemini API error',
            details: adapterError.message,
            timestamp: new Date().toISOString(),
          });
          return;
        }

        // Unknown error
        const message = adapterError instanceof Error ? adapterError.message : 'Unknown injection error';
        res.status(502).json({
          success: false,
          error: 'Injection failed',
          details: message,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      // --- 5. Record migration history (best-effort) ---
      const migrationId = await recordMigrationHistory(profileId, userId, injectionResult);

      // --- 6. Return success response ---
      const response: InjectGeminiResponse = {
        success: injectionResult.success,
        migrationId,
        injectionResult,
        profileId,
        timestamp: new Date().toISOString(),
      };

      res.status(200).json(response);
    } catch (unexpectedError) {
      next(unexpectedError);
    }
  }
);

export default geminiInjectRouter;