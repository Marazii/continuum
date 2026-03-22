import { Router, Request, Response } from 'express';
import { z, ZodIssue } from 'zod';
import { authenticateApiKey } from '../middleware/authenticateApiKey';
import { createRateLimiter } from '../middleware/rateLimiter';
import { createPublicProfile, getPublicProfile } from '../publicProfileService';
import { PublicApiContext, PublicProfileCreateInput } from '../types';

const router = Router();

router.use(authenticateApiKey);
router.use(createRateLimiter());

const PublicProfileCreateSchema = z.object({
  factual_profile: z.record(z.unknown()).optional(),
  reasoning_style: z.record(z.unknown()).optional(),
  communication_profile: z.record(z.unknown()).optional(),
  knowledge_graph: z.record(z.unknown()).optional(),
  emotional_fingerprint: z.record(z.unknown()).optional(),
  privacy_metadata: z.record(z.unknown()).optional(),
});

async function createPublicProfileHandler(req: Request, res: Response): Promise<void> {
  const parseResult = PublicProfileCreateSchema.safeParse(req.body);

  if (!parseResult.success) {
    res.status(422).json({
      error: 'Validation failed',
      details: parseResult.error.issues as ZodIssue[],
    });
    return;
  }

  const ctx: PublicApiContext = {
    apiKey: req.apiKey,
    userId: req.apiKey.user_id,
  };

  const input: PublicProfileCreateInput = parseResult.data;

  try {
    const profile = await createPublicProfile(ctx, input);
    res.status(201).json({ data: profile });
  } catch (err: unknown) {
    const error = err as Error & { statusCode?: number; status?: number };
    const status = error.statusCode ?? error.status ?? 500;
    res.status(status).json({ error: error.message ?? 'Internal server error' });
  }
}

async function getPublicProfileHandler(req: Request, res: Response): Promise<void> {
  const { id } = req.params;

  if (!id || typeof id !== 'string') {
    res.status(400).json({ error: 'Profile ID is required' });
    return;
  }

  const ctx: PublicApiContext = {
    apiKey: req.apiKey,
    userId: req.apiKey.user_id,
  };

  try {
    const profile = await getPublicProfile(ctx, id);
    res.status(200).json({ data: profile });
  } catch (err: unknown) {
    const error = err as Error & { statusCode?: number; status?: number; code?: string };
    const status = error.statusCode ?? error.status ?? 500;

    if (status === 404 || error.code === 'NOT_FOUND') {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }

    res.status(status).json({ error: error.message ?? 'Internal server error' });
  }
}

router.post('/', createPublicProfileHandler);
router.get('/:id', getPublicProfileHandler);

export default router;