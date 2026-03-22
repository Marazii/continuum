import crypto from 'crypto';
import { pool } from '../../db/client';
import { PoolClient } from 'pg';

// ── External dependency types (cron-parser) ───────────────────────────────────
// Using dynamic require to avoid hard compile-time dependency issues
// eslint-disable-next-line @typescript-eslint/no-var-requires
const cronParser = require('cron-parser');

// ── Types ─────────────────────────────────────────────────────────────────────

export interface BackupSchedule {
  id: string;
  orgId: string;
  createdBy: string;
  cronExpression: string;
  retentionDays: number;
  isActive: boolean;
  lastRunAt: Date | null;
  nextRunAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface BackupSnapshot {
  id: string;
  scheduleId: string;
  orgId: string;
  employeeUserId: string;
  profileId: string;
  versionNumber: number;
  snapshotData: Record<string, unknown>;
  snapshotHash: string;
  expiresAt: Date;
  createdAt: Date;
}

export interface CreateScheduleInput {
  orgId: string;
  createdBy: string;
  cronExpression: string;
  retentionDays: number;
}

export interface SnapshotListItem {
  id: string;
  employeeUserId: string;
  profileId: string;
  versionNumber: number;
  snapshotHash: string;
  expiresAt: Date;
  createdAt: Date;
}

export interface BackupRunResult {
  scheduleId: string;
  orgId: string;
  employeesProcessed: number;
  snapshotsCreated: number;
  errors: Array<{ employeeUserId: string; error: string }>;
  runAt: Date;
}

// ── Row mappers ───────────────────────────────────────────────────────────────

function rowToBackupSchedule(row: Record<string, unknown>): BackupSchedule {
  return {
    id: row.id as string,
    orgId: row.org_id as string,
    createdBy: row.created_by as string,
    cronExpression: row.cron_expression as string,
    retentionDays: row.retention_days as number,
    isActive: row.is_active as boolean,
    lastRunAt: row.last_run_at ? new Date(row.last_run_at as string) : null,
    nextRunAt: row.next_run_at ? new Date(row.next_run_at as string) : null,
    createdAt: new Date(row.created_at as string),
    updatedAt: new Date(row.updated_at as string),
  };
}

function rowToBackupSnapshot(row: Record<string, unknown>): BackupSnapshot {
  return {
    id: row.id as string,
    scheduleId: row.schedule_id as string,
    orgId: row.org_id as string,
    employeeUserId: row.employee_user_id as string,
    profileId: row.profile_id as string,
    versionNumber: row.version_number as number,
    snapshotData: row.snapshot_data as Record<string, unknown>,
    snapshotHash: row.snapshot_hash as string,
    expiresAt: new Date(row.expires_at as string),
    createdAt: new Date(row.created_at as string),
  };
}

function rowToSnapshotListItem(row: Record<string, unknown>): SnapshotListItem {
  return {
    id: row.id as string,
    employeeUserId: row.employee_user_id as string,
    profileId: row.profile_id as string,
    versionNumber: row.version_number as number,
    snapshotHash: row.snapshot_hash as string,
    expiresAt: new Date(row.expires_at as string),
    createdAt: new Date(row.created_at as string),
  };
}

// ── Service ───────────────────────────────────────────────────────────────────

export class BackupService {
  // ── Schedule Management ───────────────────────────────────────────────────

  /**
   * Create a new backup schedule for an org.
   * Validates cron_expression with `cron-parser`.
   * Computes nextRunAt from parsed cron.
   */
  async createSchedule(input: CreateScheduleInput): Promise<BackupSchedule> {
    const { orgId, createdBy, cronExpression, retentionDays } = input;

    // Validate cron expression
    let nextRunAt: Date;
    try {
      nextRunAt = this.computeNextRunAt(cronExpression);
    } catch (err) {
      throw new Error(`Invalid cron expression "${cronExpression}": ${(err as Error).message}`);
    }

    if (retentionDays < 1) {
      throw new Error('retentionDays must be at least 1');
    }

    const client = await pool.connect();
    try {
      const result = await client.query(
        `INSERT INTO backup_schedules
           (org_id, created_by, cron_expression, retention_days, is_active, next_run_at)
         VALUES ($1, $2, $3, $4, TRUE, $5)
         RETURNING *`,
        [orgId, createdBy, cronExpression, retentionDays, nextRunAt]
      );

      return rowToBackupSchedule(result.rows[0]);
    } finally {
      client.release();
    }
  }

