// Bridge file — re-exports the canonical auth middleware from services/auth
// so that app.ts and other root-level files can import from './middleware/auth.middleware'
export { requireAuth, optionalAuth, requireTier } from '../services/auth/middleware/requireAuth';
