import { flattenObject, computeDiff, diffProfiles } from '../services/diffService';
import { ProfileDiff, DiffEntry } from '../types/diff';

// ---------------------------------------------------------------------------
// Fixture data – mirrors the five LMEF dimensions
// ---------------------------------------------------------------------------

const baseSourceData: Record<string, unknown> = {
  factual_profile: {
    name: 'Alice',
    age: 30,
    occupation: 'Engineer',
    location: {
      city: 'Tel Aviv',
      country: 'Israel',
    },
  },
  reasoning_style: {
    primary: 'analytical',
    secondary: 'creative',
    traits: ['logical', 'systematic'],
  },
  communication_profile: {
    tone: 'formal',
    verbosity: 'concise',
    preferred_channels: ['email', 'slack'],
  },
  knowledge_graph: {
    domains: ['software', 'mathematics'],
    expertise_level: 'expert',
    sub_domains: {
      software: ['backend', 'distributed-systems'],
    },
  },
  emotional_fingerprint: {
    baseline_mood: 'neutral',
    stress_response: 'methodical',
    empathy_score: 0.8,
  },
  privacy_metadata: {
    encrypted_fields: ['name', 'age'],
    consent_level: 'full',
    last_updated: '2024-01-01T00:00:00Z',
  },
};

const baseTargetData: Record<string, unknown> = {
  factual_profile: {
    name: 'Alice',
    age: 30,
    occupation: 'Engineer',
    location: {
      city: 'Tel Aviv',
      country: 'Israel',
    },
  },
  reasoning_style: {
    primary: 'analytical',
    secondary: 'creative',
    traits: ['logical', 'systematic'],
  },
  communication_profile: {
    tone: 'formal',
    verbosity: 'concise',
    preferred_channels: ['email', 'slack'],
  },
  knowledge_graph: {
    domains: ['software', 'mathematics'],
    expertise_level: 'expert',
    sub_domains: {
      software: ['backend', 'distributed-systems'],
    },
  },
  emotional_fingerprint: {
    baseline_mood: 'neutral',
    stress_response: 'methodical',
    empathy_score: 0.8,
  },
  privacy_metadata: {
    encrypted_fields: ['name', 'age'],
    consent_level: 'full',
    last_updated: '2024-01-01T00:00:00Z',
  },
};

// ---------------------------------------------------------------------------
// Helper – deep clone so individual tests can mutate safely
// ---------------------------------------------------------------------------

function clone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

// ---------------------------------------------------------------------------
// describe('flattenObject')
// ---------------------------------------------------------------------------

