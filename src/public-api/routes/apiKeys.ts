import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { authenticateJWT } from '../../auth/middleware/authenticate';
import { createApiKey, listApiKeys, revokeApiKey } from '../apiKeyService';

const router = Router();

router.use(authenticateJWT);

const CreateApiKeySchema = z.object({
  name: z.string().min(1).max(255),
  tier: z.enum(['free', 'pro', 'enterprise']).optional(),
  scopes: z.array(z.string()).optional(),
  expires_at: z
    .string()
    .refine((val) => !isNaN(Date.parse(val)), { message: 'expires_at must be a valid ISO date string' })
    .optional(),
});

// POST /api/v1/developer/api-keys — create a new API key
router.post('/', async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).user?.id;
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const parseResult = CreateApiKeySchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(422).json({
      error: 'Validation failed',
      details: parseResult.error.issues,
    });
    return;
  }

  try {
    const created = await createApiKey(userId, parseResult.data);
    res.status(201).json(created);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    res.status(500).json({ error: message });
  }
});

// GET /api/v1/developer/api-keys — list all API keys for the authenticated user
router.get('/', async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).user?.id;
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  try {
    const keys = await listApiKeys(userId);
    res.status(200).json({ data: keys });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    res.status(500).json({ error: message });
  }
});

// DELETE /api/v1/developer/api-keys/:id — revoke an API key
router.delete('/:id', async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).user?.id;
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const { id } = req.params;

  try {
    await revokeApiKey(userId, id);
    res.status(204).send();
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'API key not found or not owned by user') {
      res.status(404).json({ error: 'API key not found' });
      return;
    }
    const message = err instanceof Error ? err.message : 'Internal server error';
    res.status(500).json({ error: message });
  }
});

export default router;