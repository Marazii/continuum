jobs/baseline-update.job.ts
import { Pool } from 'pg';
import { BaselineService } from '../services/enterprise/baseline.service';
import { BaselineComputeOptions } from '../services/enterprise/baseline.types';

export interface BaselineUpdateJobOptions {
  /**
   * How often the job polls for users needing updates, in milliseconds.
   * Default: 60 minutes.
   */
  intervalMs?: number;

  /**
   * Baseline staleness threshold in days. Users whose baseline is older than
   * this number of days (or missing entirely) will be scheduled for update.
   * Default: 1.
   */
  staleDays?: number;

  /**
   * Options forwarded to BaselineService.computeAndPersistBaseline.
   */
  computeOptions?: BaselineComputeOptions;

  /**
   * Maximum number of concurrent per-user baseline computations.
   * Default: 5.
   */
  concurrency?: number;

  /**
   * Logger interface. Defaults to console.
   */
  logger?: Pick<Console, 'info' | 'warn' | 'error' | 'debug'>;
}

interface OrgRow {
  org_id: string;
}

/**
 * BackgroundJob that periodically:
 *  1. Fetches all distinct org_ids from the users table.
 *  2. For each org, calls BaselineService.findUsersNeedingUpdate().
 *  3. Calls BaselineService.computeAndPersistBaseline() for each user,
 *     respecting a concurrency limit.
 *
 * Usage:
 *   const job = new BaselineUpdateJob(pool, options);
 *   job.start();
 *   // later:
 *   await job.stop();
 */
export class BaselineUpdateJob {
  private readonly db: Pool;
  private readonly service: BaselineService;
  private readonly intervalMs: number;
  private readonly staleDays: number;
  private readonly computeOptions: BaselineComputeOptions;
  private readonly concurrency: number;
  private readonly logger: Pick<Console, 'info' | 'warn' | 'error' | 'debug'>;

  private timer: ReturnType<typeof setInterval> | null = null;
  private running: boolean = false;
  private currentRun: Promise<void> | null = null;

  constructor(db: Pool, options: BaselineUpdateJobOptions = {}) {
    this.db = db;
    this.service = new BaselineService(db);
    this.intervalMs = options.intervalMs ?? 60 * 60 * 1000; // 1 hour
    this.staleDays = options.staleDays ?? 1;
    this.computeOptions = options.computeOptions ?? {};
    this.concurrency = options.concurrency ?? 5;
    this.logger = options.logger ?? console;
  }

  /**
   * Start the periodic job. The first run is triggered immediately.
   */
  start(): void {
    if (this.running) {
      this.logger.warn('[BaselineUpdateJob] Already running — ignoring start()');
      return;
    }

    this.running = true;
    this.logger.info(
      `[BaselineUpdateJob] Starting. interval=${this.intervalMs}ms, staleDays=${this.staleDays}, concurrency=${this.concurrency}`,
    );

    // Run immediately, then schedule.
    this.triggerRun();

    this.timer = setInterval(() => {
      this.triggerRun();
    }, this.intervalMs);
  }

  /**
   * Stop the periodic job. Waits for the currently executing run to finish.
   */
  async stop(): Promise<void> {
    if (!this.running) {
      this.logger.warn('[BaselineUpdateJob] Not running — ignoring stop()');
      return;
    }

    this.logger.info('[BaselineUpdateJob] Stopping…');
    this.running = false;

    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }

    if (this.currentRun !== null) {
      this.logger.info('[BaselineUpdateJob] Waiting for current run to complete…');
      await this.currentRun;
    }

    this.logger.info('[BaselineUpdateJob] Stopped.');
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  /**
   * Fire a single job run, ensuring that only one run executes at a time.
   * If a run is already in progress the new trigger is silently skipped.
   */
  private triggerRun(): void {
    if (this.currentRun !== null) {
      this.logger.debug('[BaselineUpdateJob] Previous run still in progress — skipping this tick.');
      return;
    }

    this.currentRun = this.executeRun()
      .catch((err: unknown) => {
        this.logger.error('[BaselineUpdateJob] Unhandled error during run:', err);
      })
      .finally(() => {
        this.currentRun = null;
      });
  }