describe('flattenObject', () => {
  it('flattens a nested object to dot-notation keys', () => {
    const input: Record<string, unknown> = {
      factual_profile: {
        name: 'Alice',
        location: {
          city: 'Tel Aviv',
        },
      },
    };

    const result = flattenObject(input);

    expect(result).toHaveProperty('factual_profile.name', 'Alice');
    expect(result).toHaveProperty('factual_profile.location.city', 'Tel Aviv');
  });

  it('flattens multiple top-level dimensions', () => {
    const input: Record<string, unknown> = {
      factual_profile: { name: 'Bob' },
      reasoning_style: { primary: 'intuitive' },
    };

    const result = flattenObject(input);

    expect(result).toHaveProperty('factual_profile.name', 'Bob');
    expect(result).toHaveProperty('reasoning_style.primary', 'intuitive');
  });

  it('treats arrays as atomic values and does not recurse into them', () => {
    const input: Record<string, unknown> = {
      reasoning_style: {
        traits: ['logical', 'systematic'],
      },
    };

    const result = flattenObject(input);

    // The key should exist as a single entry with the array as its value
    expect(result).toHaveProperty('reasoning_style.traits');
    expect(result['reasoning_style.traits']).toEqual(['logical', 'systematic']);

    // There should NOT be indexed sub-keys like reasoning_style.traits.0
    expect(result).not.toHaveProperty('reasoning_style.traits.0');
    expect(result).not.toHaveProperty('reasoning_style.traits.1');
  });

  it('excludes all privacy_metadata keys entirely', () => {
    const input: Record<string, unknown> = {
      factual_profile: { name: 'Alice' },
      privacy_metadata: {
        encrypted_fields: ['name'],
        consent_level: 'full',
        nested: { deep: 'secret' },
      },
    };

    const result = flattenObject(input);

    const keys = Object.keys(result);
    const privacyKeys = keys.filter((k) => k.startsWith('privacy_metadata'));
    expect(privacyKeys).toHaveLength(0);
  });

  it('handles null values as atomic (does not recurse)', () => {
    const input: Record<string, unknown> = {
      factual_profile: {
        name: null,
        location: null,
      },
    };

    const result = flattenObject(input);

    expect(result).toHaveProperty('factual_profile.name', null);
    expect(result).toHaveProperty('factual_profile.location', null);
  });

  it('handles deeply nested objects', () => {
    const input: Record<string, unknown> = {
      knowledge_graph: {
        sub_domains: {
          software: {
            backend: {
              framework: 'express',
            },
          },
        },
      },
    };

    const result = flattenObject(input);

    expect(result).toHaveProperty(
      'knowledge_graph.sub_domains.software.backend.framework',
      'express'
    );
  });

  it('handles a flat (non-nested) object', () => {
    const input: Record<string, unknown> = {
      emotional_fingerprint: {
        empathy_score: 0.8,
        baseline_mood: 'neutral',
      },
    };

    const result = flattenObject(input);

    expect(result).toHaveProperty('emotional_fingerprint.empathy_score', 0.8);
    expect(result).toHaveProperty('emotional_fingerprint.baseline_mood', 'neutral');
  });

  it('returns an empty object when given an empty input', () => {
    const result = flattenObject({});
    expect(result).toEqual({});
  });

  it('handles numeric and boolean values correctly', () => {
    const input: Record<string, unknown> = {
      factual_profile: {
        age: 30,
        active: true,
        score: 0,
      },
    };

    const result = flattenObject(input);

    expect(result['factual_profile.age']).toBe(30);
    expect(result['factual_profile.active']).toBe(true);
    expect(result['factual_profile.score']).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// describe('computeDiff')
// ---------------------------------------------------------------------------

describe('computeDiff', () => {
  it('returns an addition when a key exists in source but not in target', () => {
    const sourceFlat: Record<string, unknown> = {
      'factual_profile.name': 'Alice',
      'factual_profile.nickname': 'Ali', // only in source
    };
    const targetFlat: Record<string, unknown> = {
      'factual_profile.name': 'Alice',
    };

    const { additions, modifications, deletions } = computeDiff(sourceFlat, targetFlat);

    expect(additions).toHaveLength(1);
    expect(additions[0].field).toBe('factual_profile.nickname');
    expect(additions[0].sourceValue).toBe('Ali');
    expect(additions[0].targetValue).toBeUndefined();
    expect(modifications).toHaveLength(0);
    expect(deletions).toHaveLength(0);
  });

  it('returns a deletion when a key exists in target but not in source', () => {
    const sourceFlat: Record<string, unknown> = {
      'factual_profile.name': 'Alice',
    };
    const targetFlat: Record<string, unknown> = {
      'factual_profile.name': 'Alice',
      'factual_profile.legacy_id': 'xyz-001', // only in target
    };

    const { additions, modifications, deletions } = computeDiff(sourceFlat, targetFlat);

    expect(deletions).toHaveLength(1);
    expect(deletions[0].field).toBe('factual_profile.legacy_id');
    expect(deletions[0].sourceValue).toBeUndefined();
    expect(deletions[0].targetValue).toBe('xyz-001');
    expect(additions).toHaveLength(0);
    expect(modifications).toHaveLength(0);
  });

  it('returns a modification when a key exists in both but values differ', () => {
    const sourceFlat: Record<string, unknown> = {
      'factual_profile.name': 'Alice Updated',
    };
    const targetFlat: Record<string, unknown> = {
      'factual_profile.name': 'Alice',
    };

    const { additions, modifications, deletions } = computeDiff(sourceFlat, targetFlat);

    expect(modifications).toHaveLength(1);
    expect(modifications[0].field).toBe('factual_profile.name');
    expect(modifications[0].sourceValue).toBe('Alice Updated');
    expect(modifications[0].targetValue).toBe('Alice');
    expect(additions).toHaveLength(0);
    expect(deletions).toHaveLength(0);
  });

  it('returns empty arrays when source and target are identical', () => {
    const flat: Record<string, unknown> = {
      'factual_profile.name': 'Alice',
      'factual_profile.age': 30,
      'reasoning_style.primary': 'analytical',
    };

    const { additions, modifications, deletions } = computeDiff(flat, { ...flat });

    expect(additions).toHaveLength(0);
    expect(modifications).toHaveLength(0);
    expect(deletions).toHaveLength(0);
  });

  it('does not return an entry when values are equal (including objects serialized to same JSON)', () => {
    const sourceFlat: Record<string, unknown> = {
      'knowledge_graph.domains': ['software', 'mathematics'],
    };
    const targetFlat: Record<string, unknown> = {
      'knowledge_graph.domains': ['software', 'mathematics'],
    };

    const { additions, modifications, deletions } = computeDiff(sourceFlat, targetFlat);

    expect(additions).toHaveLength(0);
    expect(modifications).toHaveLength(0);
    expect(deletions).toHaveLength(0);
  });

  it('detects array modifications when array contents differ', () => {
    const sourceFlat: Record<string, unknown> = {
      'knowledge_graph.domains': ['software', 'mathematics', 'physics'],
    };
    const targetFlat: Record<string, unknown> = {
      'knowledge_graph.domains': ['software', 'mathematics'],
    };

    const { modifications } = computeDiff(sourceFlat, targetFlat);

    expect(modifications).toHaveLength(1);
    expect(modifications[0].field).toBe('knowledge_graph.domains');
    expect(modifications[0].sourceValue).toEqual(['software', 'mathematics', 'physics']);
    expect(modifications[0].targetValue).toEqual(['software', 'mathematics']);
  });

  it('output arrays are sorted alphabetically by field name', () => {
    const sourceFlat: Record<string, unknown> = {
      'factual_profile.name': 'Alice',
      'factual_profile.age': 30,
      'reasoning_style.secondary': 'creative',
      'emotional_fingerprint.empathy_score': 0.9, // modified
    };
    const targetFlat: Record<string, unknown> = {
      'factual_profile.name': 'Bob', // modified
      'factual_profile.age': 25,   // modified
      'emotional_fingerprint.empathy_score': 0.8, // modified
    };

    const { additions, modifications } = computeDiff(sourceFlat, targetFlat);

    // additions: reasoning_style.secondary (in source, not in target)
    expect(additions).toHaveLength(1);
    expect(additions[0].field).toBe('reasoning_style.secondary');

    // modifications sorted alphabetically
    const modFields = modifications.map((m) => m.field);
    const sortedModFields = [...modFields].sort();
    expect(modFields).toEqual(sortedModFields);

    expect(modFields).toContain('emotional_fingerprint.empathy_score');
    expect(modFields).toContain('factual_profile.age');
    expect(modFields).toContain('factual_profile.name');
  });

  it('correctly assigns dimension from the top-level key prefix', () => {
    const sourceFlat: Record<string, unknown> = {
      'factual_profile.nickname': 'Ali',
      'emotional_fingerprint.stress_response': 'calm',
    };
    const targetFlat: Record<string, unknown> = {};

    const { additions } = computeDiff(sourceFlat, targetFlat);

    const nickEntry = additions.find((a) => a.field === 'factual_profile.nickname');
    expect(nickEntry).toBeDefined();
    expect(nickEntry!.dimension).toBe('factual_profile');

    const stressEntry = additions.find((a) => a.field === 'emotional_fingerprint.stress_response');
    expect(stressEntry).toBeDefined();
    expect(stressEntry!.dimension).toBe('emotional_fingerprint');
  });

  it('handles null values in both source and target (equal nulls → no diff)', () => {
    const sourceFlat: Record<string, unknown> = {
      'factual_profile.nickname': null,
    };
    const targetFlat: Record<string, unknown> = {
      'factual_profile.nickname': null,
    };

    const { additions, modifications, deletions } = computeDiff(sourceFlat, targetFlat);

    expect(additions).toHaveLength(0);
    expect(modifications).toHaveLength(0);
    expect(deletions).toHaveLength(0);
  });

  it('treats null vs non-null as a modification', () => {
    const sourceFlat: Record<string, unknown> = {
      'factual_profile.nickname': 'Ali',
    };
    const targetFlat: Record<string, unknown> = {
      'factual_profile.nickname': null,
    };

    const { modifications } = computeDiff(sourceFlat, targetFlat);

    expect(modifications).toHaveLength(1);
    expect(modifications[0].sourceValue).toBe('Ali');
    expect(modifications[0].targetValue).toBeNull();
  });

  it('handles empty source and non-empty target (all deletions)', () => {
    const sourceFlat: Record<string, unknown> = {};
    const targetFlat: Record<string, unknown> = {
      'factual_profile.name': 'Alice',
      'factual_profile.age': 30,
    };

    const { additions, modifications, deletions } = computeDiff(sourceFlat, targetFlat);

    expect(additions).toHaveLength(0);
    expect(modifications).toHaveLength(0);
    expect(deletions).toHaveLength(2);

    const fields = deletions.map((d) => d.field).sort();
    expect(fields).toEqual(['factual_profile.age', 'factual_profile.name']);
  });

  it('handles non-empty source and empty target (all additions)', () => {
    const sourceFlat: Record<string, unknown> = {
      'factual_profile.name': 'Alice',
      'factual_profile.age': 30,
    };
    const targetFlat: Record<string, unknown> = {};

    const { additions, modifications, deletions } = computeDiff(sourceFlat, targetFlat);

    expect(additions).toHaveLength(2);
    expect(modifications).toHaveLength(0);
    expect(deletions).toHaveLength(0);

    const fields = additions.map((a) => a.field).sort();
    expect(fields).toEqual(['factual_profile.age', 'factual_profile.name']);
  });
});

// ---------------------------------------------------------------------------
// describe('diffProfiles')
// ---------------------------------------------------------------------------

describe('diffProfiles', () => {
  const sourceId = 'aaaa0000-0000-0000-0000-000000000001';
  const targetId = 'bbbb0000-0000-0000-0000-000000000002';

  it('returns a ProfileDiff with the correct shape and all required fields', () => {
    const result = diffProfiles({
      sourceProfileId: sourceId,
      sourceVersion: 1,
      sourceData: clone(baseSourceData),
      targetProfileId: targetId,
      targetVersion: 2,
      targetData: clone(baseTargetData),
    });

    expect(result).toHaveProperty('sourceProfileId', sourceId);
    expect(result).toHaveProperty('targetProfileId', targetId);
    expect(result).toHaveProperty('sourceVersion', 1);
    expect(result).toHaveProperty('targetVersion', 2);
    expect(result).toHaveProperty('generatedAt');
    expect(result).toHaveProperty('additions');
    expect(result).toHaveProperty('modifications');
    expect(result).toHaveProperty('deletions');
    expect(result).toHaveProperty('summary');
    expect(result.summary).toHaveProperty('totalChanges');
    expect(result.summary).toHaveProperty('additionCount');
    expect(result.summary).toHaveProperty('modificationCount');
    expect(result.summary).toHaveProperty('deletionCount');
    expect(Array.isArray(result.additions)).toBe(true);
    expect(Array.isArray(result.modifications)).toBe(true);
    expect(Array.isArray(result.deletions)).toBe(true);
  });

  it('summary counts match the actual array lengths', () => {
    const sourceData = clone(baseSourceData) as Record<string, unknown>;
    const targetData = clone(baseTargetData) as Record<string, unknown>;

    // Introduce some deliberate changes
    (sourceData.factual_profile as Record<string, unknown>).nickname = 'Ali'; // addition
    (sourceData.factual_profile as Record<string, unknown>).name = 'Alice M.'; // modification
    delete (targetData.emotional_fingerprint as Record<string, unknown>).stress_response; // deletion (target lacks it — wait, diff is source vs target, deletion means target has it, source doesn't)
    // Actually: deletion = target has it, source doesn't. Let's add something to target only.
    (targetData.factual_profile as Record<string, unknown>).legacy_id = 'old-001'; // deletion

    const result = diffProfiles({
      sourceProfileId: sourceId,
      sourceVersion: 3,
      sourceData,
      targetProfileId: targetId,
      targetVersion: 1,
      targetData,
    });

    expect(result.summary.additionCount).toBe(result.additions.length);
    expect(result.summary.modificationCount).toBe(result.modifications.length);
    expect(result.summary.deletionCount).toBe(result.deletions.length);
    expect(result.summary.totalChanges).toBe(
      result.additions.length + result.modifications.length + result.deletions.length
    );
  });

  it('returns empty arrays and zero counts when profiles are identical', () => {
    const result = diffProfiles({
      sourceProfileId: sourceId,
      sourceVersion: 1,
      sourceData: clone(baseSourceData),
      targetProfileId: targetId,
      targetVersion: 1,
      targetData: clone(baseTargetData),
    });

    expect(result.additions).toHaveLength(0);
    expect(result.modifications).toHaveLength(0);
    expect(result.deletions).toHaveLength(0);
    expect(result.summary.totalChanges).toBe(0);
    expect(result.summary.additionCount).toBe(0);
    expect(result.summary.modificationCount).toBe(0);
    expect(result.summary.deletionCount).toBe(0);
  });

  it('generatedAt is a valid ISO 8601 string', () => {
    const result = diffProfiles({
      sourceProfileId: sourceId,
      sourceVersion: 1,
      sourceData: clone(baseSourceData),
      targetProfileId: targetId,
      targetVersion: 1,
      targetData: clone(baseTargetData),
    });

    const date = new Date(result.generatedAt);
    expect(isNaN(date.getTime())).toBe(false);
    // ISO 8601: should contain 'T' and end with 'Z' or timezone offset
    expect(result.generatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
  });

  it('does not include any privacy_metadata fields in the diff', () => {
    const sourceData = clone(baseSourceData) as Record<string, unknown>;
    const targetData = clone(baseTargetData) as Record<string, unknown>;

    // Change privacy_metadata in source — should NOT appear in diff
    (sourceData.privacy_metadata as Record<string, unknown>).consent_level = 'minimal';
    (sourceData.privacy_metadata as Record<string, unknown>).new_secret = 'top-secret';

    const result = diffProfiles({
      sourceProfileId: sourceId,
      sourceVersion: 2,
      sourceData,
      targetProfileId: targetId,
      targetVersion: 2,
      targetData,
    });

    const allEntries: DiffEntry[] = [
      ...result.additions,
      ...result.modifications,
      ...result.deletions,
    ];

    const privacyEntries = allEntries.filter((e) =>
      e.field.startsWith('privacy_metadata')
    );
    expect(privacyEntries).toHaveLength(0);
  });

  it('correctly identifies an addition across nested dimensions', () => {
    const sourceData = clone(baseSourceData) as Record<string, unknown>;
    const targetData = clone(baseTargetData) as Record<string, unknown>;

    // Add a new nested field in source that doesn't exist in target
    (sourceData.factual_profile as Record<string, unknown>).middle_name = 'Jo';

    const result = diffProfiles({
      sourceProfileId: sourceId,
      sourceVersion: 1,
      sourceData,
      targetProfileId: targetId,
      targetVersion: 1,
      targetData,
    });

    const addition = result.additions.find(
      (a) => a.field === 'factual_profile.middle_name'
    );
    expect(addition).toBeDefined();
    expect(addition!.sourceValue).toBe('Jo');
    expect(addition!.targetValue).toBeUndefined();
    expect(addition!.dimension).toBe('factual_profile');
  });

  it('correctly identifies a modification in a nested field', () => {
    const sourceData = clone(baseSourceData) as Record<string, unknown>;
    const targetData = clone(baseTargetData) as Record<string, unknown>;

    // Modify a deeply nested value
    ((sourceData.factual_profile as Record<string, unknown>).location as Record<string, unknown>).city =
      'Haifa';

    const result = diffProfiles({
      sourceProfileId: sourceId,
      sourceVersion: 1,
      sourceData,
      targetProfileId: targetId,
      targetVersion: 1,
      targetData,
    });

    const modification = result.modifications.find(
      (m) => m.field === 'factual_profile.location.city'
    );
    expect(modification).toBeDefined();
    expect(modification!.sourceValue).toBe('Haifa');
    expect(modification!.targetValue).toBe('Tel Aviv');
    expect(modification!.dimension).toBe('factual_profile');
  });

  it('correctly identifies a deletion when target has a field source does not', () => {
    const sourceData = clone(baseSourceData) as Record<string, unknown>;
    const targetData = clone(baseTargetData) as Record<string, unknown>;

    // Add a field to target that source doesn't have
    (targetData.reasoning_style as Record<string, unknown>).tertiary = 'pragmatic';

    const result = diffProfiles({
      sourceProfileId: sourceId,
      sourceVersion: 1,
      sourceData,
      targetProfileId: targetId,
      targetVersion: 1,
      targetData,
    });

    const deletion = result.deletions.find(
      (d) => d.field === 'reasoning_style.tertiary'
    );
    expect(deletion).toBeDefined();
    expect(deletion!.sourceValue).toBeUndefined();
    expect(deletion!.targetValue).toBe('pragmatic');
    expect(deletion!.dimension).toBe('reasoning_style');
  });

  it('treats array fields as atomic — detects modification when array order changes', () => {
    const sourceData = clone(baseSourceData) as Record<string, unknown>;
    const targetData = clone(baseTargetData) as Record<string, unknown>;

    // Reverse order of traits array in source
    (sourceData.reasoning_style as Record<string, unknown>).traits = [
      'systematic',
      'logical',
    ];

    const result = diffProfiles({
      sourceProfileId: sourceId,
      sourceVersion: 1,
      sourceData,
      targetProfileId: targetId,
      targetVersion: 1,
      targetData,
    });

    const modification = result.modifications.find(
      (m) => m.field === 'reasoning_style.traits'
    );
    expect(modification).toBeDefined();
    expect(modification!.sourceValue).toEqual(['systematic', 'logical']);
    expect(modification!.targetValue).toEqual(['logical', 'systematic']);
  });

  it('handles a completely empty source data object', () => {
    const result = diffProfiles({
      sourceProfileId: sourceId,
      sourceVersion: 1,
      sourceData: {},
      targetProfileId: targetId,
      targetVersion: 1,
      targetData: clone(baseTargetData),
    });

    // Everything in target (excluding privacy_metadata) should be a deletion
    expect(result.deletions.length).toBeGreaterThan(0);
    expect(result.additions).toHaveLength(0);
    expect(result.modifications).toHaveLength(0);

    const allFields = result.deletions.map((d) => d.field);
    const privacyFields = allFields.filter((f) => f.startsWith('privacy_metadata'));
    expect(privacyFields).toHaveLength(0);
  });

  it('handles a completely empty target data object', () => {
    const result = diffProfiles({
      sourceProfileId: sourceId,
      sourceVersion: 1,
      sourceData: clone(baseSourceData),
      targetProfileId: targetId,
      targetVersion: 1,
      targetData: {},
    });

    // Everything in source (excluding privacy_metadata) should be an addition
    expect(result.additions.length).toBeGreaterThan(0);
    expect(result.deletions).toHaveLength(0);
    expect(result.modifications).toHaveLength(0);

    const allFields = result.additions.map((a) => a.field);
    const privacyFields = allFields.filter((f) => f.startsWith('privacy_metadata'));
    expect(privacyFields).toHaveLength(0);
  });

  it('stores correct profileId and version metadata on the result', () => {
    const result = diffProfiles({
      sourceProfileId: 'source-uuid-1234',
      sourceVersion: 7,
      sourceData: clone(baseSourceData),
      targetProfileId: 'target-uuid-5678',
      targetVersion: 3,
      targetData: clone(baseTargetData),
    });

    expect(result.sourceProfileId).toBe('source-uuid-1234');
    expect(result.targetProfileId).toBe('target-uuid-5678');
    expect(result.sourceVersion).toBe(7);
    expect(result.targetVersion).toBe(3);
  });

  it('handles multiple simultaneous changes across different dimensions', () => {
    const sourceData = clone(baseSourceData) as Record<string, unknown>;
    const targetData = clone(baseTargetData) as Record<string, unknown>;

    // Addition: new field in source
    (sourceData.emotional_fingerprint as Record<string, unknown>).joy_score = 0.95;

    // Modification: changed value
    (sourceData.communication_profile as Record<string, unknown>).tone = 'casual';

    // Deletion: field in target, not in source
    (targetData.knowledge_graph as Record<string, unknown>).deprecated_field = 'old-value';

    const result = diffProfiles({
      sourceProfileId: sourceId,
      sourceVersion: 5,
      sourceData,
      targetProfileId: targetId,
      targetVersion: 2,
      targetData,
    });

    expect(result.additions.length).toBeGreaterThanOrEqual(1);
    expect(result.modifications.length).toBeGreaterThanOrEqual(1);
    expect(result.deletions.length).toBeGreaterThanOrEqual(1);

    const joyAddition = result.additions.find(
      (a) => a.field === 'emotional_fingerprint.joy_score'
    );
    expect(joyAddition).toBeDefined();

    const toneMod = result.modifications.find(
      (m) => m.field === 'communication_profile.tone'
    );
    expect(toneMod).toBeDefined();
    expect(toneMod!.sourceValue).toBe('casual');
    expect(toneMod!.targetValue).toBe('formal');

    const deprecatedDeletion = result.deletions.find(
      (d) => d.field === 'knowledge_graph.deprecated_field'
    );
    expect(deprecatedDeletion).toBeDefined();

    // Summary must be consistent
    expect(result.summary.totalChanges).toBe(
      result.additions.length + result.modifications.length + result.deletions.length
    );
  });
});