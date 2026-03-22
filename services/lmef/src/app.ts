import express, { Application, Request, Response, NextFunction } from 'express';
import { AppError } from '@continuum/shared/src/errors';
import profileRoutes from './routes/profileRoutes';

export function createApp(): Application {
  const app = express();

  // Body parsing middleware
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Health check endpoint (unauthenticated)
  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok', service: 'lmef' });
  });

  // Mount profile routes under /api/profiles
  app.use('/api/profiles', profileRoutes);

  // 404 handler for unmatched routes
  app.use((_req: Request, _res: Response, next: NextFunction) => {
    next(new AppError('Route not found', 404));
  });

  // Global error handling middleware
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      return res.status(err.statusCode).json({ error: err.message });
    }

    // Handle unexpected errors
    console.error('Unhandled error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}