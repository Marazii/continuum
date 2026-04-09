import 'dotenv/config';
import express, { Application, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { requireAuth } from './middleware/auth.middleware';

// ─── App Setup ─────────────────────────────────────────────────────────────────

const app: Application = express();

// CORS
const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS || 'http://localhost:3001')
  .split(',')
  .map((o) => o.trim());

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'ngrok-skip-browser-warning'],
  }),
);

app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ─── Auth Routes ──────────────────────────────────────────────────────────────

import authRouter from './services/auth/index';
import { AuthController } from './services/auth/controllers/AuthController';

app.use('/api/auth', authRouter);
app.get('/api/auth/me', requireAuth, AuthController.getMe);
console.log('[App] ✓ Auth routes mounted at /api/auth');

// ─── Extraction Routes (sync — no Redis needed) ─────────────────────────────

import syncExtractRouter from './api/extract-sync';
app.use('/api/extract', syncExtractRouter);
console.log('[App] ✓ Extraction routes mounted at /api/extract');

// ─── Model Connections ────────────────────────────────────────────────────────

import modelsRouter from './api/models';
app.use('/api/models', modelsRouter);
console.log('[App] ✓ Model connection routes mounted at /api/models');

// ─── Profile (user's own LMEF profile) ──────────────────────────────────────

import profileMeRouter from './api/profile-me';
app.use('/api/profile', profileMeRouter);
console.log('[App] ✓ Profile routes mounted at /api/profile');

// ─── Context Inventory ─────────────────────────────────────────────────────────

try {
  const { handleGetInventory } = require('./api/context/inventory');
  app.get('/api/context/inventory', requireAuth, handleGetInventory);
  console.log('[App] ✓ Context inventory route mounted at /api/context/inventory');
} catch (err: any) {
  console.warn('[App] ⚠ Could not mount context inventory:', err.message);
}

// ─── Relay/BridgeAI Routes ──────────────────────────────────────────────────────

try {
  const relayRouter = require('./api/relay').default;
  app.use('/api/relay', relayRouter);
  console.log('[App] ✓ Relay routes mounted at /api/relay');
} catch (err: any) {
  console.warn('[App] ⚠ Could not mount relay routes:', err.message);
}

// ─── Bridge API (automated API-key-based migration) ──────────────────────────

try {
  const bridgeRouter = require('./api/bridge').default;
  app.use('/api/bridge', bridgeRouter);
  console.log('[App] ✓ Bridge routes mounted at /api/bridge');
} catch (err: any) {
  console.warn('[App] ⚠ Could not mount bridge routes:', err.message);
}

// ─── Optional: Persona Routes ──────────────────────────────────────────────────

try {
  const personaRouter = require('./src/routes/personas/persona.router').default;
  app.use('/api/personas', personaRouter);
  console.log('[App] ✓ Persona routes mounted at /api/personas');
} catch (err: any) {
  console.warn('[App] ⚠ Could not mount persona routes:', err.message);
}

// ─── Optional: Profile Routes ──────────────────────────────────────────────────

try {
  const profileRouter = require('./services/lmef/src/routes/profileRoutes').default;
  app.use('/api/profiles', profileRouter);
  console.log('[App] ✓ Profile routes mounted at /api/profiles');
} catch (err: any) {
  console.warn('[App] ⚠ Could not mount profile routes:', err.message);
}

// ─── Sync Routes ─────────────────────────────────────────────────────────────

try {
  const syncRouter = require('./api/sync').default;
  app.use('/api/sync', syncRouter);
  console.log('[App] ✓ Sync routes mounted at /api/sync');
} catch (err: any) {
  console.warn('[App] ⚠ Could not mount sync routes:', err.message);
}

// ─── Context Edit Routes (standalone — no NestJS deps) ──────────────────────

try {
  const contextEditRouter = require('./api/context/edit').default;
  app.use('/api/context', contextEditRouter);
  console.log('[App] ✓ Context edit routes mounted at /api/context');
} catch (err: any) {
  console.warn('[App] ⚠ Could not mount context edit routes:', err.message);
}

// ─── Health check ─────────────────────────────────────────────────────────────

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'continuum', timestamp: new Date().toISOString() });
});

// ─── 404 handler ─────────────────────────────────────────────────────────────

app.use((_req: Request, res: Response) => {
  res.status(404).json({ message: 'Not found' });
});

// ─── Global error handler ─────────────────────────────────────────────────────

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[App] Unhandled error:', err);
  res.status(500).json({ message: 'Internal server error', error: err.message });
});

// ─── Start server ─────────────────────────────────────────────────────────────

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

app.listen(PORT, () => {
  console.log('');
  console.log(`[App] Continuum API listening on port ${PORT}`);
  console.log(`[App] Health: http://localhost:${PORT}/health`);
  console.log('');

  // Start hourly sync scheduler
  try {
    const { Pool } = require('pg');
    const { SyncEngine } = require('./services/sync/SyncEngine');
    const { startScheduler } = require('./services/sync/scheduler');
    const syncPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
    const syncEngine = new SyncEngine(syncPool);
    startScheduler(syncEngine);
    console.log('[App] ✓ Hourly sync scheduler started');
  } catch (err: any) {
    console.warn('[App] ⚠ Could not start sync scheduler:', err.message);
  }
});

export default app;
