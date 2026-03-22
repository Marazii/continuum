import { Request, Response, NextFunction } from 'express';
import * as service from './inventoryService';

/**
 * GET /api/context/inventory
 * Query params: profile_id (required)
 * Headers: Authorization: Bearer <jwt>
 *
 * Returns a flat annotated inventory of all LMEF context elements for the
 * given profile, grouped with a per-dimension summary.
 */
export async function getInventory(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { profile_id } = req.query;

    if (!profile_id || typeof profile_id !== 'string' || profile_id.trim() === '') {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Query parameter "profile_id" is required and must be a non-empty string.',
      });
      return;
    }

    // The authenticated user ID is attached by the JWT middleware
    const userId = (req as any).user?.id ?? (req as any).userId;

    if (!userId) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required.',
      });
      return;
    }

    const inventory = await service.getProfileInventory(profile_id.trim(), userId);

    res.status(200).json(inventory);
  } catch (err: any) {
    if (err?.statusCode === 404 || err?.status === 404 || err?.message?.includes('not found')) {
      res.status(404).json({
        error: 'Not Found',
        message: err.message ?? 'Profile not found or you do not have access to it.',
      });
      return;
    }

    if (err?.statusCode === 403 || err?.status === 403) {
      res.status(403).json({
        error: 'Forbidden',
        message: err.message ?? 'You do not have permission to access this profile.',
      });
      return;
    }

    next(err);
  }
}

/**
 * GET /api/context/inventory/:elementId/source
 * Route param: elementId (UUID of the context element)
 * Headers: Authorization: Bearer <jwt>
 *
 * Resolves source attribution for a single context element, returning the
 * originating conversation excerpt if available.
 */
export async function getElementSource(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { elementId } = req.params;

    if (!elementId || typeof elementId !== 'string' || elementId.trim() === '') {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Route parameter "elementId" is required and must be a non-empty string.',
      });
      return;
    }

    // Basic UUID format validation
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(elementId.trim())) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Route parameter "elementId" must be a valid UUID.',
      });
      return;
    }

    // The authenticated user ID is attached by the JWT middleware
    const userId = (req as any).user?.id ?? (req as any).userId;

    if (!userId) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required.',
      });
      return;
    }

    const attribution = await service.getElementAttribution(elementId.trim(), userId);

    res.status(200).json(attribution);
  } catch (err: any) {
    if (err?.statusCode === 404 || err?.status === 404 || err?.message?.includes('not found')) {
      res.status(404).json({
        error: 'Not Found',
        message: err.message ?? 'Context element not found or you do not have access to it.',
      });
      return;
    }

    if (err?.statusCode === 403 || err?.status === 403) {
      res.status(403).json({
        error: 'Forbidden',
        message: err.message ?? 'You do not have permission to access this element.',
      });
      return;
    }

    next(err);
  }
}