import { Pool } from 'pg';
import * as fs from 'fs';
import * as path from 'path';
import { AccessReviewEntry, AccessReviewReport } from './types';

export class AccessReviewService {
  constructor(private db: Pool) {}

  /**
   * Queries users table and active JWT sessions.
   * Flags stale accounts (no login in 90+ days), accounts without MFA,
   * and accounts with admin/elevated roles.
   */
  async generateReport(reviewedBy: string): Promise<AccessReviewReport> {
    const STALE_DAYS = 90;

    const activeTokenCounts = await this.getActiveTokenCounts();

    // Fetch all users from the database
    const allUsersResult = await this.db.query<{
      id: string;
      email: string;
      roles: string[] | string | null;
      last_login_at: Date | null;
      created_at: Date;
      mfa_enabled: boolean | null;
    }>(`
      SELECT
        id,
        email,
        roles,
        last_login_at,
        created_at,
        mfa_enabled
      FROM users
      ORDER BY created_at ASC
    `);

    const now = new Date();
    const staleThreshold = new Date(now.getTime() - STALE_DAYS * 24 * 60 * 60 * 1000);

    const elevatedRoles = new Set(['admin', 'enterprise_admin', 'superuser']);

    const flaggedUsers: AccessReviewEntry[] = [];
    const cleanUsers: AccessReviewEntry[] = [];

    let staleCount = 0;
    let noMfaCount = 0;
    let elevatedCount = 0;

    for (const row of allUsersResult.rows) {
      const userId = row.id;
      const roles = this.normalizeRoles(row.roles);
      const lastLoginAt = row.last_login_at ? new Date(row.last_login_at) : null;
      const createdAt = new Date(row.created_at);
      const mfaEnabled = row.mfa_enabled === true;
      const activeTokenCount = activeTokenCounts.get(userId) ?? 0;

      // Determine risk flag — priority: elevated-privilege > no-mfa > stale > none
      let riskFlag: AccessReviewEntry['riskFlag'] = 'none';
      let riskReason: string | null = null;

      const hasElevatedRole = roles.some((r) => elevatedRoles.has(r.toLowerCase()));
      const isStale =
        lastLoginAt === null
          ? createdAt < staleThreshold
          : lastLoginAt < staleThreshold;
      const hasNoMfa = !mfaEnabled;

      if (hasElevatedRole) {
        riskFlag = 'elevated-privilege';
        riskReason = `User has elevated role(s): ${roles.filter((r) => elevatedRoles.has(r.toLowerCase())).join(', ')}`;
        elevatedCount++;
      } else if (hasNoMfa) {
        riskFlag = 'no-mfa';
        riskReason = 'MFA is not enabled for this account';
        noMfaCount++;
      } else if (isStale) {
        riskFlag = 'stale';
        riskReason =
          lastLoginAt === null
            ? `Account has never logged in and was created more than ${STALE_DAYS} days ago`
            : `Last login was ${Math.floor((now.getTime() - lastLoginAt.getTime()) / (24 * 60 * 60 * 1000))} days ago (threshold: ${STALE_DAYS} days)`;
        staleCount++;
      }

      const entry: AccessReviewEntry = {
        userId,
        email: row.email,
        roles,
        lastLoginAt,
        createdAt,
        mfaEnabled,
        activeTokenCount,
        riskFlag,
        riskReason,
      };

      if (riskFlag === 'none') {
        cleanUsers.push(entry);
      } else {
        flaggedUsers.push(entry);
      }
    }

    const report: AccessReviewReport = {
      generatedAt: now,
      reviewedBy,
      totalUsers: allUsersResult.rows.length,
      flaggedUsers,
      cleanUsers,
      summary: {
        staleAccounts: staleCount,
        noMfaAccounts: noMfaCount,
        elevatedPrivilegeAccounts: elevatedCount,
      },
    };

    return report;
  }

