import { Router } from 'express';
import { authenticate } from '../../../auth/src/middleware/authenticate';
import {
  createProfileHandler,
  getProfileHandler,
  updateProfileHandler,
  deleteProfileHandler,
  getProfileVersionsHandler,
} from '../controllers/profileController';

const router = Router();

// All profile routes require JWT authentication
router.use(authenticate);

router.post('/', createProfileHandler);
router.get('/:id', getProfileHandler);
router.put('/:id', updateProfileHandler);
router.delete('/:id', deleteProfileHandler);
router.get('/:id/versions', getProfileVersionsHandler);

export default router;