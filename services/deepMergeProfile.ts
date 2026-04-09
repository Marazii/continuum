/**
 * Deep-merges two LMEF dimension objects (e.g., two factual_profile objects).
 *
 * Rules:
 *  - Scalar AnnotatedValues: keep the one with higher confidence, or existing if tied
 *  - Plain scalars: keep existing unless empty/null
 *  - Arrays: concatenate and deduplicate
 *  - Nested objects: recurse
 *  - New keys always added
 */

function isAnnotatedValue(v: any): boolean {
  return v && typeof v === 'object' && !Array.isArray(v) && 'value' in v && 'confidence' in v;
}

function deduplicateArray(arr: any[]): any[] {
  if (arr.length === 0) return arr;

  // String arrays: simple deduplicate
  if (typeof arr[0] === 'string') {
    return [...new Set(arr)];
  }

  // AnnotatedValue arrays: deduplicate by .value
  if (isAnnotatedValue(arr[0])) {
    const seen = new Map<string, any>();
    for (const item of arr) {
      const key = typeof item.value === 'string'
        ? item.value.toLowerCase().trim()
        : JSON.stringify(item.value);
      const existing = seen.get(key);
      if (!existing || (item.confidence ?? 0) > (existing.confidence ?? 0)) {
        seen.set(key, item);
      }
    }
    return [...seen.values()];
  }

  // Domain objects: deduplicate by .name
  if (arr[0] && typeof arr[0] === 'object' && 'name' in arr[0]) {
    const seen = new Map<string, any>();
    for (const item of arr) {
      const key = String(item.name).toLowerCase().trim();
      const existing = seen.get(key);
      if (!existing || (item.confidence ?? 0) > (existing.confidence ?? 0)) {
        seen.set(key, item);
      }
    }
    return [...seen.values()];
  }

  // Topic cluster objects: deduplicate by .cluster_name
  if (arr[0] && typeof arr[0] === 'object' && 'cluster_name' in arr[0]) {
    const seen = new Map<string, any>();
    for (const item of arr) {
      const key = String(item.cluster_name).toLowerCase().trim();
      if (!seen.has(key)) {
        seen.set(key, item);
      }
    }
    return [...seen.values()];
  }

  // Generic object arrays: JSON-based dedup
  const seen = new Set<string>();
  return arr.filter(item => {
    const key = JSON.stringify(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function deepMergeDimension(existing: Record<string, any>, incoming: Record<string, any>): Record<string, any> {
  const result = { ...existing };

  for (const [key, newVal] of Object.entries(incoming)) {
    if (newVal === null || newVal === undefined) continue;

    const oldVal = result[key];

    // Key doesn't exist in existing — just add it
    if (oldVal === null || oldVal === undefined) {
      result[key] = newVal;
      continue;
    }

    // Both are arrays — concatenate and deduplicate
    if (Array.isArray(oldVal) && Array.isArray(newVal)) {
      result[key] = deduplicateArray([...oldVal, ...newVal]);
      continue;
    }

    // Both are AnnotatedValues — keep higher confidence
    if (isAnnotatedValue(oldVal) && isAnnotatedValue(newVal)) {
      const oldConf = oldVal.confidence ?? 0;
      const newConf = newVal.confidence ?? 0;
      if (newConf > oldConf) {
        result[key] = newVal;
      }
      // If equal or lower, keep existing
      continue;
    }

    // Both are plain objects (not arrays, not AnnotatedValues) — recurse
    if (
      typeof oldVal === 'object' && !Array.isArray(oldVal) &&
      typeof newVal === 'object' && !Array.isArray(newVal) &&
      !isAnnotatedValue(oldVal) && !isAnnotatedValue(newVal)
    ) {
      result[key] = deepMergeDimension(oldVal, newVal);
      continue;
    }

    // One is AnnotatedValue, other is plain — keep AnnotatedValue (richer)
    if (isAnnotatedValue(oldVal) && !isAnnotatedValue(newVal)) {
      continue; // keep existing AnnotatedValue
    }
    if (!isAnnotatedValue(oldVal) && isAnnotatedValue(newVal)) {
      result[key] = newVal; // upgrade to AnnotatedValue
      continue;
    }

    // Plain scalars — keep existing unless it's empty
    if (oldVal === '' || oldVal === 0) {
      result[key] = newVal;
    }
    // Otherwise keep existing
  }

  return result;
}

/**
 * Deep-merges a full LMEF profile (all 5 dimensions).
 */
export function deepMergeProfile(
  existing: Record<string, any>,
  incoming: Record<string, any>
): Record<string, any> {
  const dims = ['factual_profile', 'reasoning_style', 'communication_profile', 'knowledge_graph', 'emotional_fingerprint'];
  const result: Record<string, any> = {};

  for (const dim of dims) {
    const existingDim = existing[dim] || {};
    const incomingDim = incoming[dim] || {};
    result[dim] = deepMergeDimension(existingDim, incomingDim);
  }

  return result;
}
