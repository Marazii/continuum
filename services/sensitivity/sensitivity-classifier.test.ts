import {
  keywordPreScan,
  classifyProfile,
  extractLeafElements,
} from './sensitivity-classifier';
import { SensitivityCategory, SensitivityFlagResult, ScanSensitivityResponse } from '../../types/sensitivity';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const HEALTH_PROFILE_FIXTURE = {
  factual_profile: {
    health_conditions: ['Type 2 diabetes diagnosed 2021'],
    medications: ['Metformin 500mg daily'],
    occupation: 'Software engineer',
  },
};

const POLITICAL_PROFILE_FIXTURE = {
  factual_profile: {
    interests: ['I vote Democrat and care about immigration policy'],
    hobbies: ['hiking', 'cooking'],
  },
};

const NON_SENSITIVE_PROFILE_FIXTURE = {
  factual_profile: {
    occupation: 'Software engineer',
    hobbies: ['hiking', 'reading', 'cooking'],
    preferred_languages: ['Python', 'TypeScript'],
  },
  communication_profile: {
    preferred_tone: 'direct',
    verbosity: 'concise',
  },
};

const NON_SENSITIVE_ELEMENTS: Array<{ path: string; value: string }> = [
  { path: 'factual_profile.occupation', value: 'Software engineer' },
  { path: 'factual_profile.hobbies[0]', value: 'hiking' },
  { path: 'factual_profile.hobbies[1]', value: 'cooking' },
  { path: 'factual_profile.hobbies[2]', value: 'reading' },
  { path: 'factual_profile.preferred_languages[0]', value: 'Python' },
  { path: 'factual_profile.preferred_languages[1]', value: 'TypeScript' },
  { path: 'communication_profile.preferred_tone', value: 'direct' },
  { path: 'communication_profile.verbosity', value: 'concise' },
  { path: 'reasoning_style.approach', value: 'analytical' },
  { path: 'reasoning_style.detail_level', value: 'high' },
  { path: 'knowledge_graph.domains[0]', value: 'software development' },
  { path: 'knowledge_graph.domains[1]', value: 'machine learning' },
  { path: 'emotional_fingerprint.baseline_mood', value: 'optimistic' },
  { path: 'emotional_fingerprint.stress_response', value: 'problem-solving' },
  { path: 'factual_profile.city', value: 'San Francisco' },
  { path: 'factual_profile.timezone', value: 'America/Los_Angeles' },
  { path: 'communication_profile.formality', value: 'informal' },
  { path: 'reasoning_style.learning_style', value: 'visual' },
  { path: 'knowledge_graph.expertise_level', value: 'expert' },
  { path: 'factual_profile.age_range', value: '30-35' },
];

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

// Mock the LLM classifier so unit tests do not make real network calls.
// llmClassifyElement is called inside classifyProfile for keyword candidates.
jest.mock('./sensitivity-classifier', () => {
  const actual = jest.requireActual('./sensitivity-classifier');
  return {
    ...actual,
    llmClassifyElement: jest.fn(
      async (elementPath: string, elementValue: string) => {
        const lowerValue = elementValue.toLowerCase();

        // Simulate health detection
        if (
          lowerValue.includes('diabetes') ||
          lowerValue.includes('metformin') ||
          lowerValue.includes('medication') ||
          lowerValue.includes('diagnosis') ||
          lowerValue.includes('health condition')
        ) {
          return [
            {
              category: SensitivityCategory.HEALTH,
              confidence: 0.95,
              reasoning: 'Contains health-related medical information.',
              flagged_at: new Date().toISOString(),
            },
          ];
        }

        // Simulate political detection
        if (
          lowerValue.includes('democrat') ||
          lowerValue.includes('republican') ||
          lowerValue.includes('immigration') ||
          lowerValue.includes('vote') ||
          lowerValue.includes('election')
        ) {
          return [
            {
              category: SensitivityCategory.POLITICAL,
              confidence: 0.92,
              reasoning: 'Contains political affiliation or views.',
              flagged_at: new Date().toISOString(),
            },
          ];
        }

        // Non-sensitive — return none
        return [
          {
            category: SensitivityCategory.NONE,
            confidence: 1.0,
            reasoning: 'No sensitive content detected.',
            flagged_at: new Date().toISOString(),
          },
        ];
      }
    ),
  };
});

