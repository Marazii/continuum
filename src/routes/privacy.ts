import { Router, Request, Response } from 'express';
import { authMiddleware } from '../middleware/auth';
import { buildTimeline } from '../services/timelineService';
import { TimelineResponse } from '../types/timeline';

const router = Router();

router.get('/timeline', authMiddleware, getTimeline);

async function getTimeline(req: Request, res: Response): Promise<void> {
  try {
    const userId = (req as Request & { user: { id: string } }).user.id;

    const entries = await buildTimeline(userId);

    const response: TimelineResponse = {
      entries,
      total: entries.length,
      user_id: userId,
    };

    res.status(200).json(response);
  } catch (error) {
    console.error('[privacy/timeline] Error retrieving privacy timeline:', error);
    res.status(500).json({ error: 'Failed to retrieve privacy timeline' });
  }
}

export default router;