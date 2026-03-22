import { Router } from 'express';
import { RouterController } from '../controllers/router.controller';
import { authMiddleware } from '../middleware/auth';

const router = Router();
const routerController = new RouterController();

/**
 * POST /api/router/suggest
 * Analyzes a task description and returns ranked model recommendations
 * based on the user's connected models and LMEF profile.
 *
 * Authentication: Required (JWT via authMiddleware)
 *
 * Request body: RouterSuggestRequest
 *   - task_description: string (required, 1–2000 chars)
 *   - persona_id?: string (optional)
 *   - top_k?: number (optional, default 3, max 10)
 *
 * Response: RouterSuggestResponse
 */
router.post(
  '/suggest',
  authMiddleware,
  routerController.suggest.bind(routerController)
);

export default router;