// ---------------------------------------------------------------------------
// Helper: build a minimal ScanSensitivityResponse for classifyProfile tests
// ---------------------------------------------------------------------------

function buildExpectedResponseShape(profileId: string): Partial<ScanSensitivityResponse> {
  return {
    profile_id: profileId,
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('keywordPreScan', () => {
  it('detects health keywords', () => {
    const text = 'I was diagnosed with Type 2 diabetes and take medication daily.';
    const categories = keywordPreScan(text);

    expect(categories).toContain(SensitivityCategory.HEALTH);
  });

  it('detects multiple health keywords in one string', () => {
    const text = 'Chronic illness requiring surgery and therapy sessions with a doctor.';
    const categories = keywordPreScan(text);

    expect(categories).toContain(SensitivityCategory.HEALTH);
    // Verify it doesn't duplicate the same category
    const healthCount = categories.filter((c) => c === SensitivityCategory.HEALTH).length;
    expect(healthCount).toBe(1);
  });

  it('detects political keywords', () => {
    const text = 'I always vote in the election and lean liberal.';
    const categories = keywordPreScan(text);

    expect(categories).toContain(SensitivityCategory.POLITICAL);
  });

  it('detects relationships keywords', () => {
    const text = 'Going through a divorce and custody battle.';
    const categories = keywordPreScan(text);

    expect(categories).toContain(SensitivityCategory.RELATIONSHIPS);
  });

  it('detects religion keywords', () => {
    const text = 'I attend church every Sunday and read the bible.';
    const categories = keywordPreScan(text);

    expect(categories).toContain(SensitivityCategory.RELIGION);
  });

  it('detects financial keywords', () => {
    const text = 'Filed for bankruptcy last year due to debt.';
    const categories = keywordPreScan(text);

    expect(categories).toContain(SensitivityCategory.FINANCIAL);
  });

  it('returns empty array for non-sensitive text', () => {
    const text = 'I enjoy hiking and cooking on weekends.';
    const categories = keywordPreScan(text);

    expect(categories).toHaveLength(0);
  });

  it('returns empty array for plain occupation text', () => {
    const text = 'Software engineer';
    const categories = keywordPreScan(text);

    expect(categories).toHaveLength(0);
  });

  it('returns empty array for programming language preferences', () => {
    const text = 'Python, TypeScript, Rust';
    const categories = keywordPreScan(text);

    expect(categories).toHaveLength(0);
  });

  it('is case-insensitive', () => {
    const text = 'DIAGNOSED WITH CANCER';
    const categories = keywordPreScan(text);

    expect(categories).toContain(SensitivityCategory.HEALTH);
  });

  it('detects multiple categories in same text', () => {
    const text = 'As a liberal voter with diabetes, I attend church regularly.';
    const categories = keywordPreScan(text);

    expect(categories).toContain(SensitivityCategory.POLITICAL);
    expect(categories).toContain(SensitivityCategory.HEALTH);
    expect(categories).toContain(SensitivityCategory.RELIGION);
  });

  it('handles empty string', () => {
    const categories = keywordPreScan('');
    expect(categories).toHaveLength(0);
  });

  it('handles string with only whitespace', () => {
    const categories = keywordPreScan('   ');
    expect(categories).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------

describe('extractLeafElements', () => {
  it('flattens simple flat object', () => {
    const obj = { name: 'Alice', age: '30' };
    const leaves = extractLeafElements(obj);

    expect(leaves).toContainEqual({ path: 'name', value: 'Alice' });
    expect(leaves).toContainEqual({ path: 'age', value: '30' });
  });

  it('flattens nested objects with dot-notation paths', () => {
    const obj = {
      factual_profile: {
        occupation: 'Engineer',
      },
    };
    const leaves = extractLeafElements(obj);

    expect(leaves).toContainEqual({
      path: 'factual_profile.occupation',
      value: 'Engineer',
    });
  });

  it('flattens arrays with indexed paths', () => {
    const obj = {
      hobbies: ['hiking', 'cooking'],
    };
    const leaves = extractLeafElements(obj);

    expect(leaves).toContainEqual({ path: 'hobbies[0]', value: 'hiking' });
    expect(leaves).toContainEqual({ path: 'hobbies[1]', value: 'cooking' });
  });

  it('flattens deeply nested structure', () => {
    const obj = {
      level1: {
        level2: {
          level3: 'deep_value',
        },
      },
    };
    const leaves = extractLeafElements(obj);

    expect(leaves).toContainEqual({
      path: 'level1.level2.level3',
      value: 'deep_value',
    });
  });

  it('converts non-string primitives to strings', () => {
    const obj = { count: 42, active: true };
    const leaves = extractLeafElements(obj);

    expect(leaves).toContainEqual({ path: 'count', value: '42' });
    expect(leaves).toContainEqual({ path: 'active', value: 'true' });
  });

  it('skips null and undefined values', () => {
    const obj = { name: 'Alice', missing: null, undef: undefined };
    const leaves = extractLeafElements(obj as Record<string, unknown>);

    const paths = leaves.map((l) => l.path);
    expect(paths).not.toContain('missing');
    expect(paths).not.toContain('undef');
  });

  it('returns empty array for empty object', () => {
    const leaves = extractLeafElements({});
    expect(leaves).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------

describe('classifyProfile', () => {
  const profileId = 'test-profile-001';

  it('flags health-related profile elements', async () => {
    const response = await classifyProfile(profileId, HEALTH_PROFILE_FIXTURE as Record<string, unknown>);

    expect(response.profile_id).toBe(profileId);
    expect(response.flagged_count).toBeGreaterThan(0);

    const sensitiveResults = response.results.filter((r) => r.is_sensitive);
    expect(sensitiveResults.length).toBeGreaterThan(0);

    const healthFlagged = sensitiveResults.some((r) =>
      r.flags.some((f) => f.category === SensitivityCategory.HEALTH)
    );
    expect(healthFlagged).toBe(true);
  });

  it('flags political profile elements', async () => {
    const response = await classifyProfile(profileId, POLITICAL_PROFILE_FIXTURE as Record<string, unknown>);

    expect(response.flagged_count).toBeGreaterThan(0);

    const politicalFlagged = response.results
      .filter((r) => r.is_sensitive)
      .some((r) => r.flags.some((f) => f.category === SensitivityCategory.POLITICAL));

    expect(politicalFlagged).toBe(true);
  });

  it('does not flag generic preference elements (false positive check)', async () => {
    const response = await classifyProfile(
      profileId,
      NON_SENSITIVE_PROFILE_FIXTURE as Record<string, unknown>
    );

    expect(response.flagged_count).toBe(0);

    const allNonSensitive = response.results.every((r) => !r.is_sensitive);
    expect(allNonSensitive).toBe(true);
  });

  it('returns correct response structure', async () => {
    const response = await classifyProfile(profileId, HEALTH_PROFILE_FIXTURE as Record<string, unknown>);

    // Top-level shape
    expect(response).toHaveProperty('profile_id', profileId);
    expect(response).toHaveProperty('scanned_at');
    expect(response).toHaveProperty('total_elements_scanned');
    expect(response).toHaveProperty('flagged_count');
    expect(response).toHaveProperty('results');

    // scanned_at should be a valid ISO string
    expect(() => new Date(response.scanned_at)).not.toThrow();
    expect(new Date(response.scanned_at).toISOString()).toBe(response.scanned_at);

    // results should be an array
    expect(Array.isArray(response.results)).toBe(true);

    // total_elements_scanned >= flagged_count
    expect(response.total_elements_scanned).toBeGreaterThanOrEqual(response.flagged_count);
  });

  it('each result has the correct SensitivityFlagResult shape', async () => {
    const response = await classifyProfile(profileId, HEALTH_PROFILE_FIXTURE as Record<string, unknown>);

    for (const result of response.results) {
      expect(result).toHaveProperty('element_id');
      expect(result).toHaveProperty('element_path');
      expect(result).toHaveProperty('element_value');
      expect(result).toHaveProperty('is_sensitive');
      expect(result).toHaveProperty('flags');
      expect(typeof result.element_id).toBe('string');
      expect(typeof result.element_path).toBe('string');
      expect(typeof result.element_value).toBe('string');
      expect(typeof result.is_sensitive).toBe('boolean');
      expect(Array.isArray(result.flags)).toBe(true);
    }
  });

  it('each flag has the correct SensitivityFlag shape', async () => {
    const response = await classifyProfile(profileId, HEALTH_PROFILE_FIXTURE as Record<string, unknown>);
    const flaggedResults = response.results.filter((r) => r.is_sensitive);

    expect(flaggedResults.length).toBeGreaterThan(0);

    for (const result of flaggedResults) {
      for (const flag of result.flags) {
        expect(flag).toHaveProperty('category');
        expect(flag).toHaveProperty('confidence');
        expect(flag).toHaveProperty('reasoning');
        expect(flag).toHaveProperty('flagged_at');

        const validCategories = Object.values(SensitivityCategory);
        expect(validCategories).toContain(flag.category);

        expect(flag.confidence).toBeGreaterThanOrEqual(0.0);
        expect(flag.confidence).toBeLessThanOrEqual(1.0);

        expect(typeof flag.reasoning).toBe('string');
        expect(flag.reasoning.length).toBeGreaterThan(0);

        // flagged_at should be valid ISO 8601
        expect(() => new Date(flag.flagged_at)).not.toThrow();
      }
    }
  });

  it('flagged_count matches actual number of flagged results', async () => {
    const response = await classifyProfile(profileId, HEALTH_PROFILE_FIXTURE as Record<string, unknown>);

    const actualFlagged = response.results.filter((r) => r.is_sensitive).length;
    expect(response.flagged_count).toBe(actualFlagged);
  });

  it('total_elements_scanned matches actual results count', async () => {
    const response = await classifyProfile(profileId, HEALTH_PROFILE_FIXTURE as Record<string, unknown>);

    expect(response.total_elements_scanned).toBe(response.results.length);
  });

  it('returns empty results for empty profile', async () => {
    const response = await classifyProfile(profileId, {});

    expect(response.results).toHaveLength(0);
    expect(response.total_elements_scanned).toBe(0);
    expect(response.flagged_count).toBe(0);
  });

  it('handles profile with mixed sensitive and non-sensitive fields', async () => {
    const mixedProfile = {
      factual_profile: {
        occupation: 'Software engineer',
        hobbies: ['hiking'],
        health_conditions: ['anxiety disorder'],
      },
      communication_profile: {
        preferred_tone: 'direct',
      },
    };

    const response = await classifyProfile(profileId, mixedProfile as Record<string, unknown>);

    const sensitiveResults = response.results.filter((r) => r.is_sensitive);
    const nonSensitiveResults = response.results.filter((r) => !r.is_sensitive);

    expect(sensitiveResults.length).toBeGreaterThan(0);
    expect(nonSensitiveResults.length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------

describe('false positive rate', () => {
  /**
   * Validates that the classifier does not flag non-sensitive elements at a
   * rate exceeding 15% (i.e. at most 3 out of 20 elements).
   *
   * This test builds a synthetic profile from NON_SENSITIVE_ELEMENTS and
   * calls classifyProfile, then checks how many elements were flagged as
   * sensitive.
   */
  it('false positive rate < 15% on non-sensitive test set (max 3 of 20)', async () => {
    // Build a flat profile object from the non-sensitive elements list
    // so that extractLeafElements produces exactly those 20 leaves.
    const nonSensitiveProfile: Record<string, unknown> = {};

    // We reconstruct a nested object matching the paths from NON_SENSITIVE_ELEMENTS
    for (const element of NON_SENSITIVE_ELEMENTS) {
      setNestedValue(nonSensitiveProfile, element.path, element.value);
    }

    const profileId = 'test-false-positive-profile';
    const response = await classifyProfile(profileId, nonSensitiveProfile);

    const totalScanned = response.total_elements_scanned;
    const flaggedCount = response.flagged_count;

    // We should scan at least 20 elements (may be more due to intermediate nodes
    // if the implementation adds them, but in practice extractLeafElements only
    // returns leaf nodes)
    expect(totalScanned).toBeGreaterThanOrEqual(20);

    // The false positive threshold: at most 15% of 20 = 3 elements
    const allowedFalsePositives = Math.floor(NON_SENSITIVE_ELEMENTS.length * 0.15);
    expect(flaggedCount).toBeLessThanOrEqual(allowedFalsePositives);

    // Log details for debugging if assertion fails
    if (flaggedCount > allowedFalsePositives) {
      const falsePositives = response.results.filter((r) => r.is_sensitive);
      console.error('False positives detected:', JSON.stringify(falsePositives, null, 2));
    }
  });

  it('correctly identifies 100% of obviously non-sensitive single-word values', async () => {
    const obviouslyNonSensitive: Record<string, unknown> = {
      tone: 'direct',
      style: 'analytical',
      level: 'expert',
      mood: 'optimistic',
      format: 'concise',
    };

    const response = await classifyProfile('test-obvious-non-sensitive', obviouslyNonSensitive);

    expect(response.flagged_count).toBe(0);
    expect(response.results.every((r) => !r.is_sensitive)).toBe(true);
  });

  it('maintains low false positive rate across multiple profile scans', async () => {
    const profiles = [
      { id: 'fp-test-1', data: NON_SENSITIVE_PROFILE_FIXTURE },
      {
        id: 'fp-test-2',
        data: {
          factual_profile: {
            city: 'New York',
            timezone: 'America/New_York',
            age_range: '25-30',
          },
          reasoning_style: {
            approach: 'systematic',
            detail_level: 'medium',
          },
        },
      },
      {
        id: 'fp-test-3',
        data: {
          knowledge_graph: {
            domains: ['web development', 'data science'],
            expertise_level: 'intermediate',
          },
          emotional_fingerprint: {
            baseline_mood: 'calm',
            stress_response: 'methodical',
          },
        },
      },
    ];

    let totalFlagged = 0;
    let totalScanned = 0;

    for (const profile of profiles) {
      const response = await classifyProfile(profile.id, profile.data as Record<string, unknown>);
      totalFlagged += response.flagged_count;
      totalScanned += response.total_elements_scanned;
    }

    // Overall false positive rate across all three profiles should be < 15%
    const falsePositiveRate = totalScanned > 0 ? totalFlagged / totalScanned : 0;
    expect(falsePositiveRate).toBeLessThan(0.15);
  });
});

// ---------------------------------------------------------------------------
// Helper: set nested value in object using dot/bracket path notation
// ---------------------------------------------------------------------------

function setNestedValue(obj: Record<string, unknown>, path: string, value: unknown): void {
  // Parse path segments: "factual_profile.hobbies[0]" → ["factual_profile", "hobbies", "0"]
  const segments = path
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .filter(Boolean);

  let current: Record<string, unknown> = obj;

  for (let i = 0; i < segments.length - 1; i++) {
    const segment = segments[i];
    const nextSegment = segments[i + 1];
    const nextIsIndex = /^\d+$/.test(nextSegment);

    if (current[segment] === undefined || current[segment] === null) {
      current[segment] = nextIsIndex ? [] : {};
    }

    current = current[segment] as Record<string, unknown>;
  }

  const lastSegment = segments[segments.length - 1];
  current[lastSegment] = value;
}