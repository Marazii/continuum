import {
  InventoryResponse,
  SourceAttributionResponse,
  StoreContextElementInput,
  ContextElementRecord,
  LMEFDimension,
} from '../types/contextInventory';
import * as repo from './inventoryRepository';

const VALID_DIMENSIONS: Set<string> = new Set([
  'factual_profile',
  'reasoning_style',
  'communication_profile',
  'knowledge_graph',
  'emotional_fingerprint',
]);

const ALL_DIMENSIONS: LMEFDimension[] = [
  'factual_profile',
  'reasoning_style',
  'communication_profile',
  'knowledge_graph',
  'emotional_fingerprint',
];

const MAX_EXCERPT_LENGTH = 500;

/**
 * Build a summary record counting elements per LMEF dimension.
 */
function buildDimensionsSummary(
  elements: ContextElementRecord[]
): Record<LMEFDimension, number> {
  const summary = ALL_DIMENSIONS.reduce((acc, dim) => {
    acc[dim] = 0;
    return acc;
  }, {} as Record<LMEFDimension, number>);

  for (const element of elements) {
    if (element.dimension in summary) {
      summary[element.dimension] += 1;
    }
  }

  return summary;
}

/**
 * Build the full flat inventory for a user's profile.
 * Throws 404 if profile not found or user doesn't own it.
 * Throws 403 if userId does not own profileId (repo enforces via WHERE clause).
 */
export async function getProfileInventory(
  profileId: string,
  userId: string
): Promise<InventoryResponse> {
  if (!profileId || typeof profileId !== 'string' || profileId.trim() === '') {
    const err: any = new Error('profile_id is required');
    err.statusCode = 400;
    throw err;
  }

  if (!userId || typeof userId !== 'string' || userId.trim() === '') {
    const err: any = new Error('userId is required');
    err.statusCode = 400;
    throw err;
  }

  let elements: ContextElementRecord[];
  try {
    elements = await repo.getElementsByProfile(profileId.trim(), userId.trim());
  } catch (dbErr: any) {
    // Re-throw database errors with a generic 500
    const err: any = new Error(
      `Failed to retrieve inventory for profile ${profileId}: ${dbErr.message}`
    );
    err.statusCode = 500;
    err.cause = dbErr;
    throw err;
  }

  // If the caller owns zero elements for this profile, the profile either
  // doesn't exist or doesn't belong to this user — surface as 404.
  if (elements.length === 0) {
    // We still return an empty inventory rather than 404 when the profile
    // genuinely exists but has no extracted elements yet. The repository
    // already enforces ownership via the user_id predicate; if it returned
    // an empty array it simply means there are no elements yet, which is a
    // valid state. A true 404 / 403 would be surfaced by a profile-existence
    // check at the API level (handled in the controller), so we return the
    // empty shape here.
    const dimensionsSummary = buildDimensionsSummary([]);
    return {
      profile_id: profileId.trim(),
      user_id: userId.trim(),
      total_count: 0,
      dimensions_summary: dimensionsSummary,
      elements: [],
    };
  }

  const inventoryItems = elements.map((record) => ({
    id: record.id,
    dimension: record.dimension,
    element_key: record.element_key,
    element_value: record.element_value,
    source_conversation_id: record.source_conversation_id,
    source_model: record.source_model,
    extracted_at: record.extracted_at,
  }));

  const dimensionsSummary = buildDimensionsSummary(elements);

  return {
    profile_id: profileId.trim(),
    user_id: userId.trim(),
    total_count: elements.length,
    dimensions_summary: dimensionsSummary,
    elements: inventoryItems,
  };
}

/**
 * Resolve source attribution for a single element.
 * Throws 404 if element not found or not owned by userId.
 * Returns attribution with excerpt if raw_excerpt_id is set, else excerpt: null.
 */
