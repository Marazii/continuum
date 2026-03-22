import { Router } from 'express';
import { registerExportRoute } from './export';
import { registerImportRoute } from './import';

const router = Router();

registerExportRoute(router);
registerImportRoute(router);

export default router;