  /**
   * One full job cycle: discover orgs → find stale users → compute baselines.
   */
  private async executeRun(): Promise<void> {
    const runStart = Date.now();
    this.logger.info('[BaselineUpdateJob] Run started.');

    let orgIds: string[];
    try {
      orgIds = await this.fetchDistinctOrgIds();
    } catch (err) {
      this.logger.error('[BaselineUpdateJob] Failed to fetch org IDs:', err);
      return;
    }

    if (orgIds.length === 0) {
      this.logger.info('[BaselineUpdateJob] No orgs found — nothing to do.');
      return;
    }

    this.logger.info(`[BaselineUpdateJob] Processing ${orgIds.length} org(s).`);

    let totalUsersProcessed = 0;
    let totalSucceeded = 0;
    let totalSkipped = 0;
    let totalFailed = 0;

    for (const orgId of orgIds) {
      if (!this.running) {
        this.logger.info('[BaselineUpdateJob] Stop requested — aborting mid-run.');
        break;
      }

      const { processed, succeeded, skipped, failed } = await this.processOrg(orgId);
      totalUsersProcessed += processed;
      totalSucceeded += succeeded;
      totalSkipped += skipped;
      totalFailed += failed;
    }

    const elapsed = Date.now() - runStart;
    this.logger.info(
      `[BaselineUpdateJob] Run complete in ${elapsed}ms. ` +
        `users=${totalUsersProcessed}, succeeded=${totalSucceeded}, ` +
        `skipped=${totalSkipped}, failed=${totalFailed}`,
    );
  }

  /**
   * Process a single org: find stale users and compute their baselines.
   */
  private async processOrg(
    orgId: string,
  ): Promise<{ processed: number; succeeded: number; skipped: number; failed: number }> {
    let userIds: string[];
    try {
      userIds = await this.service.findUsersNeedingUpdate(orgId, this.staleDays);
    } catch (err) {
      this.logger.error(`[BaselineUpdateJob] Failed to fetch users for org ${orgId}:`, err);
      return { processed: 0, succeeded: 0, skipped: 0, failed: 0 };
    }

    if (userIds.length === 0) {
      this.logger.debug(`[BaselineUpdateJob] Org ${orgId}: no users need update.`);
      return { processed: 0, succeeded: 0, skipped: 0, failed: 0 };
    }

    this.logger.info(`[BaselineUpdateJob] Org ${orgId}: ${userIds.length} user(s) to update.`);

    let succeeded = 0;
    let skipped = 0;
    let failed = 0;

    // Process in chunks of `this.concurrency`.
    for (let offset = 0; offset < userIds.length; offset += this.concurrency) {
      if (!this.running) {
        break;
      }

      const chunk = userIds.slice(offset, offset + this.concurrency);
      const results = await Promise.allSettled(
        chunk.map((userId) => this.processUser(userId, orgId)),
      );

      for (let i = 0; i < results.length; i++) {
        const result = results[i];
        const userId = chunk[i];

        if (result.status === 'fulfilled') {
          if (result.value === null) {
            this.logger.debug(
              `[BaselineUpdateJob] Org ${orgId} / User ${userId}: skipped (insufficient activity).`,
            );
            skipped++;
          } else {
            this.logger.debug(
              `[BaselineUpdateJob] Org ${orgId} / User ${userId}: baseline updated (id=${result.value}).`,
            );
            succeeded++;
          }
        } else {
          this.logger.error(
            `[BaselineUpdateJob] Org ${orgId} / User ${userId}: computation failed.`,
            result.reason,
          );
          failed++;
        }
      }
    }

    return { processed: userIds.length, succeeded, skipped, failed };
  }

  /**
   * Compute and persist the baseline for one user.
   * Returns the new baseline record id on success, or null if skipped.
   */
  private async processUser(userId: string, orgId: string): Promise<string | null> {
    const record = await this.service.computeAndPersistBaseline(userId, orgId, this.computeOptions);
    return record ? record.id : null;
  }

  /**
   * Query the database for all distinct org_ids that have enrolled users.
   */
  private async fetchDistinctOrgIds(): Promise<string[]> {
    const query = `
      SELECT DISTINCT org_id
      FROM users
      WHERE org_id IS NOT NULL
      ORDER BY org_id
    `;

    const result = await this.db.query<OrgRow>(query);
    return result.rows.map((row) => row.org_id);
  }
}

/**
 * Convenience factory: creates and starts a BaselineUpdateJob, returning it
 * so the caller can stop it later.
 *
 * @example
 *   const job = startBaselineUpdateJob(pool, { intervalMs: 30 * 60 * 1000 });
 *   // on shutdown:
 *   await job.stop();
 */
export function startBaselineUpdateJob(
  db: Pool,
  options?: BaselineUpdateJobOptions,
): BaselineUpdateJob {
  const job = new BaselineUpdateJob(db, options);
  job.start();
  return job;
}