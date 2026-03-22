import cron from 'node-cron';
import { db } from '../db/client';
import { processSiemQueue } from './siemWorker';

interface ScheduledJob {
  name: string;
  cronExpr: string;
  fn: () => Promise<void> | void;
  task?: cron.ScheduledTask;
}

const registeredJobs: Map<string, ScheduledJob> = new Map();

/**
 * Schedule a named cron job. If a job with the same name already exists,
 * it will be stopped and replaced.
 */
export function scheduleJob(
  name: string,
  cronExpr: string,
  fn: () => Promise<void> | void
): void {
  if (registeredJobs.has(name)) {
    const existing = registeredJobs.get(name)!;
    if (existing.task) {
      existing.task.stop();
    }
    registeredJobs.delete(name);
  }

  if (!cron.validate(cronExpr)) {
    throw new Error(`Invalid cron expression for job "${name}": ${cronExpr}`);
  }

  const task = cron.schedule(cronExpr, async () => {
    try {
      await fn();
    } catch (err) {
      console.error(`[scheduler] Job "${name}" threw an error:`, err);
    }
  });

  registeredJobs.set(name, { name, cronExpr, fn, task });
  console.log(`[scheduler] Registered job "${name}" with schedule "${cronExpr}"`);
}

/**
 * Stop a scheduled job by name.
 */
export function stopJob(name: string): boolean {
  const job = registeredJobs.get(name);
  if (!job) {
    return false;
  }
  if (job.task) {
    job.task.stop();
  }
  registeredJobs.delete(name);
  console.log(`[scheduler] Stopped job "${name}"`);
  return true;
}

/**
 * Stop all registered jobs.
 */
export function stopAllJobs(): void {
  for (const [name, job] of registeredJobs.entries()) {
    if (job.task) {
      job.task.stop();
    }
    console.log(`[scheduler] Stopped job "${name}"`);
  }
  registeredJobs.clear();
}

/**
 * List all currently registered job names.
 */
export function listJobs(): string[] {
  return Array.from(registeredJobs.keys());
}

/**
 * Register the SIEM worker cron job.
 * Runs every minute to process the SIEM event queue.
 */
function registerSiemWorker(): void {
  scheduleJob('siem-event-queue-processor', '* * * * *', async () => {
    await processSiemQueue();
  });
}

/**
 * Initialize and start all background cron jobs.
 * Called once at application startup.
 */
export async function initScheduler(): Promise<void> {
  console.log('[scheduler] Initializing scheduler...');

  // Verify DB connectivity before starting jobs
  try {
    await db.query('SELECT 1');
  } catch (err) {
    console.error('[scheduler] Database connectivity check failed:', err);
    throw err;
  }

  // Register all cron jobs
  registerSiemWorker();

  console.log(`[scheduler] Scheduler initialized with ${registeredJobs.size} job(s): ${listJobs().join(', ')}`);
}