import { Request, Response, NextFunction } from 'express';
import { validateApiKey } from '../apiKeyService';

declare global {
  namespace Express {
    interface Request {
      apiKey: import('../types').ApiKey;
    }
  }
}

export async function authenticateApiKey(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  let rawKey: string | undefined;

  const authHeader = req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    rawKey = authHeader.substring(7).trim();
  }

  if (!rawKey) {
    const xApiKey = req.headers['x-api-key'];
    if (typeof xApiKey === 'string' && xApiKey.trim().length > 0) {
      rawKey = xApiKey.trim();
    }
  }

  if (!rawKey) {
    res.status(401).json({ error: 'Missing API key. Provide it via Authorization: Bearer <key> or x-api-key header.' });
    return;
  }

  const apiKey = await validateApiKey(rawKey);

  if (!apiKey) {
    res.status(401).json({ error: 'Invalid API key.' });
    return;
  }

  if (!apiKey.is_active) {
    res.status(403).json({ error: 'API key has been revoked.' });
    return;
  }

  if (apiKey.expires_at && new Date(apiKey.expires_at) < new Date()) {
    res.status(403).json({ error: 'API key has expired.' });
    return;
  }

  req.apiKey = apiKey;
  next();
}