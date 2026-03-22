import {
  PrivacyScoreResult,
  ScoringWeights,
  CategoryBreakdown,
  Recommendation,
  SensitivityCategory,
  SeverityLevel,
} from './privacy-score.types';

// Internal types used within the service
interface ProfileDataAggregate {
  elements: ContextElement[];
  profileVersionId: string;
  connectedModelIds: string[];
}

interface ContextElement {
  id: string;
  category: SensitivityCategory;
  content: string;
  sensitivityFlag?: {
    category: SensitivityCategory;
    severity: SeverityLevel;
    reviewed: boolean;
  };
  sourceModelId?: string;
  createdAt: string;
}

const DEFAULT_WEIGHTS: ScoringWeights = {
  sensitivityCategoryWeights: {
    health: 0.95,
    biometric: 0.95,
    financial: 0.90,
    political_views: 0.85,
    religion: 0.80,
    relationships: 0.75,
    location: 0.70,
    general: 0.20,
  },
  severityMultipliers: {
    high: 3.0,
    medium: 1.5,
    low: 0.5,
  },
  connectedModelPenaltyPerModel: 3,
  unreviewedElementPenalty: 2,
  maxConnectedModelPenalty: 20,
  maxUnreviewedPenalty: 25,
};

// Simple in-memory cache for computed scores
const scoreCache = new Map<string, { result: PrivacyScoreResult; computedAt: number }>();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export class PrivacyScoreService {
  /**
   * Main entry point. Computes full privacy score for a user.
   * Pulls data from context inventory, sensitivity flags, and consent timeline.
   */
  async computeScore(userId: string): Promise<PrivacyScoreResult> {
    // Check cache first
    const cached = scoreCache.get(userId);
    if (cached && Date.now() - cached.computedAt < CACHE_TTL_MS) {
      return cached.result;
    }

    const weights = this.getDefaultWeights();

    // Fetch all profile data (elements enriched with sensitivity flags)
    const profileData = await this.fetchProfileData(userId);
    const { elements, profileVersionId, connectedModelIds } = profileData;

    const connectedModelCount = connectedModelIds.length;

    // Compute per-category breakdowns
    const breakdowns = this.computeCategoryBreakdowns(elements, weights);

    // Compute total unreviewed count
    const unreviewedCount = elements.filter(
      (el) => el.sensitivityFlag && !el.sensitivityFlag.reviewed
    ).length;

    // Aggregate into a single score
    const score = this.aggregateScore(breakdowns, connectedModelCount, unreviewedCount, weights);

    // Map score to risk level
    const riskLevel = this.scoreToRiskLevel(score);

    // Generate recommendations
    const recommendations = this.generateRecommendations(
      breakdowns,
      elements,
      connectedModelCount,
      score,
      userId
    );

    const flaggedElements = elements.filter((el) => el.sensitivityFlag !== undefined).length;

    const result: PrivacyScoreResult = {
      userId,
      score,
      riskLevel,
      breakdown_by_category: breakdowns,
      recommendations,
      metadata: {
        totalElements: elements.length,
        flaggedElements,
        unreviewedElements: unreviewedCount,
        connectedModelCount,
        lastCalculatedAt: new Date().toISOString(),
        profileVersionId,
      },
    };

    // Store in cache
    scoreCache.set(userId, { result, computedAt: Date.now() });

    return result;
  }

  /**
   * Fetches all inventory elements from context-inventory.service,
   * already enriched with sensitivity flags from sensitivity-flag.service.
   * Returns raw elements array.
   */
  private async fetchProfileData(userId: string): Promise<ProfileDataAggregate> {
    // Dynamically import to avoid circular dependencies and allow mocking in tests
    let contextInventoryService: any;
    let sensitivityFlagService: any;

    try {
      const { ContextInventoryService } = await import('../context/context-inventory.service');
      contextInventoryService = new ContextInventoryService();
    } catch {
      // Fallback for environments where the service is not yet available
      contextInventoryService = null;
    }

    try {
      const { SensitivityFlagService } = await import('./sensitivity-flag.service');
      sensitivityFlagService = new SensitivityFlagService();
    } catch {
      sensitivityFlagService = null;
    }

    // Fetch inventory elements
    let rawElements: any[] = [];
    let profileVersionId = 'unknown';
    let connectedModelIds: string[] = [];

    if (contextInventoryService) {
      try {
        const inventory = await contextInventoryService.getInventory(userId);
        rawElements = inventory.elements || [];
        profileVersionId = inventory.profileVersionId || 'unknown';
        connectedModelIds = inventory.connectedModelIds || [];
      } catch (err) {
        console.error(`[PrivacyScoreService] Failed to fetch context inventory for user ${userId}:`, err);
        rawElements = [];
      }
    }

    // Enrich elements with sensitivity flags if not already present
    let sensitivityFlags: Map<string, any> = new Map();
    if (sensitivityFlagService && rawElements.length > 0) {
      try {
        const flagsResult = await sensitivityFlagService.getFlagsForUser(userId);
        const flagsArray: any[] = flagsResult.flags || [];
        for (const flag of flagsArray) {
          if (flag.elementId) {
            sensitivityFlags.set(flag.elementId, flag.sensitivityFlag);
          }
        }
      } catch (err) {
        console.error(`[PrivacyScoreService] Failed to fetch sensitivity flags for user ${userId}:`, err);
      }
    }

    // Normalize elements into ContextElement shape
    const elements: ContextElement[] = rawElements.map((raw: any) => {
      const existingFlag = raw.sensitivityFlag || sensitivityFlags.get(raw.id);
      return {
        id: raw.id || raw.elementId || '',
        category: (raw.category || 'general') as SensitivityCategory,
        content: raw.content || raw.value || '',
        sensitivityFlag: existingFlag
          ? {
              category: existingFlag.category as SensitivityCategory,
              severity: existingFlag.severity as SeverityLevel,
              reviewed: !!existingFlag.reviewed,
            }
          : undefined,
        sourceModelId: raw.sourceModelId || raw.modelId,
        createdAt: raw.createdAt || new Date().toISOString(),
      };
    });

    // If connectedModelIds is empty, try to get the count from the DB directly
    if (connectedModelIds.length === 0) {
      const dbConnectedModelIds = await this.fetchConnectedModelIds(userId);
      connectedModelIds = dbConnectedModelIds;
    }

    return {
      elements,
      profileVersionId,
      connectedModelIds,
    };
  }

  /**
   * Fetches connected model IDs directly from the database.
   */
  private async fetchConnectedModelIds(userId: string): Promise<string[]> {
    try {
      // Attempt to use the same DB client pattern as other services
      const db = await this.getDbClient();
      if (!db) return [];

      const rows = await db('connected_models')
        .where({ user_id: userId, active: true })
        .select('id');

      return rows.map((r: any) => r.id);
    } catch (err) {
      console.error(`[PrivacyScoreService] Failed to fetch connected models for user ${userId}:`, err);
      return [];
    }
  }

  /**
   * Queries connected_models table for count of models linked to userId.
   */
  private async getConnectedModelCount(userId: string): Promise<number> {
    const ids = await this.fetchConnectedModelIds(userId);
    return ids.length;
  }

  /**
   * Lazily loads the DB client to match the pattern used in other services.
   */
  private async getDbClient(): Promise<any> {
    try {
      const knexModule = await import('../../db/knex');
      return knexModule.default || knexModule.knex || knexModule;
    } catch {
      try {
        const dbModule = await import('../../db');
        return dbModule.default || dbModule.db || null;
      } catch {
        return null;
      }
    }
  }

  /**
   * Computes per-category breakdown array from raw profile elements.
   * Groups elements by sensitivity category, counts flagged/unreviewed,
   * computes per-category score using weights.
   */
  private computeCategoryBreakdowns(
    elements: ContextElement[],
    weights: ScoringWeights
  ): CategoryBreakdown[] {
    // Collect all categories present in elements plus any flagged categories
    const categoryMap = new Map<SensitivityCategory, ContextElement[]>();

    const allCategories: SensitivityCategory[] = [
      'health',
      'biometric',
      'financial',
      'political_views',
      'religion',
      'relationships',
      'location',
      'general',
    ];

    // Initialize all known categories
    for (const cat of allCategories) {
      categoryMap.set(cat, []);
    }

    // Group elements by their primary category (or flag category if more specific)
    for (const el of elements) {
      // Use the sensitivity flag category if available, otherwise element category
      const effectiveCategory: SensitivityCategory =
        el.sensitivityFlag?.category || el.category || 'general';

      if (!categoryMap.has(effectiveCategory)) {
        categoryMap.set(effectiveCategory, []);
      }
      categoryMap.get(effectiveCategory)!.push(el);
    }

    const breakdowns: CategoryBreakdown[] = [];

    for (const [category, catElements] of categoryMap.entries()) {
      if (catElements.length === 0) continue;

      const flaggedElements = catElements.filter((el) => el.sensitivityFlag !== undefined);
      const flaggedCount = flaggedElements.length;
      const unreviewedCount = flaggedElements.filter(
        (el) => el.sensitivityFlag && !el.sensitivityFlag.reviewed
      ).length;

      // Determine worst severity in this category
      let worstSeverity: SeverityLevel = 'low';
      for (const el of flaggedElements) {
        if (!el.sensitivityFlag) continue;
        if (el.sensitivityFlag.severity === 'high') {
          worstSeverity = 'high';
          break;
        } else if (el.sensitivityFlag.severity === 'medium' && worstSeverity !== 'high') {
          worstSeverity = 'medium';
        }
      }

      // Compute category raw score
      const categoryWeight = weights.sensitivityCategoryWeights[category] ?? 0.2;
      let categoryRawScore = 0;

      for (const el of flaggedElements) {
        if (!el.sensitivityFlag) continue;
        const severityMult = weights.severityMultipliers[el.sensitivityFlag.severity] ?? 0.5;
        categoryRawScore += severityMult * categoryWeight;
      }

      // Normalization: maxExpectedRaw = 10 * categoryWeight * severityMultipliers['high']
      const maxExpectedRaw = 10 * categoryWeight * weights.severityMultipliers['high'];
      const categoryScore = maxExpectedRaw > 0
        ? Math.min(Math.max((categoryRawScore / maxExpectedRaw) * 100, 0), 100)
        : 0;

      breakdowns.push({
        category,
        elementCount: catElements.length,
        flaggedCount,
        unreviewedCount,
        score: Math.round(categoryScore),
        severity: flaggedCount > 0 ? worstSeverity : 'low',
      });
    }

    // Sort by score descending for readability
    breakdowns.sort((a, b) => b.score - a.score);

    return breakdowns;
  }

  /**
   * Aggregates category breakdowns + connected model count + unreviewed count
   * into a single 0–100 score.
   *
   * Algorithm:
   *   baseScore = weighted sum of (category.score * category.weight) across categories
   *   modelPenalty = min(connectedModels * connectedModelPenaltyPerModel, maxConnectedModelPenalty)
   *   unreviewedPenalty = min(unreviewedCount * unreviewedElementPenalty, maxUnreviewedPenalty)
   *   rawScore = baseScore + modelPenalty + unreviewedPenalty
   *   finalScore = clamp(rawScore, 0, 100)
   */
  private aggregateScore(
    breakdowns: CategoryBreakdown[],
    connectedModelCount: number,
    unreviewedCount: number,
    weights: ScoringWeights
  ): number {
    // Weighted sum of category scores
    let weightedSum = 0;
    let totalWeight = 0;

    for (const breakdown of breakdowns) {
      const categoryWeight = weights.sensitivityCategoryWeights[breakdown.category] ?? 0.2;
      weightedSum += breakdown.score * categoryWeight;
      totalWeight += categoryWeight;
    }

    const baseScore = totalWeight > 0 ? weightedSum / totalWeight : 0;

    // Model penalty
    const modelPenalty = Math.min(
      connectedModelCount * weights.connectedModelPenaltyPerModel,
      weights.maxConnectedModelPenalty
    );

    // Unreviewed element penalty
    const unreviewedPenalty = Math.min(
      unreviewedCount * weights.unreviewedElementPenalty,
      weights.maxUnreviewedPenalty
    );

    const rawScore = baseScore + modelPenalty + unreviewedPenalty;
    const finalScore = Math.min(Math.max(Math.round(rawScore), 0), 100);

    return finalScore;
  }

  /**
   * Maps numeric score to risk level:
   *   0–24   → 'low'
   *   25–49  → 'medium'
   *   50–74  → 'high'
   *   75–100 → 'critical'
   */
  private scoreToRiskLevel(score: number): 'low' | 'medium' | 'high' | 'critical' {
    if (score >= 75) return 'critical';
    if (score >= 50) return 'high';
    if (score >= 25) return 'medium';
    return 'low';
  }

  /**
   * Generates ordered recommendation list from breakdowns, score, and element data.
   * Rules:
   *   1. If any category has unreviewedCount > 0 → recommend reviewing those flags
   *   2. If connectedModelCount > 3 → recommend auditing/disconnecting unused models
   *   3. If high/critical severity elements exist → recommend redacting or deleting
   *   4. If score > 50 → guarantee at least 3 recommendations are returned
   *   5. Recommendations are sorted by priority (high → medium → low)
   *   6. Deduplicated by id
   */
  private generateRecommendations(
    breakdowns: CategoryBreakdown[],
    elements: ContextElement[],
    connectedModelCount: number,
    score: number,
    userId: string
  ): Recommendation[] {
    const recommendationsMap = new Map<string, Recommendation>();

    const addRecommendation = (rec: Recommendation) => {
      if (!recommendationsMap.has(rec.id)) {
        recommendationsMap.set(rec.id, rec);
      }
    };

    // Rule 1: Categories with unreviewed flagged elements
    for (const breakdown of breakdowns) {
      if (breakdown.unreviewedCount > 0) {
        const recId = `review-${breakdown.category}-flags`;
        const affectedElementIds = elements
          .filter(
            (el) =>
              (el.sensitivityFlag?.category === breakdown.category ||
                el.category === breakdown.category) &&
              el.sensitivityFlag &&
              !el.sensitivityFlag.reviewed
          )
          .map((el) => el.id);

        addRecommendation({
          id: recId,
          priority: breakdown.severity === 'high' ? 'high' : 'medium',
          category: breakdown.category,
          title: `Review unreviewed ${breakdown.category} flags`,
          description: `You have ${breakdown.unreviewedCount} unreviewed sensitivity flag(s) in the "${breakdown.category}" category. Reviewing these will help you understand what data is being shared and allow you to take corrective action.`,
          actionType: 'review',
          affectedElementIds,
        });
      }
    }

    // Rule 2: Connected model count > 3
    if (connectedModelCount > 3) {
      addRecommendation({
        id: 'audit-connected-models',
        priority: 'medium',
        category: 'general',
        title: 'Audit and reduce connected models',
        description: `You currently have ${connectedModelCount} connected models. Each connected model increases your privacy exposure. Consider disconnecting models you no longer actively use.`,
        actionType: 'disconnect_model',
        affectedModelIds: [],
      });
    }

    // Rule 3: High severity elements → recommend redacting or deleting
    const highSeverityElements = elements.filter(
      (el) => el.sensitivityFlag?.severity === 'high'
    );

    if (highSeverityElements.length > 0) {
      // Group by category for targeted recommendations
      const highSeverityCategoryMap = new Map<SensitivityCategory, ContextElement[]>();
      for (const el of highSeverityElements) {
        const cat = el.sensitivityFlag?.category || el.category || 'general';
        if (!highSeverityCategoryMap.has(cat)) {
          highSeverityCategoryMap.set(cat, []);
        }
        highSeverityCategoryMap.get(cat)!.push(el);
      }

      for (const [cat, catElements] of highSeverityCategoryMap.entries()) {
        const recId = `redact-high-severity-${cat}`;
        addRecommendation({
          id: recId,
          priority: 'high',
          category: cat,
          title: `Redact or delete high-severity ${cat} data`,
          description: `${catElements.length} element(s) in the "${cat}" category are marked with high severity. Consider redacting sensitive details or deleting these elements to significantly reduce your privacy exposure score.`,
          actionType: catElements.length > 2 ? 'delete' : 'redact',
          affectedElementIds: catElements.map((el) => el.id),
        });
      }
    }

    // Rule 3b: Medium severity elements with high category weights → reduce sharing
    const mediumSeverityHighWeightCategories: SensitivityCategory[] = [
      'health',
      'biometric',
      'financial',
      'political_views',
    ];

    for (const cat of mediumSeverityHighWeightCategories) {
      const mediumElements = elements.filter(
        (el) =>
          (el.sensitivityFlag?.category === cat || el.category === cat) &&
          el.sensitivityFlag?.severity === 'medium'
      );

      if (mediumElements.length > 0) {
        const recId = `reduce-sharing-${cat}`;
        addRecommendation({
          id: recId,
          priority: 'medium',
          category: cat,
          title: `Reduce sharing of ${cat} data`,
          description: `${mediumElements.length} element(s) in the "${cat}" category have medium sensitivity. Consider limiting which models have access to this data.`,
          actionType: 'reduce_sharing',
          affectedElementIds: mediumElements.map((el) => el.id),
        });
      }
    }

    // Rule 4: If score > 50, guarantee at least 3 recommendations
    if (score > 50 && recommendationsMap.size < 3) {
      // Add a general recommendation about reviewing overall profile
      if (!recommendationsMap.has('review-overall-profile')) {
        addRecommendation({
          id: 'review-overall-profile',
          priority: 'high',
          category: 'general',
          title: 'Review your overall privacy profile',
          description:
            'Your privacy exposure score is elevated. We recommend doing a comprehensive review of all shared data elements and their sensitivity classifications to identify and address potential risks.',
          actionType: 'review',
        });
      }

      // If still not enough, suggest reducing sharing globally
      if (!recommendationsMap.has('reduce-global-sharing') && recommendationsMap.size < 3) {
        addRecommendation({
          id: 'reduce-global-sharing',
          priority: 'medium',
          category: 'general',
          title: 'Limit data sharing scope',
          description:
            'Consider enabling more restrictive data sharing settings across all connected models to reduce the breadth of data exposed.',
          actionType: 'reduce_sharing',
        });
      }

      // Final fallback
      if (!recommendationsMap.has('enable-review-alerts') && recommendationsMap.size < 3) {
        addRecommendation({
          id: 'enable-review-alerts',
          priority: 'low',
          category: 'general',
          title: 'Enable periodic privacy reviews',
          description:
            'Set up regular privacy review reminders to keep your exposure score in check and respond quickly to newly flagged elements.',
          actionType: 'review',
        });
      }
    }

    // Rule 5: Sort by priority (high → medium → low)
    const priorityOrder: Record<string, number> = { high: 0, medium: 1, low: 2 };

    const sorted = Array.from(recommendationsMap.values()).sort(
      (a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]
    );

    return sorted;
  }

  /**
   * Returns the default scoring weights configuration.
   * These are constants defined in the file (not DB-driven for MVP).
   */
  private getDefaultWeights(): ScoringWeights {
    return { ...DEFAULT_WEIGHTS };
  }

  /**
   * Invalidates any cached score for a user.
   * Called by context edit/delete hooks (Task 14) and after flag updates.
   */
  async invalidateCache(userId: string): Promise<void> {
    scoreCache.delete(userId);
  }
}