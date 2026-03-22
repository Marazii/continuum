#!/usr/bin/env ts-node
/**
 * Usage: npx ts-node scripts/soc2-access-review.ts --reviewer="Security Team" [--output=docs/soc2]
 *
 * Connects to the database using DATABASE_URL env var.
 * Generates an access review report and writes it to docs/soc2/.
 * Exits with code 1 if any flagged users exist (stale or no-MFA accounts > 0).
 * Exits with code 0 if clean or only informational flags.
 */

import * as path from 'path';
import { Pool } from 'pg';
import * as fs from 'fs';

// ---------------------------------------------------------------------------
// Inline types (mirrors src/soc2/types.ts to avoid import issues at CLI time)
// ---------------------------------------------------------------------------

interface AccessReviewEntry {
  userId: string;
  email: string;
  roles: string[];
  lastLoginAt: Date | null;
  createdAt: Date;
  mfaEnabled: boolean;
  activeTokenCount: number;
  riskFlag: 'none' | 'stale' | 'no-mfa' | 'elevated-privilege';
  riskReason: string | null;
}

interface AccessReviewReport {
  generatedAt: Date;
  reviewedBy: string;
  totalUsers: number;
  flaggedUsers: AccessReviewEntry[];
  cleanUsers: AccessReviewEntry[];
  summary: {
    staleAccounts: number;
    noMfaAccounts: number;
    elevatedPrivilegeAccounts: number;
  };
}

// ---------------------------------------------------------------------------
// Inline AccessReviewService (mirrors src/soc2/accessReview.ts)
// ---------------------------------------------------------------------------

class AccessReviewService {
  constructor(private db: Pool) {}

