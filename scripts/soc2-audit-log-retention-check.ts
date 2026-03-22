#!/usr/bin/env ts-node
/**
 * Usage: npx ts-node scripts/soc2-audit-log-retention-check.ts [--output=docs/soc2]
 *
 * Connects to the database using DATABASE_URL env var.
 * Runs audit log retention and gap analysis checks.
 * Writes a JSON report to the output directory.
 * Exits with code 1 if retention requirement is not met or gaps are found.
 * Exits with code 0 if all checks pass.
 */

import * as path from 'path';
import * as fs from 'fs';
import { Pool } from 'pg';
import { AuditLogRetentionReport, AuditLogGap } from '../src/soc2/types';

// ─── Inline AuditLogChecker (avoids ts-node module resolution issues) ────────

class AuditLogChecker {
  constructor(private db: Pool) {}

  async checkRetention(): Promise<AuditLogRetentionReport> {
    const countResult = await this.db.query<{ total: string }>(
      `SELECT COUNT(*) AS total FROM audit_log`
    );
    const totalEntries = parseInt(countResult.rows[0]?.total ?? '0', 10);

    const rangeResult = await this.db.query<{
      oldest: string | null;
      newest: string | null;
    }>(
      `SELECT
         MIN(created_at) AS oldest,
         MAX(created_at) AS newest
       FROM audit_log`
    );

    const oldestRaw = rangeResult.rows[0]?.oldest ?? null;
    const newestRaw = rangeResult.rows[0]?.newest ?? null;

    const oldestEntryDate = oldestRaw ? new Date(oldestRaw) : null;
    const newestEntryDate = newestRaw ? new Date(newestRaw) : null;

    let retentionDays = 0;
    if (oldestEntryDate && newestEntryDate) {
      const msPerDay = 1000 * 60 * 60 * 24;
      retentionDays = Math.floor(
        (newestEntryDate.getTime() - oldestEntryDate.getTime()) / msPerDay
      );
    }

    const meetsRequirement = retentionDays >= 365;

    const gapAnalysis = await this.analyzeGaps(retentionDays > 0 ? retentionDays : 365);

    return {
      generatedAt: new Date(),
      oldestEntryDate,
      newestEntryDate,
      totalEntries,
      retentionDays,
      meetsRequirement,
      gapAnalysis,
    };
  }

  async analyzeGaps(
    retentionDays: number,
    sparseThreshold: number = 10
  ): Promise<AuditLogGap[]> {
    // We look back up to retentionDays from today (or at least 365 days)
    const lookbackDays = Math.max(retentionDays, 365);

    const result = await this.db.query<{ day: string; entry_count: string }>(
      `SELECT
         TO_CHAR(created_at::date, 'YYYY-MM-DD') AS day,
         COUNT(*) AS entry_count
       FROM audit_log
       WHERE created_at >= NOW() - INTERVAL '${lookbackDays} days'
       GROUP BY day
       ORDER BY day ASC`
    );

    const countsByDay = new Map<string, number>();
    for (const row of result.rows) {
      countsByDay.set(row.day, parseInt(row.entry_count, 10));
    }

    const gaps: AuditLogGap[] = [];
    const now = new Date();

    for (let i = lookbackDays; i >= 0; i--) {
      const date = new Date(now);
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().slice(0, 10); // YYYY-MM-DD

      const count = countsByDay.get(dateStr) ?? 0;

      if (count === 0) {
        gaps.push({ date: dateStr, entryCount: 0, flag: 'missing' });
      } else if (count < sparseThreshold) {
        gaps.push({ date: dateStr, entryCount: count, flag: 'sparse' });
      }
    }

    return gaps;
  }

  async writeReport(report: AuditLogRetentionReport, outputDir: string): Promise<string> {
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const dateStr = report.generatedAt.toISOString().slice(0, 10);
    const filename = `audit-log-retention-${dateStr}.json`;
    const filePath = path.join(outputDir, filename);

    fs.writeFileSync(filePath, JSON.stringify(report, null, 2), 'utf8');
    return filePath;
  }
}

// ─── CLI Argument Parsing ─────────────────────────────────────────────────────

function parseArgs(argv: string[]): { output: string } {
  let output = 'docs/soc2';

  for (const arg of argv.slice(2)) {
    const outputMatch = arg.match(/^--output=(.+)$/);
    if (outputMatch) {
      output = outputMatch[1];
    }
  }

  return { output };
}

// ─── Formatting Helpers ───────────────────────────────────────────────────────

function formatDate(date: Date | null): string {
  if (!date) return 'N/A';
  return date.toISOString().slice(0, 10);
}

function printSeparator(char = '─', width = 72): void {
  console.log(char.repeat(width));
}

function printHeader(title: string): void {
  printSeparator('═');
  console.log(`  ${title}`);
  printSeparator('═');
}

function printSection(title: string): void {
  console.log('');
  printSeparator();
  console.log(`  ${title}`);
  printSeparator();
}

function statusBadge(ok: boolean): string {
  return ok ? '✅ PASS' : '❌ FAIL';
}

function flagBadge(flag: 'missing' | 'sparse'): string {
  return flag === 'missing' ? '🔴 MISSING' : '🟡 SPARSE ';
}

// ─── Summary Printer ──────────────────────────────────────────────────────────

