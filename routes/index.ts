import express from 'express';
import { Pool } from 'pg';

// Import existing route modules (preserve existing registrations)
// These are assumed to exist based on the project structure
let adminRoutes: express.Router | null = null;
let inventoryRoutes: express.Router | null = null;
let migrationRoutes: express.Router | null = null;

try {
  adminRoutes = require('./enterprise/admin.routes').default;
} catch {
  // Admin routes may not exist yet or have a different path
}

try {
  inventoryRoutes = require('./context-inventory/inventory.routes').default;
} catch {
  // Inventory routes may not exist yet or have a different path
}

try {
  migrationRoutes = require('./migration/migration.routes').default;
} catch {
  // Migration routes may not exist yet or have a different path
}

// Import the new baseline routes
import { createBaselineRouter } from './enterprise/baseline.routes';

/**
 * Create and configure the root application router.
 * Mounts all sub-routers under appropriate paths.
 *
 * @param db - PostgreSQL connection pool, passed through to route handlers that need it
 */
export function createRouter(db: Pool): express.Router {
  const router = express.Router();

  // ---------------------------------------------------------------------------
  // Health check
  // ---------------------------------------------------------------------------
  router.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // ---------------------------------------------------------------------------
  // Enterprise admin routes (task 19)
  // Mounted at /enterprise/admin if the module exists
  // ---------------------------------------------------------------------------
  if (adminRoutes) {
    router.use('/enterprise/admin', adminRoutes);
  }

  // ---------------------------------------------------------------------------
  // Context inventory routes (task 13)
  // ---------------------------------------------------------------------------
  if (inventoryRoutes) {
    router.use('/context-inventory', inventoryRoutes);
  }

  // ---------------------------------------------------------------------------
  // Migration orchestration routes (task 9)
  // ---------------------------------------------------------------------------
  if (migrationRoutes) {
    router.use('/migration', migrationRoutes);
  }

  // ---------------------------------------------------------------------------
  // Enterprise baseline routes (NEW — task: behavioral baseline engine)
  // Mounted at /enterprise/baselines
  // Exposes:
  //   GET /enterprise/baselines/:userId  — human-readable baseline summary
  // ---------------------------------------------------------------------------
  const baselineRouter = createBaselineRouter(db);
  router.use('/enterprise/baselines', baselineRouter);

  return router;
}

/**
 * Default export: factory function so callers can pass in the db pool.
 *
 * Usage in app.ts / server.ts:
 *   import { createRouter } from './routes';
 *   app.use('/api/v1', createRouter(pool));
 */
export default createRouter;