import { Router } from 'express';
import { authMiddleware } from '../../middleware/auth';
import {
  editContextElement,
  deleteContextElement,
  redactContextElement,
} from './editController';

const router = Router();

router.use(authMiddleware);

router.put('/:elementId', editContextElement);
router.delete('/:elementId', deleteContextElement);
router.post('/:elementId/redact', redactContextElement);

export default router;