  /**
   * Update an existing schedule (cronExpression, retentionDays, isActive).
   * Recomputes nextRunAt if cronExpression changes.
   * Restricted to same orgId.
   */
  async updateSchedule(
    scheduleId: string,
    orgId: string,
    updates: Partial<Pick<BackupSchedule, 'cronExpression' | 'retentionDays' | 'isActive'>>
  ): Promise<BackupSchedule> {
    const client = await pool.connect();
    try {
      // Fetch existing schedule
      const existing = await client.query(
        'SELECT * FROM backup_schedules WHERE id = $1 AND org_id = $2',
        [scheduleId, orgId]
      );

      if (existing.rows.length === 0) {
        throw new Error(`Schedule ${scheduleId} not found for org ${orgId}`);
      }

      const current = rowToBackupSchedule(existing.rows[0]);

      // Determine new values
      const newCronExpression = updates.cronExpression ?? current.cronExpression;
      const newRetentionDays = updates.retentionDays ?? current.retentionDays;
      const newIsActive = updates.isActive ?? current.isActive;

      // Validate new cron if changed
      let newNextRunAt: Date | null = current.nextRunAt;
      if (updates.cronExpression !== undefined) {
        try {
          newNextRunAt = this.computeNextRunAt(newCronExpression);
        } catch (err) {
          throw new Error(
            `Invalid cron expression "${newCronExpression}": ${(err as Error).message}`
          );
        }
      }

      if (newRetentionDays < 1) {
        throw new Error('retentionDays must be at least 1');
      }

      const result = await client.query(
        `UPDATE backup_schedules
         SET cron_expression = $1,
             retention_days  = $2,
             is_active       = $3,
             next_run_at     = $4,
             updated_at      = NOW()
         WHERE id = $5 AND org_id = $6
         RETURNING *`,
        [newCronExpression, newRetentionDays, newIsActive, newNextRunAt, scheduleId, orgId]
      );

      return rowToBackupSchedule(result.rows[0]);
    } finally {
      client.release();
    }
  }

  /**
   * Return all schedules for an org.
   */
  async getSchedulesByOrg(orgId: string): Promise<BackupSchedule[]> {
    const client = await pool.connect();
    try {
      const result = await client.query(
        'SELECT * FROM backup_schedules WHERE org_id = $1 ORDER BY created_at DESC',
        [orgId]
      );
      return result.rows.map(rowToBackupSchedule);
    } finally {
      client.release();
    }
  }

  // ── Snapshot Execution ────────────────────────────────────────────────────

  /**
   * Execute one backup run for a given schedule.
   * Steps:
   *   1. Load all active employees in org (from org_members JOIN users).
   *   2. For each employee, fetch their latest lmef_profile row.
   *   3. Fetch the latest profile_versions row for that profile.
   *   4. Compute SHA-256 hash of snapshot JSON.
   *   5. Insert row into lmef_backup_snapshots.
   *   6. Update backup_schedules.last_run_at and next_run_at.
   * Returns BackupRunResult.
   */
  async executeBackupRun(scheduleId: string): Promise<BackupRunResult> {
    const runAt = new Date();

    // Load schedule
    const scheduleClient = await pool.connect();
    let schedule: BackupSchedule;
    try {
      const schedResult = await scheduleClient.query(
        'SELECT * FROM backup_schedules WHERE id = $1',
        [scheduleId]
      );
      if (schedResult.rows.length === 0) {
        throw new Error(`Schedule ${scheduleId} not found`);
      }
      schedule = rowToBackupSchedule(schedResult.rows[0]);
    } finally {
      scheduleClient.release();
    }

    const { orgId, retentionDays, cronExpression } = schedule;

    const result: BackupRunResult = {
      scheduleId,
      orgId,
      employeesProcessed: 0,
      snapshotsCreated: 0,
      errors: [],
      runAt,
    };

    // Step 1: Load all active employees in org
    const membersClient = await pool.connect();
    let employees: Array<{ userId: string }>;
    try {
      const membersResult = await membersClient.query(
        `SELECT om.user_id
         FROM org_members om
         JOIN users u ON u.id = om.user_id
         WHERE om.org_id = $1
           AND om.is_active = TRUE`,
        [orgId]
      );
      employees = membersResult.rows.map((r) => ({ userId: r.user_id as string }));
    } finally {
      membersClient.release();
    }

    result.employeesProcessed = employees.length;

    // Step 2–5: For each employee, create a snapshot
    for (const employee of employees) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        // Step 2: Fetch latest lmef_profile for this employee in this org
        const profileResult = await client.query(
          `SELECT id FROM lmef_profiles
           WHERE user_id = $1 AND org_id = $2
           ORDER BY created_at DESC
           LIMIT 1`,
          [employee.userId, orgId]
        );

        if (profileResult.rows.length === 0) {
          // No profile for this employee — skip silently
          await client.query('ROLLBACK');
          continue;
        }

        const profileId = profileResult.rows[0].id as string;

        // Step 3: Fetch latest profile_versions row
        const versionResult = await client.query(
          `SELECT version_number, snapshot
           FROM profile_versions
           WHERE profile_id = $1
           ORDER BY version_number DESC
           LIMIT 1`,
          [profileId]
        );

        if (versionResult.rows.length === 0) {
          // No version yet — skip
          await client.query('ROLLBACK');
          continue;
        }

        const versionNumber = versionResult.rows[0].version_number as number;
        const snapshotData = versionResult.rows[0].snapshot as Record<string, unknown>;

        // Steps 4 & 5: Create the snapshot row
        await this.createSnapshot(
          client,
          scheduleId,
          orgId,
          employee.userId,
          profileId,
          versionNumber,
          snapshotData,
          retentionDays
        );

        await client.query('COMMIT');
        result.snapshotsCreated += 1;
      } catch (err) {
        await client.query('ROLLBACK');
        result.errors.push({
          employeeUserId: employee.userId,
          error: (err as Error).message,
        });
      } finally {
        client.release();
      }
    }