  /**
   * Returns all users with last_login_at < (now - staleDays).
   */
  private async getStaleUsers(staleDays: number): Promise<AccessReviewEntry[]> {
    const threshold = new Date(Date.now() - staleDays * 24 * 60 * 60 * 1000);
    const activeTokenCounts = await this.getActiveTokenCounts();

    const result = await this.db.query<{
      id: string;
      email: string;
      roles: string[] | string | null;
      last_login_at: Date | null;
      created_at: Date;
      mfa_enabled: boolean | null;
    }>(
      `
      SELECT id, email, roles, last_login_at, created_at, mfa_enabled
      FROM users
      WHERE last_login_at < $1
         OR (last_login_at IS NULL AND created_at < $1)
      ORDER BY last_login_at ASC NULLS FIRST
      `,
      [threshold]
    );

    return result.rows.map((row) => ({
      userId: row.id,
      email: row.email,
      roles: this.normalizeRoles(row.roles),
      lastLoginAt: row.last_login_at ? new Date(row.last_login_at) : null,
      createdAt: new Date(row.created_at),
      mfaEnabled: row.mfa_enabled === true,
      activeTokenCount: activeTokenCounts.get(row.id) ?? 0,
      riskFlag: 'stale' as const,
      riskReason: `No login in the past ${staleDays} days`,
    }));
  }

  /**
   * Returns all users where mfa_enabled = false.
   */
  private async getUsersWithoutMfa(): Promise<AccessReviewEntry[]> {
    const activeTokenCounts = await this.getActiveTokenCounts();

    const result = await this.db.query<{
      id: string;
      email: string;
      roles: string[] | string | null;
      last_login_at: Date | null;
      created_at: Date;
      mfa_enabled: boolean | null;
    }>(`
      SELECT id, email, roles, last_login_at, created_at, mfa_enabled
      FROM users
      WHERE mfa_enabled = false OR mfa_enabled IS NULL
      ORDER BY created_at ASC
    `);

    return result.rows.map((row) => ({
      userId: row.id,
      email: row.email,
      roles: this.normalizeRoles(row.roles),
      lastLoginAt: row.last_login_at ? new Date(row.last_login_at) : null,
      createdAt: new Date(row.created_at),
      mfaEnabled: false,
      activeTokenCount: activeTokenCounts.get(row.id) ?? 0,
      riskFlag: 'no-mfa' as const,
      riskReason: 'MFA is not enabled for this account',
    }));
  }

  /**
   * Returns all users with role in ('admin', 'enterprise_admin', 'superuser').
   */
  private async getElevatedPrivilegeUsers(): Promise<AccessReviewEntry[]> {
    const activeTokenCounts = await this.getActiveTokenCounts();

    // Handle both array and text/jsonb role storage
    const result = await this.db.query<{
      id: string;
      email: string;
      roles: string[] | string | null;
      last_login_at: Date | null;
      created_at: Date;
      mfa_enabled: boolean | null;
    }>(`
      SELECT id, email, roles, last_login_at, created_at, mfa_enabled
      FROM users
      WHERE
        (
          roles::text ILIKE '%admin%'
          OR roles::text ILIKE '%superuser%'
          OR roles::text ILIKE '%enterprise_admin%'
        )
      ORDER BY created_at ASC
    `);

    const elevatedRoles = new Set(['admin', 'enterprise_admin', 'superuser']);

    return result.rows.map((row) => {
      const roles = this.normalizeRoles(row.roles);
      const matchedRoles = roles.filter((r) => elevatedRoles.has(r.toLowerCase()));
      return {
        userId: row.id,
        email: row.email,
        roles,
        lastLoginAt: row.last_login_at ? new Date(row.last_login_at) : null,
        createdAt: new Date(row.created_at),
        mfaEnabled: row.mfa_enabled === true,
        activeTokenCount: activeTokenCounts.get(row.id) ?? 0,
        riskFlag: 'elevated-privilege' as const,
        riskReason: `User has elevated role(s): ${matchedRoles.join(', ')}`,
      };
    });
  }

