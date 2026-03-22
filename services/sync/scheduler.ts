/**
 * Hourly sync scheduler using node-cron.
 * Runs SyncEngine.runAllUsers() every hour on the hour.
 */

import cron from 'node-cron';
import type { SyncEngine } from './SyncEngine';

let task: cron.ScheduledTask | null = null;
let engine: SyncEngine | null = null;
let isRunning = false;
let lastRunAt: Date | null = null;

export function startScheduler(syncEngine: SyncEngine): void {
  engine = syncEngine;

  // Run every hour at :00
  task = cron.schedule('0 * * * *', async () => {
    if (isRunning) {
      console.log('[Scheduler] Skipping — previous sync still running');
      return;
    }

    isRunning = true;
    console.log('[Scheduler] Hourly sync starting...');

    try {
      await engine!.runAllUsers();
      lastRunAt = new Date();
    } catch (err: any) {
      console.error('[Scheduler] Sync failed:', err.message);
    } finally {
      isRunning = false;
    }
  });

  console.log('[Scheduler] Hourly sync scheduled (every hour at :00)');
}

export function stopScheduler(): void {
  if (task) {
    task.stop();
    task = null;
    console.log('[Scheduler] Stopped');
  }
}

export function getSchedulerStatus() {
  const now = new Date();
  const nextRun = new Date(now);
  nextRun.setMinutes(0, 0, 0);
  nextRun.setHours(nextRun.getHours() + 1);

  return {
    running: !!task,
    activeSync: isRunning,
    lastRunAt: lastRunAt?.toISOString() || null,
    nextRunAt: nextRun.toISOString(),
  };
}

/**
 * Trigger a manual sync for a specific user (non-blocking).
 */
export async function triggerManualSync(userId: string): Promise<any> {
  if (!engine) throw new Error('Scheduler not initialized');
  return engine.runForUser(userId, 'manual');
}