    // Step 6: Update backup_schedules.last_run_at and next_run_at
    const newNextRunAt = this.computeNextRunAt(cronExpression, runAt);
    const updateClient = await pool.connect();
    try {
      await updateClient.query(
        `UPDATE backup_schedules
         SET last_run_at = $1,
             next_run_at = $2,
             updated_at  = NOW()
         WHERE id = $3`,
        [runAt, newNextRunAt, scheduleId]
      );
    } finally {
      updateClient.release();
    }

    return result;
  }

  /**
   * Internal: create a single snapshot row for one employee profile version.
   * Called inside executeBackupRun per employee.
   */
  private async createSnapshot(
    client: PoolClient,
    scheduleId: string,
    orgId: string,
    employeeUserId: string,
    profileId: string,
    versionNumber: number,
    snapshotData: Record<string, unknown>,
    retentionDays: number
  ): Promise<BackupSnapshot> {
    // Step 4: Compute SHA-256 hash
    const snapshotHash = this.computeHash(snapshotData);

    // Compute expiry
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + retentionDays);

    // Step 5: Insert row
    const result = await client.query(
      `INSERT INTO lmef_backup_snapshots
         (schedule_id, org_id, employee_user_id, profile_id, version_number,
          snapshot_data, snapshot_hash, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        scheduleId,
        orgId,
        employeeUserId,
        profileId,
        versionNumber,
        JSON.stringify(snapshotData),
        snapshotHash,
        expiresAt,
      ]
    );

    return rowToBackupSnapshot(result.rows[0]);
  }

  // ── Retention Enforcement ─────────────────────────────────────────────────

  /**
   * Delete all lmef_backup_snapshots where expires_at < NOW().
   * Returns count of deleted rows.
   */
  async enforceRetentionPolicy(): Promise<number> {
    const client = await pool.connect();
    try {
      const result = await client.query(
        `DELETE FROM lmef_backup_snapshots
         WHERE expires_at < NOW()
         RETURNING id`
      );
      return result.rowCount ?? 0;
    } finally {
      client.release();
    }
  }

  // ── Query ─────────────────────────────────────────────────────────────────

  /**
   * List all snapshots for a specific employee within an org.
   * Returns newest first.
   * Validates employee belongs to org before querying.
   */
  async listSnapshotsByEmployee(
    orgId: string,
    employeeUserId: string
  ): Promise<SnapshotListItem[]> {
    const client = await pool.connect();
    try {
      // Validate employee belongs to org
      const memberCheck = await client.query(
        `SELECT 1 FROM org_members
         WHERE org_id = $1 AND user_id = $2`,
        [orgId, employeeUserId]
      );

      if (memberCheck.rows.length === 0) {
        throw new Error(
          `Employee ${employeeUserId} does not belong to org ${orgId}`
        );
      }

      const result = await client.query(
        `SELECT id, employee_user_id, profile_id, version_number,
                snapshot_hash, expires_at, created_at
         FROM lmef_backup_snapshots
         WHERE org_id = $1 AND employee_user_id = $2
         ORDER BY created_at DESC`,
        [orgId, employeeUserId]
      );

      return result.rows.map(rowToSnapshotListItem);
    } finally {
      client.release();
    }
  }

  /**
   * List all snapshots across all employees for an org.
   * Returns newest first.
   */
  async listSnapshotsByOrg(orgId: string): Promise<SnapshotListItem[]> {
    const client = await pool.connect();
    try {
      const result = await client.query(
        `SELECT id, employee_user_id, profile_id, version_number,
                snapshot_hash, expires_at, created_at
         FROM lmef_backup_snapshots
         WHERE org_id = $1
         ORDER BY created_at DESC`,
        [orgId]
      );

      return result.rows.map(rowToSnapshotListItem);
    } finally {
      client.release();
    }
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  /**
   * Compute nextRunAt from a cron expression (uses cron-parser).
   * Returns the next Date after `from` (defaults to now).
   */
  private computeNextRunAt(cronExpression: string, from?: Date): Date {
    const interval = cronParser.parseExpression(cronExpression, {
      currentDate: from ?? new Date(),
      iterator: false,
    });
    return interval.next().toDate() as Date;
  }

  /**
   * Compute SHA-256 hex digest of JSON.stringify(data).
   */
  private computeHash(data: Record<string, unknown>): string {
    const json = JSON.stringify(data);
    return crypto.createHash('sha256').update(json, 'utf8').digest('hex');
  }
}

export const backupService = new BackupService();