  /**
   * Counts active (non-expired, non-revoked) JWT records per user.
   * Requires a sessions or refresh_tokens table; falls back to 0 if absent.
   */
  private async getActiveTokenCounts(): Promise<Map<string, number>> {
    const counts = new Map<string, number>();

    // Try sessions table first
    const sessionsTableExists = await this.tableExists('sessions');
    if (sessionsTableExists) {
      try {
        const result = await this.db.query<{ user_id: string; count: string }>(`
          SELECT user_id, COUNT(*) as count
          FROM sessions
          WHERE
            expires_at > NOW()
            AND (revoked = false OR revoked IS NULL)
          GROUP BY user_id
        `);
        for (const row of result.rows) {
          counts.set(row.user_id, parseInt(row.count, 10));
        }
        return counts;
      } catch {
        // Fall through to next attempt
      }
    }

    // Try refresh_tokens table
    const refreshTokensTableExists = await this.tableExists('refresh_tokens');
    if (refreshTokensTableExists) {
      try {
        const result = await this.db.query<{ user_id: string; count: string }>(`
          SELECT user_id, COUNT(*) as count
          FROM refresh_tokens
          WHERE
            expires_at > NOW()
            AND (revoked = false OR revoked IS NULL)
          GROUP BY user_id
        `);
        for (const row of result.rows) {
          counts.set(row.user_id, parseInt(row.count, 10));
        }
        return counts;
      } catch {
        // Fall through to fallback
      }
    }

    // Try user_sessions table
    const userSessionsTableExists = await this.tableExists('user_sessions');
    if (userSessionsTableExists) {
      try {
        const result = await this.db.query<{ user_id: string; count: string }>(`
          SELECT user_id, COUNT(*) as count
          FROM user_sessions
          WHERE
            (expires_at IS NULL OR expires_at > NOW())
            AND (revoked = false OR revoked IS NULL)
          GROUP BY user_id
        `);
        for (const row of result.rows) {
          counts.set(row.user_id, parseInt(row.count, 10));
        }
        return counts;
      } catch {
        // Fall through to fallback
      }
    }

    // Fallback: return empty map (all counts will be 0)
    return counts;
  }

  /**
   * Checks whether a table exists in the public schema.
   */
  private async tableExists(tableName: string): Promise<boolean> {
    const result = await this.db.query<{ exists: boolean }>(
      `
      SELECT EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name = $1
      ) as exists
      `,
      [tableName]
    );
    return result.rows[0]?.exists === true;
  }

  /**
   * Normalizes the roles field from the database, which may be stored as
   * a PostgreSQL array, a JSON array string, a comma-separated string, or null.
   */
  private normalizeRoles(roles: string[] | string | null): string[] {
    if (roles === null || roles === undefined) {
      return [];
    }

    if (Array.isArray(roles)) {
      return roles.filter((r) => typeof r === 'string' && r.trim() !== '');
    }

    if (typeof roles === 'string') {
      const trimmed = roles.trim();

      // Try to parse as JSON array
      if (trimmed.startsWith('[')) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) {
            return parsed
              .filter((r) => typeof r === 'string')
              .map((r: string) => r.trim())
              .filter((r) => r !== '');
          }
        } catch {
          // Fall through
        }
      }

      // Handle PostgreSQL array literal format: {admin,user}
      if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
        return trimmed
          .slice(1, -1)
          .split(',')
          .map((r) => r.trim().replace(/^"(.*)"$/, '$1'))
          .filter((r) => r !== '');
      }

      // Treat as single role or comma-separated list
      return trimmed
        .split(',')
        .map((r) => r.trim())
        .filter((r) => r !== '');
    }

    return [];
  }

  /**
   * Writes the report as JSON to docs/soc2/access-review-{YYYY-MM-DD}.json
   * and returns the file path.
   */
  async writeReport(report: AccessReviewReport, outputDir: string): Promise<string> {
    // Ensure output directory exists
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const dateStr = this.formatDateYMD(report.generatedAt);
    const fileName = `access-review-${dateStr}.json`;
    const filePath = path.join(outputDir, fileName);

    const serialized = JSON.stringify(report, this.jsonReplacer, 2);
    fs.writeFileSync(filePath, serialized, { encoding: 'utf-8' });

    return filePath;
  }

  /**
   * Custom JSON replacer to handle Date serialization consistently.
   */
  private jsonReplacer(_key: string, value: unknown): unknown {
    if (value instanceof Date) {
      return value.toISOString();
    }
    return value;
  }

  /**
   * Formats a Date as YYYY-MM-DD.
   */
  private formatDateYMD(date: Date): string {
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}