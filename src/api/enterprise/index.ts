import { Router } from 'express';
import { authenticateJWT } from '../../middleware/auth';
import { requireRole } from '../../middleware/requireRole';
import siemRouter from './siem.router';

const router = Router();

// Apply enterprise admin authentication and role guard to all enterprise routes
router.use(authenticateJWT);
router.use(requireRole('enterprise_admin'));

// Mount SIEM integration router
router.use('/siem', siemRouter);

export default router;