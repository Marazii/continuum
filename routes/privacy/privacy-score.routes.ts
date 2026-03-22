import { Router, Request, Response } from 'express';
import { authMiddleware } from '../../services/auth/auth.middleware';
import { PrivacyScoreService } from '../../services/privacy/privacy-score.service';

const router = Router();
const privacyScoreService = new PrivacyScoreService();

// GET /api/privacy/score
router.get('/', authMiddleware, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?.id;

    if (!userId) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'User ID could not be extracted from token.',
      });
      return;
    }

    const result = await privacyScoreService.computeScore(userId);

    res.status(200).json({
      score: result.score,
      riskLevel: result.riskLevel,
      breakdown_by_category: result.breakdown_by_category,
      recommendations: result.recommendations,
      metadata: result.metadata,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'An unexpected error occurred.';
    console.error('[PrivacyScoreRoute] Error computing privacy score:', message);

    res.status(500).json({
      error: 'InternalServerError',
      message: 'Failed to compute privacy score. Please try again later.',
    });
  }
});

export default router;