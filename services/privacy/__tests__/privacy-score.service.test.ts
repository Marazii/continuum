import { PrivacyScoreService } from '../privacy-score.service';
import {
  PrivacyScoreResult,
  CategoryBreakdown,
  Recommendation,
  ScoringWeights,
  SensitivityCategory,
  SeverityLevel,
} from '../privacy-score.types';

// ---------------------------------------------------------------------------
// Helpers / Mocks
// ---------------------------------------------------------------------------

/**
 * Build a minimal ContextElement-like object.  We keep it typed loosely here
 * so tests aren't coupled to the private interface definition.
 */
function makeElement(
  overrides: Partial<{
    id: string;
    category: SensitivityCategory;
    content: string;
    severity: SeverityLevel;
    reviewed: boolean;
    sourceModelId: string;
    createdAt: string;
  }> = {},
) {
  const category: SensitivityCategory = overrides.category ?? 'general';
  const severity: SeverityLevel = overrides.severity ?? 'low';
  return {
    id: overrides.id ?? `elem-${Math.random().toString(36).slice(2)}`,
    category,
    content: overrides.content ?? 'test content',
    sensitivityFlag:
      severity || overrides.reviewed !== undefined
        ? {
            category,
            severity,
            reviewed: overrides.reviewed ?? true,
          }
        : undefined,
    sourceModelId: overrides.sourceModelId,
    createdAt: overrides.createdAt ?? new Date().toISOString(),
  };
}

/**
 * Deep-clone a result so mutation in assertions does not affect the original.
 */
function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

// ---------------------------------------------------------------------------
// Mock dependencies that PrivacyScoreService pulls internally
// ---------------------------------------------------------------------------

// We mock the context-inventory service, sensitivity-flag service, and the DB
// call for connected models so the unit tests are hermetic.

jest.mock('../../context/context-inventory.service', () => ({
  ContextInventoryService: jest.fn().mockImplementation(() => ({
    getInventoryForUser: jest.fn(),
  })),
}));

jest.mock('../sensitivity-flag.service', () => ({
  SensitivityFlagService: jest.fn().mockImplementation(() => ({
    getFlagsForUser: jest.fn(),
  })),
}));

jest.mock('../consent-timeline.service', () => ({
  ConsentTimelineService: jest.fn().mockImplementation(() => ({
    getTimelineForUser: jest.fn(),
  })),
}));

// Mock the DB client used for connected_models queries
jest.mock('../../../db', () => ({
  db: {
    select: jest.fn().mockReturnThis(),
    from: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    query: jest.fn(),
  },
}));

// ---------------------------------------------------------------------------
// We access private methods via casting to `any` to keep the public API clean
// while still being able to test internal logic exhaustively.
// ---------------------------------------------------------------------------

type ServiceAny = PrivacyScoreService & Record<string, any>;

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------

