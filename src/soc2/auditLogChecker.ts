import { Pool } from 'pg';
import * as fs from 'fs';
import * as path from 'path';
import { AuditLogRetentionReport, AuditLogGap } from './types';

export class AuditLogChecker {
  constructor(private db: Pool) {}

  /**
   * Queries audit_log table for oldest and newest entries,
   * total count, and calculates retention span in days.
   * meetsRequirement = retentionDays >= 365.
   */
  async checkRetention(): Promise<AuditLogRetentionReport> {
    const metaQuery = await this.db.query<{
      oldest: string | null;
      newest: string | null;
      total: string;
    }>(`
      SELECT
        MIN(created_at) AS oldest,
        MAX(created_at) AS newest,
        COUNT(*)::text AS total
      FROM audit_log
    `);

    const row = metaQuery.rows[0];

    const oldestEntryDate = row.oldest ? new Date(row.oldest) : null;
    const newestEntryDate = row.newest ? new Date(row.newest) : null;
    const totalEntries = parseInt(row.total, 10);

    let retentionDays = 0;
    if (oldestEntryDate && newestEntryDate) {
      const msPerDay = 1000 * 60 * 60 * 24;
      retentionDays = Math.floor(
        (newestEntryDate.getTime() - oldestEntryDate.getTime()) / msPerDay
      );
    }

    const meetsRequirement = retentionDays >= 365;

    const gapAnalysis = await this.analyzeGaps(retentionDays);

    const report: AuditLogRetentionReport = {
      generatedAt: new Date(),
      oldestEntryDate,
      newestEntryDate,
      totalEntries,
      retentionDays,
      meetsRequirement,
      gapAnalysis,
    };

    return report;
  }

  /**
   * Scans audit_log grouped by day for the past retentionDays days.
   * Flags days with 0 entries as 'missing', days with < threshold as 'sparse'.
   * sparseThreshold defaults to 10 entries/day.
   */
  async analyzeGaps(
    retentionDays: number,
    sparseThreshold: number = 10
  ): Promise<AuditLogGap[]> {
    // Use at least 365 days for the gap analysis window, or the actual retention span
    const lookbackDays = Math.max(retentionDays, 1);

    // Get per-day counts from audit_log over the lookback window
    const dailyCountsQuery = await this.db.query<{
      day: string;
      entry_count: string;
    }>(`
      SELECT
        DATE(created_at) AS day,
        COUNT(*)::text AS entry_count
      FROM audit_log
      WHERE created_at >= NOW() - INTERVAL '${lookbackDays} days'
      GROUP BY DATE(created_at)
      ORDER BY day ASC
    `);

    // Build a map of date -> count
    const dailyCountMap = new Map<string, number>();
    for (const row of dailyCountsQuery.rows) {
      // Normalize date to YYYY-MM-DD
      const dateStr = new Date(row.day).toISOString().split('T')[0];
      dailyCountMap.set(dateStr, parseInt(row.entry_count, 10));
    }

    const gaps: AuditLogGap[] = [];

    // Iterate over every day in the lookback window
    const now = new Date();
    for (let i = lookbackDays; i >= 0; i--) {
      const date = new Date(now);
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];

      const count = dailyCountMap.get(dateStr) ?? 0;

      if (count === 0) {
        gaps.push({
          date: dateStr,
          entryCount: 0,
          flag: 'missing',
        });
      } else if (count < sparseThreshold) {
        gaps.push({
          date: dateStr,
          entryCount: count,
          flag: 'sparse',
        });
      }
    }

    return gaps;
  }

  /**
   * Writes report as JSON to docs/soc2/audit-log-retention-{YYYY-MM-DD}.json.
   */
  async writeReport(
    report: AuditLogRetentionReport,
    outputDir: string
  ): Promise<string> {
    // Ensure output directory exists
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const dateStr = report.generatedAt.toISOString().split('T')[0];
    const fileName = `audit-log-retention-${dateStr}.json`;
    const filePath = path.join(outputDir, fileName);

    const serializable = {
      ...report,
      generatedAt: report.generatedAt.toISOString(),
      oldestEntryDate: report.oldestEntryDate
        ? report.oldestEntryDate.toISOString()
        : null,
      newestEntryDate: report.newestEntryDate
        ? report.newestEntryDate.toISOString()
        : null,
    };

    fs.writeFileSync(filePath, JSON.stringify(serializable, null, 2), 'utf8');

    return filePath;
  }
}