  async generateReport(reviewedBy: string): Promise<AccessReviewReport> {
    const activeTokenCounts = await this.getActiveTokenCounts();

    // Fetch all users
    const allUsersResult = await this.db.query<{
      id: string;
      email: string;
      role: string;
      last_login_at: Date | null;
      created_at: Date;
      mfa_enabled: boolean;
    }>(`
      SELECT
        id,
        email,
        COALESCE(role, 'user') AS role,
        last_login_at,
        created_at,
        COALESCE(mfa_enabled, false) AS mfa_enabled
      FROM users
      ORDER BY created_at DESC
    `);

    const staleThresholdDays = 90;
    const elevatedRoles = new Set(['admin', 'enterprise_admin', 'superuser']);
    const now = new Date();

    const flaggedUsers: AccessReviewEntry[] = [];
    const cleanUsers: AccessReviewEntry[] = [];

    for (const row of allUsersResult.rows) {
      const roles = row.role ? [row.role] : ['user'];
      const activeTokenCount = activeTokenCounts.get(row.id) ?? 0;

      let riskFlag: AccessReviewEntry['riskFlag'] = 'none';
      let riskReason: string | null = null;

      // Check staleness first (highest priority flag after elevated-privilege)
      const isElevated = roles.some((r) => elevatedRoles.has(r));

      if (isElevated) {
        riskFlag = 'elevated-privilege';
        riskReason = `User has elevated role: ${roles.join(', ')}`;
      } else if (
        row.last_login_at === null ||
        (now.getTime() - new Date(row.last_login_at).getTime()) /
          (1000 * 60 * 60 * 24) >=
          staleThresholdDays
      ) {
        riskFlag = 'stale';
        const daysSince =
          row.last_login_at === null
            ? 'never'
            : Math.floor(
                (now.getTime() - new Date(row.last_login_at).getTime()) /
                  (1000 * 60 * 60 * 24)
              ).toString();
        riskReason =
          row.last_login_at === null
            ? 'User has never logged in'
            : `Last login was ${daysSince} days ago (threshold: ${staleThresholdDays} days)`;
      } else if (!row.mfa_enabled) {
        riskFlag = 'no-mfa';
        riskReason = 'MFA is not enabled for this account';
      }

      const entry: AccessReviewEntry = {
        userId: row.id,
        email: row.email,
        roles,
        lastLoginAt: row.last_login_at ? new Date(row.last_login_at) : null,
        createdAt: new Date(row.created_at),
        mfaEnabled: row.mfa_enabled,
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

    const staleAccounts = flaggedUsers.filter((u) => u.riskFlag === 'stale').length;
    const noMfaAccounts = flaggedUsers.filter((u) => u.riskFlag === 'no-mfa').length;
    const elevatedPrivilegeAccounts = flaggedUsers.filter(
      (u) => u.riskFlag === 'elevated-privilege'
    ).length;

    return {
      generatedAt: now,
      reviewedBy,
      totalUsers: allUsersResult.rows.length,
      flaggedUsers,
      cleanUsers,
      summary: {
        staleAccounts,
        noMfaAccounts,
        elevatedPrivilegeAccounts,
      },
    };
  }

  private async getActiveTokenCounts(): Promise<Map<string, number>> {
    const counts = new Map<string, number>();

    // Try refresh_tokens table first
    try {
      const result = await this.db.query<{ user_id: string; cnt: string }>(`
        SELECT user_id, COUNT(*) AS cnt
        FROM refresh_tokens
        WHERE revoked = false
          AND expires_at > NOW()
        GROUP BY user_id
      `);
      for (const row of result.rows) {
        counts.set(row.user_id, parseInt(row.cnt, 10));
      }
      return counts;
    } catch {
      // Table may not exist
    }

    // Try sessions table as fallback
    try {
      const result = await this.db.query<{ user_id: string; cnt: string }>(`
        SELECT user_id, COUNT(*) AS cnt
        FROM sessions
        WHERE expires_at > NOW()
        GROUP BY user_id
      `);
      for (const row of result.rows) {
        counts.set(row.user_id, parseInt(row.cnt, 10));
      }
      return counts;
    } catch {
      // Table may not exist either — return empty map
    }

    return counts;
  }

  async writeReport(report: AccessReviewReport, outputDir: string): Promise<string> {
    // Ensure output directory exists
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const dateStr = report.generatedAt.toISOString().slice(0, 10); // YYYY-MM-DD
    const filename = `access-review-${dateStr}.json`;
    const filePath = path.join(outputDir, filename);

    fs.writeFileSync(filePath, JSON.stringify(report, null, 2), 'utf-8');
    return filePath;
  }
}

// ---------------------------------------------------------------------------
// CLI argument parsing
// ---------------------------------------------------------------------------

function parseArgs(argv: string[]): { reviewer: string; outputDir: string } {
  let reviewer = 'Security Team';
  let outputDir = path.resolve(process.cwd(), 'docs', 'soc2');

  for (const arg of argv.slice(2)) {
    if (arg.startsWith('--reviewer=')) {
      reviewer = arg.slice('--reviewer='.length).replace(/^["']|["']$/g, '');
    } else if (arg.startsWith('--output=')) {
      const raw = arg.slice('--output='.length).replace(/^["']|["']$/g, '');
      outputDir = path.isAbsolute(raw) ? raw : path.resolve(process.cwd(), raw);
    }
  }

  return { reviewer, outputDir };
}

// ---------------------------------------------------------------------------
// Summary table printer
// ---------------------------------------------------------------------------

function printSummaryTable(report: AccessReviewReport): void {
  const separator = '─'.repeat(100);

  console.log('\n' + separator);
  console.log('SOC 2 ACCESS REVIEW REPORT');
  console.log(separator);
  console.log(`Generated At : ${report.generatedAt.toISOString()}`);
  console.log(`Reviewed By  : ${report.reviewedBy}`);
  console.log(`Total Users  : ${report.totalUsers}`);
  console.log(`Flagged Users: ${report.flaggedUsers.length}`);
  console.log(`Clean Users  : ${report.cleanUsers.length}`);
  console.log(separator);

  console.log('\nSUMMARY');
  console.log(`  Stale Accounts (90+ days inactive) : ${report.summary.staleAccounts}`);
  console.log(`  No-MFA Accounts                    : ${report.summary.noMfaAccounts}`);
  console.log(`  Elevated-Privilege Accounts        : ${report.summary.elevatedPrivilegeAccounts}`);

  if (report.flaggedUsers.length > 0) {
    console.log('\n' + separator);
    console.log('FLAGGED USERS');
    console.log(separator);

    const colWidths = { userId: 36, email: 35, flag: 20, reason: 0 };
    const header =
      'User ID'.padEnd(colWidths.userId + 2) +
      'Email'.padEnd(colWidths.email + 2) +
      'Flag'.padEnd(colWidths.flag + 2) +
      'Reason';

    console.log(header);
    console.log('─'.repeat(header.length + 20));

    for (const user of report.flaggedUsers) {
      const line =
        user.userId.padEnd(colWidths.userId + 2) +
        user.email.slice(0, colWidths.email).padEnd(colWidths.email + 2) +
        user.riskFlag.padEnd(colWidths.flag + 2) +
        (user.riskReason ?? '');
      console.log(line);
    }
  } else {
    console.log('\n✅  No flagged users found. Access review passed.');
  }

  console.log('\n' + separator + '\n');
}

// ---------------------------------------------------------------------------
// Main entry point
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const { reviewer, outputDir } = parseArgs(process.argv);

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('ERROR: DATABASE_URL environment variable is not set.');
    process.exit(2);
  }

  const pool = new Pool({ connectionString: databaseUrl });

  let report: AccessReviewReport;
  let outputPath: string;

  try {
    console.log(`Connecting to database...`);
    // Quick connectivity check
    await pool.query('SELECT 1');
    console.log('Database connection established.');

    const service = new AccessReviewService(pool);

    console.log(`Generating access review report (reviewer: "${reviewer}")...`);
    report = await service.generateReport(reviewer);

    console.log(`Writing report to ${outputDir}...`);
    outputPath = await service.writeReport(report, outputDir);
    console.log(`Report written to: ${outputPath}`);
  } catch (err) {
    console.error('ERROR: Failed to generate access review report.');
    console.error(err instanceof Error ? err.message : String(err));
    await pool.end();
    process.exit(2);
  }

  await pool.end();

  // Print summary table to stdout
  printSummaryTable(report);

  // Exit with code 1 if any flagged users exist
  if (report.flaggedUsers.length > 0) {
    console.error(
      `❌  ACCESS REVIEW FAILED: ${report.flaggedUsers.length} flagged user(s) require remediation.`
    );
    console.error(`   Report saved to: ${outputPath}`);
    process.exit(1);
  }

  console.log(`✅  ACCESS REVIEW PASSED. Report saved to: ${outputPath}`);
  process.exit(0);
}

main();