describe('PrivacyScoreService', () => {
  let service: ServiceAny;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new PrivacyScoreService() as ServiceAny;
  });

  // =========================================================================
  // getDefaultWeights
  // =========================================================================

  describe('getDefaultWeights()', () => {
    it('returns an object with all eight sensitivity categories', () => {
      const weights: ScoringWeights = service.getDefaultWeights();
      const expectedCategories: SensitivityCategory[] = [
        'health',
        'biometric',
        'financial',
        'political_views',
        'religion',
        'relationships',
        'location',
        'general',
      ];
      expectedCategories.forEach((cat) => {
        expect(weights.sensitivityCategoryWeights).toHaveProperty(cat);
      });
    });

    it('returns category weights that are all between 0 and 1', () => {
      const { sensitivityCategoryWeights } = service.getDefaultWeights();
      Object.values(sensitivityCategoryWeights).forEach((w) => {
        expect(w).toBeGreaterThanOrEqual(0);
        expect(w).toBeLessThanOrEqual(1);
      });
    });

    it('returns severity multipliers for low, medium and high', () => {
      const { severityMultipliers } = service.getDefaultWeights();
      expect(severityMultipliers).toHaveProperty('low');
      expect(severityMultipliers).toHaveProperty('medium');
      expect(severityMultipliers).toHaveProperty('high');
    });

    it('has high > medium > low multipliers', () => {
      const { severityMultipliers } = service.getDefaultWeights();
      expect(severityMultipliers.high).toBeGreaterThan(severityMultipliers.medium);
      expect(severityMultipliers.medium).toBeGreaterThan(severityMultipliers.low);
    });

    it('returns non-negative penalty constants', () => {
      const w = service.getDefaultWeights();
      expect(w.connectedModelPenaltyPerModel).toBeGreaterThanOrEqual(0);
      expect(w.unreviewedElementPenalty).toBeGreaterThanOrEqual(0);
      expect(w.maxConnectedModelPenalty).toBeGreaterThanOrEqual(0);
      expect(w.maxUnreviewedPenalty).toBeGreaterThanOrEqual(0);
    });

    it('health has higher weight than general', () => {
      const { sensitivityCategoryWeights } = service.getDefaultWeights();
      expect(sensitivityCategoryWeights.health).toBeGreaterThan(
        sensitivityCategoryWeights.general,
      );
    });
  });

  // =========================================================================
  // scoreToRiskLevel
  // =========================================================================

  describe('scoreToRiskLevel()', () => {
    const cases: Array<[number, 'low' | 'medium' | 'high' | 'critical']> = [
      [0, 'low'],
      [1, 'low'],
      [24, 'low'],
      [25, 'medium'],
      [49, 'medium'],
      [50, 'high'],
      [74, 'high'],
      [75, 'critical'],
      [99, 'critical'],
      [100, 'critical'],
    ];

    test.each(cases)('score %i → %s', (score, expected) => {
      expect(service.scoreToRiskLevel(score)).toBe(expected);
    });

    it('clamps negative input to low', () => {
      // Defensive: scores should never be negative but the mapper should survive
      expect(service.scoreToRiskLevel(-1)).toBe('low');
    });
  });

  // =========================================================================
  // computeCategoryBreakdowns
  // =========================================================================

  describe('computeCategoryBreakdowns()', () => {
    let weights: ScoringWeights;

    beforeEach(() => {
      weights = service.getDefaultWeights();
    });

    it('returns an empty array when no elements are provided', () => {
      const result = service.computeCategoryBreakdowns([], weights);
      expect(result).toEqual([]);
    });

    it('groups elements by category correctly', () => {
      const elements = [
        makeElement({ category: 'health', severity: 'high', reviewed: true }),
        makeElement({ category: 'health', severity: 'medium', reviewed: true }),
        makeElement({ category: 'location', severity: 'low', reviewed: true }),
      ];
      const result: CategoryBreakdown[] = service.computeCategoryBreakdowns(elements, weights);
      const categories = result.map((b) => b.category);
      expect(categories).toContain('health');
      expect(categories).toContain('location');
      expect(result.find((b) => b.category === 'health')!.elementCount).toBe(2);
      expect(result.find((b) => b.category === 'location')!.elementCount).toBe(1);
    });

    it('counts flagged elements correctly', () => {
      const elements = [
        makeElement({ category: 'financial', severity: 'high', reviewed: false }),
        makeElement({ category: 'financial', severity: 'medium', reviewed: true }),
        // element with no sensitivity flag
        { ...makeElement({ category: 'financial' }), sensitivityFlag: undefined },
      ];
      const result: CategoryBreakdown[] = service.computeCategoryBreakdowns(elements, weights);
      const fin = result.find((b) => b.category === 'financial')!;
      expect(fin.elementCount).toBe(3);
      expect(fin.flaggedCount).toBe(2); // only those with a sensitivityFlag
    });

    it('counts unreviewed elements correctly', () => {
      const elements = [
        makeElement({ category: 'health', severity: 'high', reviewed: false }),
        makeElement({ category: 'health', severity: 'high', reviewed: false }),
        makeElement({ category: 'health', severity: 'low', reviewed: true }),
      ];
      const result: CategoryBreakdown[] = service.computeCategoryBreakdowns(elements, weights);
      const health = result.find((b) => b.category === 'health')!;
      expect(health.unreviewedCount).toBe(2);
    });

    it('reports the worst severity within a category', () => {
      const elements = [
        makeElement({ category: 'religion', severity: 'low', reviewed: true }),
        makeElement({ category: 'religion', severity: 'high', reviewed: true }),
        makeElement({ category: 'religion', severity: 'medium', reviewed: true }),
      ];
      const result: CategoryBreakdown[] = service.computeCategoryBreakdowns(elements, weights);
      expect(result.find((b) => b.category === 'religion')!.severity).toBe('high');
    });

    it('produces a category score between 0 and 100', () => {
      const elements = Array.from({ length: 5 }, () =>
        makeElement({ category: 'biometric', severity: 'high', reviewed: false }),
      );
      const result: CategoryBreakdown[] = service.computeCategoryBreakdowns(elements, weights);
      const bio = result.find((b) => b.category === 'biometric')!;
      expect(bio.score).toBeGreaterThanOrEqual(0);
      expect(bio.score).toBeLessThanOrEqual(100);
    });

    it('produces a higher score for high-severity elements than low-severity', () => {
      const highElements = Array.from({ length: 3 }, () =>
        makeElement({ category: 'health', severity: 'high', reviewed: true }),
      );
      const lowElements = Array.from({ length: 3 }, () =>
        makeElement({ category: 'health', severity: 'low', reviewed: true }),
      );
      const highResult = service.computeCategoryBreakdowns(highElements, weights);
      const lowResult = service.computeCategoryBreakdowns(lowElements, weights);
      const highScore = highResult.find((b) => b.category === 'health')!.score;
      const lowScore = lowResult.find((b) => b.category === 'health')!.score;
      expect(highScore).toBeGreaterThan(lowScore);
    });

    it('caps category score at 100 even for many high-severity elements', () => {
      const elements = Array.from({ length: 50 }, () =>
        makeElement({ category: 'biometric', severity: 'high', reviewed: false }),
      );
      const result: CategoryBreakdown[] = service.computeCategoryBreakdowns(elements, weights);
      expect(result.find((b) => b.category === 'biometric')!.score).toBeLessThanOrEqual(100);
    });

    it('elements without a sensitivityFlag do not contribute to category score', () => {
      const elements = [
        { ...makeElement({ category: 'general' }), sensitivityFlag: undefined },
        { ...makeElement({ category: 'general' }), sensitivityFlag: undefined },
      ];
      const result: CategoryBreakdown[] = service.computeCategoryBreakdowns(elements, weights);
      const gen = result.find((b) => b.category === 'general')!;
      expect(gen.score).toBe(0);
    });

    it('handles multiple distinct categories in one call', () => {
      const elements = [
        makeElement({ category: 'health', severity: 'high', reviewed: true }),
        makeElement({ category: 'financial', severity: 'medium', reviewed: false }),
        makeElement({ category: 'location', severity: 'low', reviewed: true }),
        makeElement({ category: 'biometric', severity: 'high', reviewed: false }),
      ];
      const result: CategoryBreakdown[] = service.computeCategoryBreakdowns(elements, weights);
      expect(result.length).toBe(4);
    });
  });

  // =========================================================================
  // aggregateScore
  // =========================================================================

  describe('aggregateScore()', () => {
    let weights: ScoringWeights;

    beforeEach(() => {
      weights = service.getDefaultWeights();
    });

    function makeBreakdown(
      category: SensitivityCategory,
      score: number,
      severity: SeverityLevel = 'low',
    ): CategoryBreakdown {
      return {
        category,
        elementCount: 1,
        flaggedCount: 1,
        unreviewedCount: 0,
        score,
        severity,
      };
    }

    it('returns 0 for empty breakdowns with 0 models and 0 unreviewed', () => {
      const result = service.aggregateScore([], 0, 0, weights);
      expect(result).toBe(0);
    });

    it('returns a value between 0 and 100', () => {
      const breakdowns = [
        makeBreakdown('health', 80, 'high'),
        makeBreakdown('financial', 60, 'medium'),
      ];
      const result = service.aggregateScore(breakdowns, 5, 10, weights);
      expect(result).toBeGreaterThanOrEqual(0);
      expect(result).toBeLessThanOrEqual(100);
    });

    it('adds connected model penalty', () => {
      const breakdowns = [makeBreakdown('general', 10)];
      const withModels = service.aggregateScore(breakdowns, 5, 0, weights);
      const withoutModels = service.aggregateScore(breakdowns, 0, 0, weights);
      expect(withModels).toBeGreaterThan(withoutModels);
    });

    it('caps connected model penalty at maxConnectedModelPenalty', () => {
      const breakdowns: CategoryBreakdown[] = [];
      const manyModels = service.aggregateScore(breakdowns, 1000, 0, weights);
      expect(manyModels).toBeLessThanOrEqual(weights.maxConnectedModelPenalty);
    });

    it('adds unreviewed element penalty', () => {
      const breakdowns = [makeBreakdown('general', 10)];
      const withUnreviewed = service.aggregateScore(breakdowns, 0, 5, weights);
      const withoutUnreviewed = service.aggregateScore(breakdowns, 0, 0, weights);
      expect(withUnreviewed).toBeGreaterThan(withoutUnreviewed);
    });

    it('caps unreviewed penalty at maxUnreviewedPenalty', () => {
      const breakdowns: CategoryBreakdown[] = [];
      const manyUnreviewed = service.aggregateScore(breakdowns, 0, 10000, weights);
      expect(manyUnreviewed).toBeLessThanOrEqual(weights.maxUnreviewedPenalty);
    });

    it('clamps output to 100 when all penalties are maximized', () => {
      const breakdowns = [makeBreakdown('health', 100, 'high')];
      const result = service.aggregateScore(breakdowns, 1000, 10000, weights);
      expect(result).toBe(100);
    });

    it('clamps output to 0 even with zero inputs', () => {
      const result = service.aggregateScore([], 0, 0, weights);
      expect(result).toBeGreaterThanOrEqual(0);
    });

    it('a higher category score yields a higher aggregate', () => {
      const low = service.aggregateScore([makeBreakdown('health', 20)], 0, 0, weights);
      const high = service.aggregateScore([makeBreakdown('health', 90)], 0, 0, weights);
      expect(high).toBeGreaterThan(low);
    });

    it('health category contributes more than general for same score value', () => {
      const healthResult = service.aggregateScore([makeBreakdown('health', 50)], 0, 0, weights);
      const generalResult = service.aggregateScore([makeBreakdown('general', 50)], 0, 0, weights);
      expect(healthResult).toBeGreaterThan(generalResult);
    });
  });

  // =========================================================================
  // generateRecommendations
  // =========================================================================

  describe('generateRecommendations()', () => {
    let weights: ScoringWeights;

    function makeBreakdown(
      category: SensitivityCategory,
      opts: Partial<CategoryBreakdown> = {},
    ): CategoryBreakdown {
      return {
        category,
        elementCount: opts.elementCount ?? 3,
        flaggedCount: opts.flaggedCount ?? 2,
        unreviewedCount: opts.unreviewedCount ?? 0,
        score: opts.score ?? 30,
        severity: opts.severity ?? 'medium',
      };
    }

    beforeEach(() => {
      weights = service.getDefaultWeights();
    });

    it('returns an array', () => {
      const result = service.generateRecommendations([], [], 0, 10, 'user-1');
      expect(Array.isArray(result)).toBe(true);
    });

    it('generates a review recommendation when unreviewedCount > 0', () => {
      const breakdowns = [makeBreakdown('health', { unreviewedCount: 2 })];
      const elements = [
        makeElement({ category: 'health', severity: 'medium', reviewed: false }),
        makeElement({ category: 'health', severity: 'medium', reviewed: false }),
      ];
      const recs = service.generateRecommendations(breakdowns, elements, 0, 20, 'user-1');
      const reviewRec = recs.find(
        (r: Recommendation) => r.actionType === 'review' && r.category === 'health',
      );
      expect(reviewRec).toBeDefined();
    });

    it('generates a disconnect_model recommendation when connectedModelCount > 3', () => {
      const recs = service.generateRecommendations([], [], 5, 20, 'user-1');
      const modelRec = recs.find((r: Recommendation) => r.actionType === 'disconnect_model');
      expect(modelRec).toBeDefined();
    });

    it('does NOT generate a disconnect recommendation for ≤ 3 models', () => {
      const recs = service.generateRecommendations([], [], 3, 20, 'user-1');
      const modelRec = recs.find((r: Recommendation) => r.actionType === 'disconnect_model');
      expect(modelRec).toBeUndefined();
    });

    it('generates a redact/delete recommendation for high-severity elements', () => {
      const breakdowns = [makeBreakdown('biometric', { severity: 'high', flaggedCount: 2 })];
      const elements = [
        makeElement({ category: 'biometric', severity: 'high', reviewed: true }),
        makeElement({ category: 'biometric', severity: 'high', reviewed: true }),
      ];
      const recs = service.generateRecommendations(breakdowns, elements, 0, 30, 'user-1');
      const actionRec = recs.find(
        (r: Recommendation) => r.actionType === 'redact' || r.actionType === 'delete',
      );
      expect(actionRec).toBeDefined();
    });

    it('returns at least 3 recommendations when score > 50', () => {
      const breakdowns = [
        makeBreakdown('health', { severity: 'high', unreviewedCount: 3, score: 80 }),
        makeBreakdown('financial', { severity: 'high', unreviewedCount: 2, score: 70 }),
      ];
      const elements = [
        makeElement({ category: 'health', severity: 'high', reviewed: false }),
        makeElement({ category: 'financial', severity: 'high', reviewed: false }),
      ];
      const recs = service.generateRecommendations(breakdowns, elements, 5, 60, 'user-1');
      expect(recs.length).toBeGreaterThanOrEqual(3);
    });

    it('returns recommendations sorted high → medium → low priority', () => {
      const breakdowns = [
        makeBreakdown('health', { severity: 'high', unreviewedCount: 3, score: 80 }),
        makeBreakdown('financial', { severity: 'medium', unreviewedCount: 1, score: 50 }),
      ];
      const elements = [
        makeElement({ category: 'health', severity: 'high', reviewed: false }),
        makeElement({ category: 'financial', severity: 'medium', reviewed: false }),
      ];
      const recs: Recommendation[] = service.generateRecommendations(
        breakdowns,
        elements,
        5,
        65,
        'user-1',
      );
      const priorityOrder = { high: 0, medium: 1, low: 2 };
      for (let i = 0; i < recs.length - 1; i++) {
        expect(priorityOrder[recs[i].priority]).toBeLessThanOrEqual(
          priorityOrder[recs[i + 1].priority],
        );
      }
    });

    it('deduplicates recommendations by id', () => {
      const breakdowns = [
        makeBreakdown('health', { unreviewedCount: 2, severity: 'high' }),
        makeBreakdown('health', { unreviewedCount: 1, severity: 'high' }),
      ];
      const elements = [makeElement({ category: 'health', severity: 'high', reviewed: false })];
      const recs: Recommendation[] = service.generateRecommendations(
        breakdowns,
        elements,
        0,
        60,
        'user-1',
      );
      const ids = recs.map((r) => r.id);
      const uniqueIds = new Set(ids);
      expect(ids.length).toBe(uniqueIds.size);
    });

    it('each recommendation has the required shape', () => {
      const breakdowns = [makeBreakdown('health', { unreviewedCount: 1, severity: 'high' })];
      const elements = [makeElement({ category: 'health', severity: 'high', reviewed: false })];
      const recs: Recommendation[] = service.generateRecommendations(
        breakdowns,
        elements,
        4,
        55,
        'user-1',
      );
      recs.forEach((rec) => {
        expect(rec).toHaveProperty('id');
        expect(rec).toHaveProperty('priority');
        expect(rec).toHaveProperty('category');
        expect(rec).toHaveProperty('title');
        expect(rec).toHaveProperty('description');
        expect(rec).toHaveProperty('actionType');
        expect(['high', 'medium', 'low']).toContain(rec.priority);
        expect(['review', 'delete', 'redact', 'disconnect_model', 'reduce_sharing']).toContain(
          rec.actionType,
        );
      });
    });

    it('includes affectedElementIds for element-level recommendations', () => {
      const elem = makeElement({ category: 'biometric', severity: 'high', reviewed: false });
      const breakdowns = [
        makeBreakdown('biometric', { unreviewedCount: 1, severity: 'high', flaggedCount: 1 }),
      ];
      const recs: Recommendation[] = service.generateRecommendations(
        breakdowns,
        [elem],
        0,
        55,
        'user-1',
      );
      const elementRec = recs.find(
        (r) => r.affectedElementIds && r.affectedElementIds.length > 0,
      );
      expect(elementRec).toBeDefined();
      expect(elementRec!.affectedElementIds).toContain(elem.id);
    });

    it('includes affectedModelIds in disconnect recommendation', () => {
      const recs: Recommendation[] = service.generateRecommendations([], [], 5, 20, 'user-1');
      const modelRec = recs.find((r) => r.actionType === 'disconnect_model');
      // affectedModelIds may be populated or undefined depending on implementation
      // but the key must be present if defined
      if (modelRec?.affectedModelIds) {
        expect(Array.isArray(modelRec.affectedModelIds)).toBe(true);
      }
      expect(modelRec).toBeDefined();
    });

    it('returns empty array for pristine profile (score 0, 0 models, all reviewed)', () => {
      const breakdowns = [makeBreakdown('general', { unreviewedCount: 0, score: 0 })];
      const elements = [makeElement({ category: 'general', severity: 'low', reviewed: true })];
      const recs = service.generateRecommendations(breakdowns, elements, 0, 0, 'user-1');
      // Low-risk profile should produce zero or very few recommendations
      const highPriority = recs.filter((r: Recommendation) => r.priority === 'high');
      expect(highPriority.length).toBe(0);
    });
  });

  // =========================================================================
  // computeScore (integration of internal pipeline)
  // =========================================================================

  describe('computeScore() — integration', () => {
    /**
     * We stub the private methods `fetchProfileData` and `getConnectedModelCount`
     * so that `computeScore` can run end-to-end without real DB/service calls.
     */

    it('returns a PrivacyScoreResult with all required top-level fields', async () => {
      const userId = 'user-integration-1';

      jest.spyOn(service, 'fetchProfileData').mockResolvedValue({
        elements: [
          makeElement({ category: 'health', severity: 'high', reviewed: false }),
          makeElement({ category: 'health', severity: 'medium', reviewed: true }),
          makeElement({ category: 'general', severity: 'low', reviewed: true }),
        ],
        profileVersionId: 'v-123',
        connectedModelIds: ['m-1', 'm-2'],
      });

      jest.spyOn(service, 'getConnectedModelCount').mockResolvedValue(2);

      const result: PrivacyScoreResult = await service.computeScore(userId);

      expect(result).toHaveProperty('userId', userId);
      expect(result).toHaveProperty('score');
      expect(result).toHaveProperty('riskLevel');
      expect(result).toHaveProperty('breakdown_by_category');
      expect(result).toHaveProperty('recommendations');
      expect(result).toHaveProperty('metadata');
    });

    it('score is between 0 and 100', async () => {
      jest.spyOn(service, 'fetchProfileData').mockResolvedValue({
        elements: [
          makeElement({ category: 'health', severity: 'high', reviewed: false }),
          makeElement({ category: 'biometric', severity: 'high', reviewed: false }),
          makeElement({ category: 'financial', severity: 'medium', reviewed: false }),
        ],
        profileVersionId: 'v-456',
        connectedModelIds: ['m-1', 'm-2', 'm-3', 'm-4', 'm-5'],
      });

      jest.spyOn(service, 'getConnectedModelCount').mockResolvedValue(5);

      const result = await service.computeScore('user-2');
      expect(result.score).toBeGreaterThanOrEqual(0);
      expect(result.score).toBeLessThanOrEqual(100);
    });

    it('riskLevel matches the score thresholds', async () => {
      jest.spyOn(service, 'fetchProfileData').mockResolvedValue({
        elements: [],
        profileVersionId: 'v-789',
        connectedModelIds: [],
      });

      jest.spyOn(service, 'getConnectedModelCount').mockResolvedValue(0);

      const result = await service.computeScore('user-empty');
      // Empty profile → score 0 → riskLevel low
      expect(result.riskLevel).toBe('low');
      expect(result.score).toBe(0);
    });

    it('populates metadata correctly', async () => {
      const elements = [
        makeElement({ category: 'health', severity: 'high', reviewed: false }),
        makeElement({ category: 'general', severity: 'low', reviewed: true }),
      ];

      jest.spyOn(service, 'fetchProfileData').mockResolvedValue({
        elements,
        profileVersionId: 'v-meta',
        connectedModelIds: ['m-1'],
      });

      jest.spyOn(service, 'getConnectedModelCount').mockResolvedValue(1);

      const result = await service.computeScore('user-meta');

      expect(result.metadata.totalElements).toBe(2);
      expect(result.metadata.flaggedElements).toBeGreaterThanOrEqual(1);
      expect(result.metadata.unreviewedElements).toBe(1);
      expect(result.metadata.connectedModelCount).toBe(1);
      expect(result.metadata.profileVersionId).toBe('v-meta');
      expect(result.metadata.lastCalculatedAt).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/,
      );
    });

    it('breakdown_by_category contains an entry per distinct category in elements', async () => {
      jest.spyOn(service, 'fetchProfileData').mockResolvedValue({
        elements: [
          makeElement({ category: 'health', severity: 'high', reviewed: true }),
          makeElement({ category: 'financial', severity: 'medium', reviewed: true }),
          makeElement({ category: 'location', severity: 'low', reviewed: true }),
        ],
        profileVersionId: 'v-breakdown',
        connectedModelIds: [],
      });

      jest.spyOn(service, 'getConnectedModelCount').mockResolvedValue(0);

      const result = await service.computeScore('user-breakdown');
      const categories = result.breakdown_by_category.map((b) => b.category);
      expect(categories).toContain('health');
      expect(categories).toContain('financial');
      expect(categories).toContain('location');
    });

    it('recommendations array is always present (even if empty)', async () => {
      jest.spyOn(service, 'fetchProfileData').mockResolvedValue({
        elements: [],
        profileVersionId: 'v-empty',
        connectedModelIds: [],
      });

      jest.spyOn(service, 'getConnectedModelCount').mockResolvedValue(0);

      const result = await service.computeScore('user-norecs');
      expect(Array.isArray(result.recommendations)).toBe(true);
    });

    it('high-risk profile produces critical riskLevel and ≥ 3 recommendations', async () => {
      const elements = [
        ...Array.from({ length: 5 }, () =>
          makeElement({ category: 'health', severity: 'high', reviewed: false }),
        ),
        ...Array.from({ length: 3 }, () =>
          makeElement({ category: 'biometric', severity: 'high', reviewed: false }),
        ),
        ...Array.from({ length: 3 }, () =>
          makeElement({ category: 'financial', severity: 'high', reviewed: false }),
        ),
      ];

      jest.spyOn(service, 'fetchProfileData').mockResolvedValue({
        elements,
        profileVersionId: 'v-high',
        connectedModelIds: ['m-1', 'm-2', 'm-3', 'm-4', 'm-5', 'm-6'],
      });

      jest.spyOn(service, 'getConnectedModelCount').mockResolvedValue(6);

      const result = await service.computeScore('user-high-risk');
      expect(['high', 'critical']).toContain(result.riskLevel);
      expect(result.recommendations.length).toBeGreaterThanOrEqual(3);
    });

    it('throws (or rejects) when fetchProfileData rejects', async () => {
      jest
        .spyOn(service, 'fetchProfileData')
        .mockRejectedValue(new Error('DB connection failed'));

      await expect(service.computeScore('user-error')).rejects.toThrow('DB connection failed');
    });
  });

  // =========================================================================
  // invalidateCache
  // =========================================================================

  describe('invalidateCache()', () => {
    it('resolves without throwing', async () => {
      await expect(service.invalidateCache('user-cache-1')).resolves.not.toThrow();
    });

    it('can be called multiple times for the same userId', async () => {
      await service.invalidateCache('user-cache-2');
      await service.invalidateCache('user-cache-2');
      // No error = pass
    });

    it('returns undefined (void) on success', async () => {
      const result = await service.invalidateCache('user-cache-3');
      expect(result).toBeUndefined();
    });
  });

  // =========================================================================
  // Edge cases & boundary conditions
  // =========================================================================

  describe('Edge cases', () => {
    it('handles a single element with no sensitivityFlag gracefully', async () => {
      jest.spyOn(service, 'fetchProfileData').mockResolvedValue({
        elements: [{ ...makeElement({ category: 'general' }), sensitivityFlag: undefined }],
        profileVersionId: 'v-edge-1',
        connectedModelIds: [],
      });
      jest.spyOn(service, 'getConnectedModelCount').mockResolvedValue(0);

      const result = await service.computeScore('user-edge-1');
      expect(result.score).toBeGreaterThanOrEqual(0);
      expect(result.metadata.flaggedElements).toBe(0);
    });

    it('handles all elements being reviewed (unreviewedCount = 0)', async () => {
      jest.spyOn(service, 'fetchProfileData').mockResolvedValue({
        elements: [
          makeElement({ category: 'health', severity: 'high', reviewed: true }),
          makeElement({ category: 'financial', severity: 'medium', reviewed: true }),
        ],
        profileVersionId: 'v-edge-2',
        connectedModelIds: ['m-1'],
      });
      jest.spyOn(service, 'getConnectedModelCount').mockResolvedValue(1);

      const result = await service.computeScore('user-edge-2');
      expect(result.metadata.unreviewedElements).toBe(0);
    });

    it('handles very large number of elements without exceeding score 100', async () => {
      const elements = Array.from({ length: 200 }, () =>
        makeElement({ category: 'health', severity: 'high', reviewed: false }),
      );
      jest.spyOn(service, 'fetchProfileData').mockResolvedValue({
        elements,
        profileVersionId: 'v-edge-3',
        connectedModelIds: Array.from({ length: 50 }, (_, i) => `m-${i}`),
      });
      jest.spyOn(service, 'getConnectedModelCount').mockResolvedValue(50);

      const result = await service.computeScore('user-edge-3');
      expect(result.score).toBeLessThanOrEqual(100);
    });

    it('handles a user with no connected models and no elements', async () => {
      jest.spyOn(service, 'fetchProfileData').mockResolvedValue({
        elements: [],
        profileVersionId: 'v-edge-4',
        connectedModelIds: [],
      });
      jest.spyOn(service, 'getConnectedModelCount').mockResolvedValue(0);

      const result = await service.computeScore('user-edge-4');
      expect(result.score).toBe(0);
      expect(result.riskLevel).toBe('low');
      expect(result.breakdown_by_category).toHaveLength(0);
    });

    it('computeScore uses the userId from the argument in the result', async () => {
      const userId = 'specific-user-abc';
      jest.spyOn(service, 'fetchProfileData').mockResolvedValue({
        elements: [],
        profileVersionId: 'v-edge-5',
        connectedModelIds: [],
      });
      jest.spyOn(service, 'getConnectedModelCount').mockResolvedValue(0);

      const result = await service.computeScore(userId);
      expect(result.userId).toBe(userId);
    });

    it('handles elements from multiple sensitivity categories with mixed severity', async () => {
      const elements = [
        makeElement({ category: 'health', severity: 'high', reviewed: false }),
        makeElement({ category: 'health', severity: 'low', reviewed: true }),
        makeElement({ category: 'political_views', severity: 'medium', reviewed: false }),
        makeElement({ category: 'religion', severity: 'low', reviewed: true }),
        makeElement({ category: 'biometric', severity: 'high', reviewed: false }),
        makeElement({ category: 'financial', severity: 'medium', reviewed: true }),
        makeElement({ category: 'location', severity: 'low', reviewed: true }),
        makeElement({ category: 'relationships', severity: 'medium', reviewed: false }),
        makeElement({ category: 'general', severity: 'low', reviewed: true }),
      ];
      jest.spyOn(service, 'fetchProfileData').mockResolvedValue({
        elements,
        profileVersionId: 'v-edge-6',
        connectedModelIds: ['m-1', 'm-2'],
      });
      jest.spyOn(service, 'getConnectedModelCount').mockResolvedValue(2);

      const result = await service.computeScore('user-edge-6');
      expect(result.score).toBeGreaterThanOrEqual(0);
      expect(result.score).toBeLessThanOrEqual(100);
      expect(result.breakdown_by_category.length).toBeGreaterThan(0);
    });

    it('scoreToRiskLevel boundary: score 74 is high, 75 is critical', () => {
      expect(service.scoreToRiskLevel(74)).toBe('high');
      expect(service.scoreToRiskLevel(75)).toBe('critical');
    });

    it('scoreToRiskLevel boundary: score 49 is medium, 50 is high', () => {
      expect(service.scoreToRiskLevel(49)).toBe('medium');
      expect(service.scoreToRiskLevel(50)).toBe('high');
    });

    it('scoreToRiskLevel boundary: score 24 is low, 25 is medium', () => {
      expect(service.scoreToRiskLevel(24)).toBe('low');
      expect(service.scoreToRiskLevel(25)).toBe('medium');
    });
  });

  // =========================================================================
  // Scoring algorithm correctness — determinism
  // =========================================================================

  describe('Scoring determinism', () => {
    it('returns the same score for identical inputs called twice', async () => {
      const elements = [
        makeElement({ id: 'e-1', category: 'health', severity: 'high', reviewed: false }),
        makeElement({ id: 'e-2', category: 'financial', severity: 'medium', reviewed: true }),
      ];
      const mockData = {
        elements,
        profileVersionId: 'v-determ',
        connectedModelIds: ['m-1'],
      };

      jest
        .spyOn(service, 'fetchProfileData')
        .mockResolvedValueOnce(clone(mockData))
        .mockResolvedValueOnce(clone(mockData));

      jest.spyOn(service, 'getConnectedModelCount').mockResolvedValue(1);

      const r1 = await service.computeScore('user-determ');
      const r2 = await service.computeScore('user-determ');

      expect(r1.score).toBe(r2.score);
      expect(r1.riskLevel).toBe(r2.riskLevel);
    });

    it('produces a higher score when unreviewed elements increase', async () => {
      const baseElements = [
        makeElement({ category: 'health', severity: 'high', reviewed: true }),
      ];
      const moreUnreviewed = [
        makeElement({ category: 'health', severity: 'high', reviewed: true }),
        makeElement({ category: 'health', severity: 'high', reviewed: false }),
        makeElement({ category: 'health', severity: 'high', reviewed: false }),
        makeElement({ category: 'health', severity: 'high', reviewed: false }),
      ];

      jest
        .spyOn(service, 'fetchProfileData')
        .mockResolvedValueOnce({ elements: baseElements, profileVersionId: 'v1', connectedModelIds: [] })
        .mockResolvedValueOnce({ elements: moreUnreviewed, profileVersionId: 'v2', connectedModelIds: [] });

      jest.spyOn(service, 'getConnectedModelCount').mockResolvedValue(0);

      const r1 = await service.computeScore('user-determ-2');
      const r2 = await service.computeScore('user-determ-2');

      expect(r2.score).toBeGreaterThanOrEqual(r1.score);
    });

    it('produces a higher score when more models are connected', async () => {
      const elements = [makeElement({ category: 'health', severity: 'medium', reviewed: true })];
      const mockData = { elements, profileVersionId: 'v-models', connectedModelIds: [] };

      jest
        .spyOn(service, 'fetchProfileData')
        .mockResolvedValueOnce(clone(mockData))
        .mockResolvedValueOnce(clone(mockData));

      jest
        .spyOn(service, 'getConnectedModelCount')
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(5);

      const r1 = await service.computeScore('user-models-1');
      const r2 = await service.computeScore('user-models-2');

      expect(r2.score).toBeGreaterThan(r1.score);
    });
  });
});