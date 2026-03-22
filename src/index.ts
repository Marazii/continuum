import express, { Application } from 'express';
import { pool } from './db/client';
import { backupRunner } from './services/enterprise/backup.runner';

const app: Application = express();
const PORT = process.env.PORT || 3000;

async function bootstrap(): Promise<void> {
  try {
    // Verify database connection
    const client = await pool.connect();
    client.release();
    console.log('[bootstrap] Database connection established');

    // Start the backup runner after DB is ready
    backupRunner.start();
    console.log('[bootstrap] Backup runner started');

    // Start HTTP server
    app.listen(PORT, () => {
      console.log(`[bootstrap] Server listening on port ${PORT}`);
    });
  } catch (err) {
    console.error('[bootstrap] Failed to start application:', err);
    process.exit(1);
  }
}

bootstrap();

export default app;