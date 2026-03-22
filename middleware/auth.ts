// Bridge file — re-exports auth middleware under all alias names used by various route files
import { requireAuth, optionalAuth } from '../services/auth/middleware/requireAuth';

export { requireAuth, optionalAuth };

// Aliases used by different parts of the codebase
export const authenticateToken = requireAuth;
export const authenticate = requireAuth;
export const authMiddleware = requireAuth;
