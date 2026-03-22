import cron from 'node-cron';
import { backupService } from './backup.service';
import { db } from '../../db/client';

export interface RunnerHandle {
  start(): void;
  stop(): void;
}

/**
 * BackupRunner: polls every minute (cron: "* * * * *").
 * On each tick:
 *   1. Query backup_schedules WHERE is_active = TRUE AND next_run_at <= NOW().
 *   2. For each due schedule, call backupService.executeBackupRun(schedule.id).
 *   3. Call backupService.enforceRetentionPolicy() once per tick.
 *   4. Log results via the application logger.
 */
export class BackupRunner implements RunnerHandle {
  private task: cron.ScheduledTask | null = null;
  private isRunning = false;

  start(): void {
    if (this.task) {
      console.warn('[BackupRunner] Already started — skipping duplicate start()');
      return;
    }

    console.info('[BackupRunner] Starting backup cron job (every minute)');

    this.task = cron.schedule('* * * * *', async () => {
      await this.tick();
    });

    console.info('[BackupRunner] Backup cron job started');
  }

  stop(): void {
    if (!this.task) {
      console.warn('[BackupRunner] No running task to stop');
      return;
    }

    this.task.stop();
    this.task = null;
    console.info('[BackupRunner] Backup cron job stopped');
  }

  /**
   * One cron tick: find all due schedules, run backups, then enforce retention.
   */
  private async tick(): Promise<void> {
    if (this.isRunning) {
      console.warn('[BackupRunner] Previous tick still running — skipping this tick');
      return;
    }

    this.isRunning = true;
    const tickStart = new Date();
    console.info(`[BackupRunner] Tick started at ${tickStart.toISOString()}`);

    try {
      // 1. Find all active schedules where next_run_at <= NOW()
      const dueSchedules = await this.fetchDueSchedules();

      if (dueSchedules.length === 0) {
        console.info('[BackupRunner] No due schedules found this tick');
      } else {
        console.info(`[BackupRunner] Found ${dueSchedules.length} due schedule(s)`);
      }

      // 2. Execute backup for each due schedule
      for (const schedule of dueSchedules) {
        try {
          console.info(
            `[BackupRunner] Executing backup for schedule ${schedule.id} (org: ${schedule.org_id})`
          );

          const result = await backupService.executeBackupRun(schedule.id);

          console.info(
            `[BackupRunner] Backup run complete for schedule ${schedule.id}: ` +
              `${result.snapshotsCreated} snapshots created, ` +
              `${result.employeesProcessed} employees processed, ` +
              `${result.errors.length} error(s)`
          );

          if (result.errors.length > 0) {
            for (const err of result.errors) {
              console.error(
                `[BackupRunner] Error for employee ${err.employeeUserId} in schedule ${schedule.id}: ${err.error}`
              );
            }
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          console.error(
            `[BackupRunner] Fatal error executing backup for schedule ${schedule.id}: ${message}`,
            err
          );
        }
      }

      // 3. Enforce retention policy once per tick
      try {
        const deletedCount = await backupService.enforceRetentionPolicy();
        if (deletedCount > 0) {
          console.info(
            `[BackupRunner] Retention cleanup: deleted ${deletedCount} expired snapshot(s)`
          );
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error(`[BackupRunner] Error during retention enforcement: ${message}`, err);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[BackupRunner] Unexpected error in tick: ${message}`, err);
    } finally {
      this.isRunning = false;
      const tickEnd = new Date();
      const durationMs = tickEnd.getTime() - tickStart.getTime();
      console.info(
        `[BackupRunner] Tick finished at ${tickEnd.toISOString()} (duration: ${durationMs}ms)`
      );
    }
  }

  /**
   * Query the database for active backup schedules whose next_run_at is due.
   */
  private async fetchDueSchedules(): Promise<Array<{ id: string; org_id: string }>> {
    const result = await db.query<{ id: string; org_id: string }>(
      `SELECT id, org_id
       FROM backup_schedules
       WHERE is_active = TRUE
         AND next_run_at <= NOW()
       ORDER BY next_run_at ASC`
    );

    return result.rows;
  }
}

/** Exported singleton for app startup */
export const backupRunner = new BackupRunner();