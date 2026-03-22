import { Router } from 'express';
import { authenticate } from '../auth/middleware';
import { getInventory, getElementSource } from './inventoryController';

const router = Router();

/**
 * GET /api/context/inventory
 * Query params: profile_id (required)
 * Returns flat annotated inventory of all LMEF context elements for a profile.
 */
router.get('/inventory', authenticate, getInventory);

/**
 * GET /api/context/inventory/:elementId/source
 * Returns source attribution for a single context element.
 */
router.get('/inventory/:elementId/source', authenticate, getElementSource);

export default router;