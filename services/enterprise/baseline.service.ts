import { Pool, PoolClient } from 'pg';
import {
  ActivityRecord,
  BaselineFeatureVector,
  BaselineSummary,
  BaselineRecord,
  BaselineComputeOptions,
} from './baseline.types';

const DEFAULT_WINDOW_DAYS = 30;
const DEFAULT_MIN_ACTIVITY_DAYS = 7;
const DEFAULT_STALE_DAYS = 1;

export class BaselineService {
  constructor(private readonly db: Pool) {}

  // ---------------------------------------------------------------------------
  // Activity record fetching
  // ---------------------------------------------------------------------------

  async fetchActivityRecords(
    userId: string,
    windowStart: Date,
    windowEnd: Date,
  ): Promise<ActivityRecord[]> {
    const records: ActivityRecord[] = [];

    // Source A — migration_history
    const migrationResult = await this.db.query<{
      user_id: string;
      org_id: string | null;
      timestamp: Date;
      model_id: string | null;
      metadata: Record<string, unknown> | null;
    }>(
      `SELECT
         mh.user_id,
         mh.org_id,
         mh.created_at           AS timestamp,
         mh.target_model         AS model_id,
         mh.metadata
       FROM migration_history mh
       WHERE mh.user_id = $1
         AND mh.created_at BETWEEN $2 AND $3`,
      [userId, windowStart, windowEnd],
    );

    for (const row of migrationResult.rows) {
      const meta = row.metadata ?? {};
      const ts = new Date(row.timestamp);
      records.push({
        userId: row.user_id,
        orgId: this.extractString(meta, 'org_id') ?? row.org_id ?? '',
        timestamp: ts,
        modelId:
          this.extractString(meta, 'model_id') ??
          row.model_id ??
          'unknown',
        topicLabels: this.extractStringArray(meta, 'topic_labels'),
        sentimentScore: this.extractNumber(meta, 'sentiment_score', 0),
        formalityScore: this.extractNumber(meta, 'formality_score', 0.5),
        promptLengthTokens: this.extractNumber(
          meta,
          'prompt_length_tokens',
          0,
        ),
        hourOfDay: ts.getUTCHours(),
      });
    }

    // Source B — profile_versions
    const profileResult = await this.db.query<{
      user_id: string;
      org_id: string | null;
      timestamp: Date;
      metadata: Record<string, unknown> | null;
    }>(
      `SELECT
         pv.user_id,
         pv.org_id,
         pv.created_at           AS timestamp,
         pv.metadata
       FROM profile_versions pv
       WHERE pv.user_id = $1
         AND pv.created_at BETWEEN $2 AND $3`,
      [userId, windowStart, windowEnd],
    );

    for (const row of profileResult.rows) {
      const meta = row.metadata ?? {};
      const ts = new Date(row.timestamp);
      records.push({
        userId: row.user_id,
        orgId:
          this.extractString(meta, 'org_id') ?? row.org_id ?? '',
        timestamp: ts,
        modelId: this.extractString(meta, 'model_id') ?? 'unknown',
        topicLabels: this.extractStringArray(meta, 'topic_labels'),
        sentimentScore: this.extractNumber(meta, 'sentiment_score', 0),
        formalityScore: this.extractNumber(meta, 'formality_score', 0.5),
        promptLengthTokens: this.extractNumber(
          meta,
          'prompt_length_tokens',
          0,
        ),
        hourOfDay: ts.getUTCHours(),
      });
    }

    // Sort ascending by timestamp
    records.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

    return records;
  }

  // ---------------------------------------------------------------------------
  // Active-day counting
  // ---------------------------------------------------------------------------

  private countActiveDays(records: ActivityRecord[]): number {
    const days = new Set<string>();
    for (const r of records) {
      days.add(this.toDateKey(r.timestamp));
    }
    return days.size;
  }

  // ---------------------------------------------------------------------------
  // Feature-vector computation
  // ---------------------------------------------------------------------------

