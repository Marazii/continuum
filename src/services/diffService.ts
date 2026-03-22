import { DiffEntry, ProfileDiff } from '../types/diff';

/**
 * Recursively flattens a nested object into dot-notation key/value pairs.
 * Arrays are treated as atomic values (not recursed into).
 * Skips `privacy_metadata` dimension entirely.
 *
 * @param obj - The object to flatten
 * @param prefix - Current key prefix (used in recursion)
 * @returns Record<string, unknown> where keys are dot-notation paths
 */
export function flattenObject(
  obj: Record<string, unknown>,
  prefix?: string
): Record<string, unknown> {
  const result: Record<string, unknown> = {};

  for (const key of Object.keys(obj)) {
    // Skip privacy_metadata at any level where the top-level key matches
    // More precisely: skip if the top-level segment of the full path is 'privacy_metadata'
    const fullKey = prefix ? `${prefix}.${key}` : key;
    const topLevelSegment = fullKey.split('.')[0];

    if (topLevelSegment === 'privacy_metadata') {
      continue;
    }

    const val = obj[key];

    if (
      typeof val === 'object' &&
      val !== null &&
      !Array.isArray(val)
    ) {
      // Recurse into plain objects
      const nested = flattenObject(val as Record<string, unknown>, fullKey);
      Object.assign(result, nested);
    } else {
      // Atomic value: string, number, boolean, null, array
      result[fullKey] = val;
    }
  }

  return result;
}

/**
 * Extracts the top-level LMEF dimension from a dot-notation field path.
 * e.g. "factual_profile.name" → "factual_profile"
 *
 * @param field - dot-notation field path
 * @returns top-level dimension name
 */
export function extractDimension(field: string): string {
  return field.split('.')[0];
}

/**
 * Compares two flattened LMEF objects and produces categorized diff entries.
 *
 * Directionality:
 * - addition: key exists in source but NOT in target (will be added to target)
 * - deletion: key exists in target but NOT in source (will be removed from target)
 * - modification: key exists in both but values differ
 *
 * @param sourceFlat - Flattened source profile fields
 * @param targetFlat - Flattened target profile fields
 * @returns { additions, modifications, deletions }
 */
export function computeDiff(
  sourceFlat: Record<string, unknown>,
  targetFlat: Record<string, unknown>
): { additions: DiffEntry[]; modifications: DiffEntry[]; deletions: DiffEntry[] } {
  const additions: DiffEntry[] = [];
  const modifications: DiffEntry[] = [];
  const deletions: DiffEntry[] = [];

  const sourceKeys = new Set(Object.keys(sourceFlat));
  const targetKeys = new Set(Object.keys(targetFlat));

  // Check all source keys
  for (const key of sourceKeys) {
    if (!targetKeys.has(key)) {
      // addition: source has it, target doesn't
      additions.push({
        field: key,
        dimension: extractDimension(key),
        sourceValue: sourceFlat[key],
        targetValue: undefined,
      });
    } else {
      // Both have it — check if values differ
      const sourceVal = sourceFlat[key];
      const targetVal = targetFlat[key];
      if (JSON.stringify(sourceVal) !== JSON.stringify(targetVal)) {
        modifications.push({
          field: key,
          dimension: extractDimension(key),
          sourceValue: sourceVal,
          targetValue: targetVal,
        });
      }
    }
  }

  // Check all target keys for deletions
  for (const key of targetKeys) {
    if (!sourceKeys.has(key)) {
      // deletion: target has it, source doesn't
      deletions.push({
        field: key,
        dimension: extractDimension(key),
        sourceValue: undefined,
        targetValue: targetFlat[key],
      });
    }
  }

  // Sort each array alphabetically by field for deterministic output
  const sortByField = (a: DiffEntry, b: DiffEntry): number =>
    a.field.localeCompare(b.field);

  additions.sort(sortByField);
  modifications.sort(sortByField);
  deletions.sort(sortByField);

  return { additions, modifications, deletions };
}

/**
 * Top-level function: takes two raw LMEF profile data objects and returns a full ProfileDiff.
 * Calls flattenObject on both, then computeDiff, then assembles ProfileDiff with summary.
 *
 * @param params - Source and target profile metadata and data
 * @returns ProfileDiff with additions, modifications, deletions, and summary
 */
export function diffProfiles(params: {
  sourceProfileId: string;
  sourceVersion: number;
  sourceData: Record<string, unknown>;
  targetProfileId: string;
  targetVersion: number;
  targetData: Record<string, unknown>;
}): ProfileDiff {
  const {
    sourceProfileId,
    sourceVersion,
    sourceData,
    targetProfileId,
    targetVersion,
    targetData,
  } = params;

  const sourceFlat = flattenObject(sourceData);
  const targetFlat = flattenObject(targetData);

  const { additions, modifications, deletions } = computeDiff(sourceFlat, targetFlat);

  const additionCount = additions.length;
  const modificationCount = modifications.length;
  const deletionCount = deletions.length;
  const totalChanges = additionCount + modificationCount + deletionCount;

  return {
    sourceProfileId,
    targetProfileId,
    sourceVersion,
    targetVersion,
    generatedAt: new Date().toISOString(),
    additions,
    modifications,
    deletions,
    summary: {
      totalChanges,
      additionCount,
      modificationCount,
      deletionCount,
    },
  };
}