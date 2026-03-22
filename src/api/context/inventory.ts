import { v4 as uuidv4 } from 'uuid';

/**
 * LMEF Profile shape (abbreviated)
 */
export interface LMEFProfile {
  schema_version: string;
  factual_profile: Record<string, unknown>;
  reasoning_style: Record<string, unknown>;
  communication_profile: Record<string, unknown>;
  knowledge_graph: Record<string, unknown>;
  emotional_fingerprint: Record<string, unknown>;
  privacy: {
    user_edits_log: UserEditLogEntry[];
    sensitivity_flags: unknown[];
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface UserEditLogEntry {
  logId: string;
  timestamp: string;
  operation: string;
  elementId: string;
  dimension: string;
  key: string;
  previousValue: unknown;
  newValue: unknown;
  userId: string;
}

/**
 * ContextElement shape
 */
export interface ContextElement {
  elementId: string;
  dimension: string;
  key: string;
  value: unknown;
  sourceConversationId?: string;
  sourceDate?: string;
  sourceModel?: string;
}

/**
 * The top-level LMEF dimensions that contain context elements.
 */
const LMEF_DIMENSIONS: Array<keyof Omit<LMEFProfile, 'schema_version' | 'privacy'>> = [
  'factual_profile',
  'reasoning_style',
  'communication_profile',
  'knowledge_graph',
  'emotional_fingerprint',
];

/**
 * Recursively flattens a nested object into dot-separated key paths.
 * E.g. { location: { city: 'NYC' } } → [{ key: 'location.city', value: 'NYC' }]
 */
function flattenObject(
  obj: Record<string, unknown>,
  prefix: string = ''
): Array<{ key: string; value: unknown }> {
  const results: Array<{ key: string; value: unknown }> = [];

  for (const [k, v] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${k}` : k;

    if (
      v !== null &&
      typeof v === 'object' &&
      !Array.isArray(v) &&
      Object.keys(v as object).length > 0
    ) {
      // Recurse into nested objects
      const nested = flattenObject(v as Record<string, unknown>, fullKey);
      results.push(...nested);
    } else {
      results.push({ key: fullKey, value: v });
    }
  }

  return results;
}

/**
 * Generates a stable elementId from a dimension and key path.
 * Format: "<dimension>.<key>" e.g. "factual_profile.location.city"
 */
function buildElementId(dimension: string, key: string): string {
  return `${dimension}.${key}`;
}

/**
 * Flattens all context elements from an LMEF profile into a flat ContextElement array.
 * Each element has a stable elementId in the form "dimension.key".
 */
export function flattenContextElements(lmefProfile: LMEFProfile): ContextElement[] {
  const elements: ContextElement[] = [];

  for (const dimension of LMEF_DIMENSIONS) {
    const dimensionData = lmefProfile[dimension];

    if (!dimensionData || typeof dimensionData !== 'object') {
      continue;
    }

    const flatEntries = flattenObject(dimensionData as Record<string, unknown>);

    for (const entry of flatEntries) {
      const elementId = buildElementId(dimension as string, entry.key);

      elements.push({
        elementId,
        dimension: dimension as string,
        key: entry.key,
        value: entry.value,
      });
    }
  }

  return elements;
}

/**
 * Resolves a dot-separated elementId into its constituent parts and checks
 * whether the path exists in the given profile.
 *
 * elementId format: "dimension.key" or "dimension.nested.key.path"
 * - First segment is the dimension (e.g. "factual_profile")
 * - Remaining segments form the path within that dimension
 *
 * Returns:
 *   dimension     — the top-level LMEF dimension
 *   key           — the dot-joined remainder (everything after dimension)
 *   pathSegments  — array of path segments after the dimension
 *   exists        — true if the path resolves to a defined value in the profile
 */
export function resolveElementPath(
  profile: LMEFProfile,
  elementId: string
): { dimension: string; key: string; pathSegments: string[]; exists: boolean } {
  const segments = elementId.split('.');

  if (segments.length < 2) {
    return {
      dimension: segments[0] ?? '',
      key: '',
      pathSegments: [],
      exists: false,
    };
  }

  const dimension = segments[0];
  const pathSegments = segments.slice(1);
  const key = pathSegments.join('.');

  // Validate that the dimension exists in the profile
  if (!(dimension in profile) || typeof profile[dimension] !== 'object' || profile[dimension] === null) {
    return { dimension, key, pathSegments, exists: false };
  }

  // Navigate the path to check existence
  const value = getNestedValue(profile[dimension] as Record<string, unknown>, pathSegments);
  const exists = value !== undefined;

  return { dimension, key, pathSegments, exists };
}

/**
 * Retrieves a nested value from an object by following the given path segments.
 * Returns undefined if any segment along the path doesn't exist.
 */
export function getNestedValue(
  obj: Record<string, unknown>,
  pathSegments: string[]
): unknown {
  if (pathSegments.length === 0) {
    return obj;
  }

  let current: unknown = obj;

  for (const segment of pathSegments) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }

  return current;
}

/**
 * Returns a single ContextElement by its elementId from the profile,
 * or undefined if not found.
 */
export function getElementByPath(
  profile: LMEFProfile,
  elementId: string
): ContextElement | undefined {
  const { dimension, key, pathSegments, exists } = resolveElementPath(profile, elementId);

  if (!exists) {
    return undefined;
  }

  const value = getNestedValue(
    profile[dimension] as Record<string, unknown>,
    pathSegments
  );

  return {
    elementId,
    dimension,
    key,
    value,
  };
}