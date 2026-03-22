import { Router } from 'express';
import registerRoutes from './routes/register';
import loginRoutes from './routes/login';
import refreshRoutes from './routes/refresh';
import logoutRoutes from './routes/logout';
import verifyEmailRoutes from './routes/verify-email';
import resetPasswordRoutes from './routes/reset-password';
import oauthRoutes from './routes/oauth';

const router = Router();

// Mount all auth routes
router.use('/register', registerRoutes);
router.use('/login', loginRoutes);
router.use('/refresh', refreshRoutes);
router.use('/logout', logoutRoutes);
router.use('/verify-email', verifyEmailRoutes);
router.use('/reset-password', resetPasswordRoutes);
router.use('/oauth', oauthRoutes);

export default router;