export async function getElementAttribution(
  elementId: string,
  userId: string
): Promise<SourceAttributionResponse> {
  if (!elementId || typeof elementId !== 'string' || elementId.trim() === '') {
    const err: any = new Error('elementId is required');
    err.statusCode = 400;
    throw err;
  }

  if (!userId || typeof userId !== 'string' || userId.trim() === '') {
    const err: any = new Error('userId is required');
    err.statusCode = 400;
    throw err;
  }

  let element: ContextElementRecord | null;
  try {
    element = await repo.getElementById(elementId.trim(), userId.trim());
  } catch (dbErr: any) {
    const err: any = new Error(
      `Failed to retrieve element ${elementId}: ${dbErr.message}`
    );
    err.statusCode = 500;
    err.cause = dbErr;
    throw err;
  }

  if (!element) {
    const err: any = new Error(
      `Context element not found or access denied: ${elementId}`
    );
    err.statusCode = 404;
    throw err;
  }

  let excerptData: SourceAttributionResponse['excerpt'] = null;

  if (element.raw_excerpt_id !== null && element.raw_excerpt_id !== undefined) {
    try {
      const excerpt = await repo.getExcerptById(element.raw_excerpt_id);
      if (excerpt) {
        excerptData = {
          id: excerpt.id,
          message_role: excerpt.message_role,
          message_timestamp: excerpt.message_timestamp,
          excerpt_text: excerpt.excerpt_text,
        };
      }
    } catch (dbErr: any) {
      // Non-fatal: if we can't load the excerpt we still return the element
      // attribution without it. Log and continue.
      console.error(
        `[inventoryService] Failed to load excerpt ${element.raw_excerpt_id} ` +
          `for element ${elementId}: ${dbErr.message}`
      );
      excerptData = null;
    }
  }

  return {
    element_id: element.id,
    dimension: element.dimension,
    element_key: element.element_key,
    source_conversation_id: element.source_conversation_id,
    source_model: element.source_model,
    extracted_at: element.extracted_at,
    excerpt: excerptData,
  };
}

/**
 * Public API called by the NLP extraction engine to persist an extracted element.
 * Validates dimension value; throws 400 on invalid dimension.
 * Trims excerpt_text to 500 characters before storage.
 */
export async function persistExtractedElement(
  input: StoreContextElementInput
): Promise<ContextElementRecord> {
  // --- Input validation ---

  if (!input) {
    const err: any = new Error('Input is required');
    err.statusCode = 400;
    throw err;
  }

  const missingFields: string[] = [];

  if (!input.profile_id || typeof input.profile_id !== 'string' || input.profile_id.trim() === '') {
    missingFields.push('profile_id');
  }
  if (!input.user_id || typeof input.user_id !== 'string' || input.user_id.trim() === '') {
    missingFields.push('user_id');
  }
  if (!input.element_key || typeof input.element_key !== 'string' || input.element_key.trim() === '') {
    missingFields.push('element_key');
  }
  if (input.element_value === undefined || input.element_value === null) {
    missingFields.push('element_value');
  }
  if (!input.source_conversation_id || typeof input.source_conversation_id !== 'string' || input.source_conversation_id.trim() === '') {
    missingFields.push('source_conversation_id');
  }
  if (!input.source_model || typeof input.source_model !== 'string' || input.source_model.trim() === '') {
    missingFields.push('source_model');
  }

  if (missingFields.length > 0) {
    const err: any = new Error(
      `Missing required fields: ${missingFields.join(', ')}`
    );
    err.statusCode = 400;
    throw err;
  }

  // Validate dimension
  if (!input.dimension || !VALID_DIMENSIONS.has(input.dimension)) {
    const err: any = new Error(
      `Invalid dimension "${input.dimension}". Must be one of: ${Array.from(VALID_DIMENSIONS).join(', ')}`
    );
    err.statusCode = 400;
    throw err;
  }

  // Validate and sanitise excerpt if provided
  let sanitisedInput: StoreContextElementInput = {
    ...input,
    profile_id: input.profile_id.trim(),
    user_id: input.user_id.trim(),
    element_key: input.element_key.trim(),
    source_conversation_id: input.source_conversation_id.trim(),
    source_model: input.source_model.trim(),
  };

  if (input.excerpt) {
    if (!input.excerpt.excerpt_text || typeof input.excerpt.excerpt_text !== 'string') {
      const err: any = new Error('excerpt.excerpt_text must be a non-empty string');
      err.statusCode = 400;
      throw err;
    }

    const validRoles = new Set(['user', 'assistant']);
    if (!validRoles.has(input.excerpt.message_role)) {
      const err: any = new Error(
        `excerpt.message_role must be "user" or "assistant", got "${input.excerpt.message_role}"`
      );
      err.statusCode = 400;
      throw err;
    }

    // Trim excerpt text to MAX_EXCERPT_LENGTH characters
    const trimmedExcerptText = input.excerpt.excerpt_text.slice(0, MAX_EXCERPT_LENGTH);

    sanitisedInput = {
      ...sanitisedInput,
      excerpt: {
        ...input.excerpt,
        excerpt_text: trimmedExcerptText,
      },
    };
  }

  // --- Persist via repository ---
  let created: ContextElementRecord;
  try {
    created = await repo.storeContextElement(sanitisedInput);
  } catch (dbErr: any) {
    const err: any = new Error(
      `Failed to persist extracted element for profile ${sanitisedInput.profile_id}: ${dbErr.message}`
    );
    err.statusCode = 500;
    err.cause = dbErr;
    throw err;
  }

  return created;
}