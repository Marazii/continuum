import { Router } from 'express';
import { getMigrationDiff } from '../controllers/migrationDiffController';
import { authenticate } from '../middleware/auth';

const router = Router();

/**
 * GET /api/migrations/diff
 * Compare two LMEF profiles and return a structured diff object.
 * Requires JWT authentication.
 */
router.get('/diff', authenticate, getMigrationDiff);

export default router;