function printRetentionSummary(report: AuditLogRetentionReport): void {
  printHeader('SOC 2 — Audit Log Retention & Gap Analysis Report');

  console.log('');
  console.log(`  Generated At      : ${report.generatedAt.toISOString()}`);
  console.log(`  Oldest Entry      : ${formatDate(report.oldestEntryDate)}`);
  console.log(`  Newest Entry      : ${formatDate(report.newestEntryDate)}`);
  console.log(`  Total Entries     : ${report.totalEntries.toLocaleString()}`);
  console.log(`  Retention Span    : ${report.retentionDays} day(s)`);
  console.log(`  Required Minimum  : 365 days`);
  console.log(`  Meets Requirement : ${statusBadge(report.meetsRequirement)}`);
  console.log('');

  // Gap analysis summary
  const missingDays = report.gapAnalysis.filter((g) => g.flag === 'missing');
  const sparseDays = report.gapAnalysis.filter((g) => g.flag === 'sparse');

  printSection('Gap Analysis Summary');
  console.log(`  Days with MISSING entries : ${missingDays.length}`);
  console.log(`  Days with SPARSE entries  : ${sparseDays.length}`);
  console.log(`  Total flagged days        : ${report.gapAnalysis.length}`);

  if (report.gapAnalysis.length > 0) {
    printSection('Flagged Days (showing up to 50)');

    const displayGaps = report.gapAnalysis.slice(0, 50);

    // Column widths
    const colDate = 12;
    const colFlag = 12;
    const colCount = 12;

    const header =
      'Date'.padEnd(colDate) +
      'Status'.padEnd(colFlag) +
      'Entry Count'.padEnd(colCount);

    console.log(`  ${header}`);
    console.log(`  ${'-'.repeat(colDate + colFlag + colCount)}`);

    for (const gap of displayGaps) {
      const row =
        gap.date.padEnd(colDate) +
        flagBadge(gap.flag).padEnd(colFlag) +
        String(gap.entryCount).padEnd(colCount);
      console.log(`  ${row}`);
    }

    if (report.gapAnalysis.length > 50) {
      console.log(`  ... and ${report.gapAnalysis.length - 50} more flagged day(s)`);
    }
  } else {
    console.log('');
    console.log('  ✅ No gaps detected in the audit log.');
  }

  console.log('');
}

// ─── Exit Code Logic ──────────────────────────────────────────────────────────

function determineExitCode(report: AuditLogRetentionReport): number {
  if (!report.meetsRequirement) {
    console.error(
      `\n❌  CRITICAL: Audit log retention is ${report.retentionDays} day(s), ` +
        `which is below the required 365 days. Immediate action required.\n`
    );
    return 1;
  }

  const missingDays = report.gapAnalysis.filter((g) => g.flag === 'missing');
  if (missingDays.length > 0) {
    console.warn(
      `\n⚠️   WARNING: ${missingDays.length} day(s) with zero audit log entries detected. ` +
        `Please investigate potential logging gaps.\n`
    );
    return 1;
  }

  const sparseDays = report.gapAnalysis.filter((g) => g.flag === 'sparse');
  if (sparseDays.length > 0) {
    console.warn(
      `\n⚠️   WARNING: ${sparseDays.length} day(s) with sparse audit log entries detected. ` +
        `Review may be required.\n`
    );
    // Sparse-only is a warning, not a hard failure — return 1 to be conservative
    return 1;
  }

  console.log('\n✅  All audit log retention and gap checks PASSED.\n');
  return 0;
}

// ─── Main Entry Point ─────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const { output } = parseArgs(process.argv);

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error(
      '❌  ERROR: DATABASE_URL environment variable is not set.\n' +
        '    Please set it before running this script.\n' +
        '    Example: DATABASE_URL=postgresql://user:pass@localhost:5432/continuum'
    );
    process.exit(1);
  }

  console.log(`\n  Connecting to database...`);

  const pool = new Pool({
    connectionString: databaseUrl,
    // Conservative pool settings for a CLI script
    max: 3,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 5000,
  });

  // Verify connectivity
  try {
    const client = await pool.connect();
    client.release();
    console.log('  ✅ Database connection established.\n');
  } catch (connectErr: unknown) {
    const message = connectErr instanceof Error ? connectErr.message : String(connectErr);
    console.error(`❌  ERROR: Could not connect to the database.\n    ${message}`);
    await pool.end();
    process.exit(1);
  }

  const checker = new AuditLogChecker(pool);

  let report: AuditLogRetentionReport;

  try {
    console.log('  Running retention check...');
    report = await checker.checkRetention();
    console.log('  ✅ Retention check complete.');
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`\n❌  ERROR: Failed to run retention check.\n    ${message}`);
    await pool.end();
    process.exit(1);
  }

  // Resolve output directory relative to cwd
  const outputDir = path.isAbsolute(output)
    ? output
    : path.resolve(process.cwd(), output);

  let reportPath: string;

  try {
    console.log(`\n  Writing report to: ${outputDir}`);
    reportPath = await checker.writeReport(report, outputDir);
    console.log(`  ✅ Report written: ${reportPath}`);
  } catch (writeErr: unknown) {
    const message = writeErr instanceof Error ? writeErr.message : String(writeErr);
    console.error(`\n❌  ERROR: Failed to write report.\n    ${message}`);
    await pool.end();
    process.exit(1);
  }

  // Close the pool before printing the summary (non-blocking output)
  await pool.end();

  // Print the human-readable summary
  printRetentionSummary(report);

  console.log(`  📄 Full JSON report: ${reportPath}`);

  const exitCode = determineExitCode(report);
  process.exit(exitCode);
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`\n❌  Unhandled error in soc2-audit-log-retention-check:\n    ${message}`);
  if (err instanceof Error && err.stack) {
    console.error(err.stack);
  }
  process.exit(1);
});