  computeFeatureVector(
    records: ActivityRecord[],
    options?: BaselineComputeOptions,
  ): BaselineFeatureVector | null {
    const windowDays = options?.windowDays ?? DEFAULT_WINDOW_DAYS;
    const minActivityDays =
      options?.minActivityDays ?? DEFAULT_MIN_ACTIVITY_DAYS;

    if (records.length === 0) return null;

    const activeDays = this.countActiveDays(records);
    if (activeDays < minActivityDays) return null;

    const total = records.length;

    // ── Per-day interaction counts ──────────────────────────────────────────
    const dayCountMap = new Map<string, number>();
    for (const r of records) {
      const key = this.toDateKey(r.timestamp);
      dayCountMap.set(key, (dayCountMap.get(key) ?? 0) + 1);
    }
    const dayCounts = Array.from(dayCountMap.values());
    const avgDailyInteractions = this.mean(dayCounts);
    const stdDailyInteractions = this.sampleStdDev(dayCounts);

    // ── Peak hour of day ───────────────────────────────────────────────────
    const hourCounts = new Array<number>(24).fill(0);
    for (const r of records) {
      hourCounts[r.hourOfDay] = (hourCounts[r.hourOfDay] ?? 0) + 1;
    }
    const peakHourOfDay = hourCounts.indexOf(Math.max(...hourCounts));

    // ── Active days per week ───────────────────────────────────────────────
    const activeDaysPerWeek = (activeDays / windowDays) * 7;

    // ── Model usage distribution ───────────────────────────────────────────
    const modelCounts = new Map<string, number>();
    for (const r of records) {
      modelCounts.set(r.modelId, (modelCounts.get(r.modelId) ?? 0) + 1);
    }
    const modelUsageDistribution: Record<string, number> = {};
    let primaryModel = 'unknown';
    let maxModelFraction = -1;
    for (const [modelId, count] of modelCounts.entries()) {
      const fraction = count / total;
      modelUsageDistribution[modelId] = fraction;
      if (fraction > maxModelFraction) {
        maxModelFraction = fraction;
        primaryModel = modelId;
      }
    }

    // ── Topic distribution ─────────────────────────────────────────────────
    const topicCounts = new Map<string, number>();
    let totalTopicOccurrences = 0;
    for (const r of records) {
      for (const label of r.topicLabels) {
        topicCounts.set(label, (topicCounts.get(label) ?? 0) + 1);
        totalTopicOccurrences++;
      }
    }

    const topicDistribution: Record<string, number> = {};
    if (totalTopicOccurrences > 0) {
      for (const [label, count] of topicCounts.entries()) {
        topicDistribution[label] = count / totalTopicOccurrences;
      }
    }

    const topTopics = Array.from(topicCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([label]) => label);

    const topicEntropy = this.shannonEntropy(
      Object.values(topicDistribution),
    );

    // ── Sentiment ──────────────────────────────────────────────────────────
    const sentiments = records.map((r) => r.sentimentScore);
    const avgSentimentScore = this.mean(sentiments);
    const stdSentimentScore = this.sampleStdDev(sentiments);

    // ── Formality ──────────────────────────────────────────────────────────
    const formalityScore = this.mean(records.map((r) => r.formalityScore));

    // ── Prompt length ──────────────────────────────────────────────────────
    const promptLengths = records.map((r) => r.promptLengthTokens);
    const avgPromptLengthTokens = this.mean(promptLengths);
    const stdPromptLengthTokens = this.sampleStdDev(promptLengths);

    return {
      avgDailyInteractions,
      stdDailyInteractions,
      peakHourOfDay,
      activeDaysPerWeek,
      modelUsageDistribution,
      primaryModel,
      topicDistribution,
      topTopics,
      topicEntropy,
      avgSentimentScore,
      stdSentimentScore,
      formalityScore,
      avgPromptLengthTokens,
      stdPromptLengthTokens,
      windowDays,
      observationCount: total,
    };
  }

  // ---------------------------------------------------------------------------
  // Summary builder
  // ---------------------------------------------------------------------------

  buildSummary(
    userId: string,
    orgId: string,
    vector: BaselineFeatureVector,
    periodStart: Date,
    periodEnd: Date,
    activityDays: number,
  ): BaselineSummary {
    const modelBreakdown = Object.entries(vector.modelUsageDistribution)
      .sort((a, b) => b[1] - a[1])
      .map(([model, fraction]) => ({
        model,
        percentage: Math.round(fraction * 10000) / 100,
      }));

    const topicBreakdown = Object.entries(vector.topicDistribution)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([topic, fraction]) => ({
        topic,
        percentage: Math.round(fraction * 10000) / 100,
      }));

