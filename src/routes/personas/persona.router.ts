import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.middleware';
import * as PersonaController from './persona.controller';

const router = Router();

// All routes require JWT auth
router.use(requireAuth);

router.post('/',           PersonaController.createPersona);
router.get('/',            PersonaController.listPersonas);
router.get('/active',      PersonaController.getActivePersona);
router.get('/:id',         PersonaController.getPersona);
router.put('/:id',         PersonaController.updatePersona);
router.delete('/:id',      PersonaController.deletePersona);
router.post('/:id/switch', PersonaController.switchPersona);

export default router;