    const qualityNote =
      activityDays >= 14
        ? `Baseline computed from ${activityDays} days of activity (high confidence)`
        : activityDays >= 7
        ? `Baseline computed from ${activityDays} days of activity (moderate confidence)`
        : `Baseline computed from ${activityDays} days of activity`;

    return {
      userId,
      orgId,
      computedAt: new Date().toISOString(),
      periodStart: periodStart.toISOString(),
      periodEnd: periodEnd.toISOString(),
      activityDays,
      primaryModel: vector.primaryModel,
      topTopics: vector.topTopics,
      avgDailyInteractions:
        Math.round(vector.avgDailyInteractions * 100) / 100,
      peakHourOfDay: vector.peakHourOfDay,
      activeDaysPerWeek:
        Math.round(vector.activeDaysPerWeek * 100) / 100,
      avgSentimentScore:
        Math.round(vector.avgSentimentScore * 1000) / 1000,
      formalityScore:
        Math.round(vector.formalityScore * 1000) / 1000,
      avgPromptLengthTokens:
        Math.round(vector.avgPromptLengthTokens * 10) / 10,
      topicEntropy: Math.round(vector.topicEntropy * 10000) / 10000,
      modelBreakdown,
      topicBreakdown,
      qualityNote,
    };
  }

  // ---------------------------------------------------------------------------
  // Persistence
  // ---------------------------------------------------------------------------

  async persistBaseline(
    userId: string,
    orgId: string,
    vector: BaselineFeatureVector,
    summary: BaselineSummary,
    periodStart: Date,
    periodEnd: Date,
    activityDays: number,
  ): Promise<BaselineRecord> {
    const client: PoolClient = await this.db.connect();
    try {
      await client.query('BEGIN');

      // Mark all previous baselines for this user as not current
      await client.query(
        `UPDATE employee_baselines
         SET is_current = false
         WHERE user_id = $1 AND is_current = true`,
        [userId],
      );

      // Insert new baseline
      const insertResult = await client.query<{
        id: string;
        user_id: string;
        org_id: string;
        computed_at: Date;
        period_start: Date;
        period_end: Date;
        activity_days: number;
        feature_vector: BaselineFeatureVector;
        summary: BaselineSummary;
        is_current: boolean;
        created_at: Date;
      }>(
        `INSERT INTO employee_baselines
           (user_id, org_id, computed_at, period_start, period_end,
            activity_days, feature_vector, summary, is_current)
         VALUES ($1, $2, now(), $3, $4, $5, $6, $7, true)
         RETURNING *`,
        [
          userId,
          orgId,
          periodStart,
          periodEnd,
          activityDays,
          JSON.stringify(vector),
          JSON.stringify(summary),
        ],
      );

      await client.query('COMMIT');

      const row = insertResult.rows[0];
      return this.mapRowToBaselineRecord(row);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  // ---------------------------------------------------------------------------
  // Retrieval
  // ---------------------------------------------------------------------------

  async getCurrentBaseline(userId: string): Promise<BaselineRecord | null> {
    const result = await this.db.query<{
      id: string;
      user_id: string;
      org_id: string;
      computed_at: Date;
      period_start: Date;
      period_end: Date;
      activity_days: number;
      feature_vector: BaselineFeatureVector;
      summary: BaselineSummary;
      is_current: boolean;
      created_at: Date;
    }>(
      `SELECT *
       FROM employee_baselines
       WHERE user_id = $1 AND is_current = true
       ORDER BY computed_at DESC
       LIMIT 1`,
      [userId],
    );

    if (result.rows.length === 0) return null;
    return this.mapRowToBaselineRecord(result.rows[0]);
  }

  // ---------------------------------------------------------------------------
  // Orchestration
  // ---------------------------------------------------------------------------

  async computeAndPersistBaseline(
    userId: string,
    orgId: string,
    options?: BaselineComputeOptions,
  ): Promise<BaselineRecord | null> {
    const windowDays = options?.windowDays ?? DEFAULT_WINDOW_DAYS;
    const minActivityDays =
      options?.minActivityDays ?? DEFAULT_MIN_ACTIVITY_DAYS;

    const periodEnd = new Date();
    const periodStart = new Date(
      periodEnd.getTime() - windowDays * 24 * 60 * 60 * 1000,
    );

    const records = await this.fetchActivityRecords(
      userId,
      periodStart,
      periodEnd,
    );

    const vector = this.computeFeatureVector(records, {
      windowDays,
      minActivityDays,
    });

    if (vector === null) {
      // Insufficient data — skip persist
      return null;
    }

    const activityDays = this.countActiveDays(records);
    const summary = this.buildSummary(
      userId,
      orgId,
      vector,
      periodStart,
      periodEnd,
      activityDays,
    );

    return this.persistBaseline(
      userId,
      orgId,
      vector,
      summary,
      periodStart,
      periodEnd,
      activityDays,
    );
  }

  // ---------------------------------------------------------------------------
  // Staleness detection
  // ---------------------------------------------------------------------------

  async findUsersNeedingUpdate(
    orgId: string,
    staleDays: number = DEFAULT_STALE_DAYS,
  ): Promise<string[]> {
    // Users with activity records in the org (from either source) who either
    // have no current baseline or whose current baseline is older than staleDays.
    const staleThreshold = new Date(
      Date.now() - staleDays * 24 * 60 * 60 * 1000,
    );

    const result = await this.db.query<{ user_id: string }>(
      `WITH active_users AS (
         SELECT DISTINCT user_id
         FROM migration_history
         WHERE org_id = $1
         UNION
         SELECT DISTINCT user_id
         FROM profile_versions
         WHERE org_id = $1
       ),
       current_baselines AS (
         SELECT user_id, MAX(computed_at) AS latest_computed_at
         FROM employee_baselines
         WHERE org_id = $1 AND is_current = true
         GROUP BY user_id
       )
       SELECT au.user_id
       FROM active_users au
       LEFT JOIN current_baselines cb ON au.user_id = cb.user_id
       WHERE cb.user_id IS NULL
          OR cb.latest_computed_at < $2`,
      [orgId, staleThreshold],
    );

    return result.rows.map((r) => r.user_id);
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  private mapRowToBaselineRecord(row: {
    id: string;
    user_id: string;
    org_id: string;
    computed_at: Date;
    period_start: Date;
    period_end: Date;
    activity_days: number;
    feature_vector: BaselineFeatureVector;
    summary: BaselineSummary;
    is_current: boolean;
    created_at: Date;
  }): BaselineRecord {
    return {
      id: row.id,
      userId: row.user_id,
      orgId: row.org_id,
      computedAt: new Date(row.computed_at),
      periodStart: new Date(row.period_start),
      periodEnd: new Date(row.period_end),
      activityDays: row.activity_days,
      featureVector:
        typeof row.feature_vector === 'string'
          ? (JSON.parse(row.feature_vector) as BaselineFeatureVector)
          : row.feature_vector,
      summary:
        typeof row.summary === 'string'
          ? (JSON.parse(row.summary) as BaselineSummary)
          : row.summary,
      isCurrent: row.is_current,
      createdAt: new Date(row.created_at),
    };
  }

  private toDateKey(date: Date): string {
    // YYYY-MM-DD in UTC
    return date.toISOString().slice(0, 10);
  }

  private mean(values: number[]): number {
    if (values.length === 0) return 0;
    return values.reduce((sum, v) => sum + v, 0) / values.length;
  }

  private sampleStdDev(values: number[]): number {
    if (values.length < 2) return 0;
    const avg = this.mean(values);
    const variance =
      values.reduce((sum, v) => sum + Math.pow(v - avg, 2), 0) /
      (values.length - 1);
    return Math.sqrt(variance);
  }

  private shannonEntropy(probabilities: number[]): number {
    return probabilities.reduce((entropy, p) => {
      if (p <= 0) return entropy;
      return entropy - p * Math.log2(p);
    }, 0);
  }

  private extractString(
    meta: Record<string, unknown>,
    key: string,
  ): string | null {
    const val = meta[key];
    if (val === undefined || val === null) return null;
    if (typeof val === 'string') return val;
    return String(val);
  }

  private extractNumber(
    meta: Record<string, unknown>,
    key: string,
    fallback: number,
  ): number {
    const val = meta[key];
    if (val === undefined || val === null) return fallback;
    const n = Number(val);
    return isNaN(n) ? fallback : n;
  }

  private extractStringArray(
    meta: Record<string, unknown>,
    key: string,
  ): string[] {
    const val = meta[key];
    if (!Array.isArray(val)) return [];
    return val.filter((v): v is string => typeof v === 'string');
  }
}