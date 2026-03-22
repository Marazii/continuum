import { db } from '../db';
import {
  ContextElementRecord,
  ConversationExcerptRecord,
  StoreContextElementInput,
  LMEFDimension,
} from '../types/contextInventory';

const VALID_DIMENSIONS: Set<string> = new Set([
  'factual_profile',
  'reasoning_style',
  'communication_profile',
  'knowledge_graph',
  'emotional_fingerprint',
]);

function rowToContextElementRecord(row: Record<string, unknown>): ContextElementRecord {
  return {
    id: row.id as string,
    profile_id: row.profile_id as string,
    user_id: row.user_id as string,
    dimension: row.dimension as LMEFDimension,
    element_key: row.element_key as string,
    element_value: row.element_value,
    source_conversation_id: row.source_conversation_id as string,
    source_model: row.source_model as string,
    extracted_at: row.extracted_at instanceof Date
      ? (row.extracted_at as Date).toISOString()
      : (row.extracted_at as string),
    raw_excerpt_id: row.raw_excerpt_id as string | null,
    created_at: row.created_at instanceof Date
      ? (row.created_at as Date).toISOString()
      : (row.created_at as string),
    updated_at: row.updated_at instanceof Date
      ? (row.updated_at as Date).toISOString()
      : (row.updated_at as string),
  };
}

function rowToConversationExcerptRecord(row: Record<string, unknown>): ConversationExcerptRecord {
  return {
    id: row.id as string,
    source_conversation_id: row.source_conversation_id as string,
    source_model: row.source_model as string,
    message_role: row.message_role as 'user' | 'assistant',
    message_timestamp: row.message_timestamp
      ? row.message_timestamp instanceof Date
        ? (row.message_timestamp as Date).toISOString()
        : (row.message_timestamp as string)
      : null,
    excerpt_text: row.excerpt_text as string,
    full_message_hash: row.full_message_hash as string | null,
    created_at: row.created_at instanceof Date
      ? (row.created_at as Date).toISOString()
      : (row.created_at as string),
  };
}

/**
 * Fetch all context elements for a given profile.
 * Verifies ownership via user_id.
 */
export async function getElementsByProfile(
  profileId: string,
  userId: string
): Promise<ContextElementRecord[]> {
  const query = `
    SELECT
      id,
      profile_id,
      user_id,
      dimension,
      element_key,
      element_value,
      source_conversation_id,
      source_model,
      extracted_at,
      raw_excerpt_id,
      created_at,
      updated_at
    FROM context_elements
    WHERE profile_id = $1
      AND user_id = $2
    ORDER BY dimension ASC, element_key ASC, created_at ASC
  `;

  const result = await db.query(query, [profileId, userId]);
  return (result.rows as Record<string, unknown>[]).map(rowToContextElementRecord);
}

/**
 * Fetch a single context element by its ID, verifying ownership.
 * Returns null if not found or user doesn't own it.
 */
export async function getElementById(
  elementId: string,
  userId: string
): Promise<ContextElementRecord | null> {
  const query = `
    SELECT
      id,
      profile_id,
      user_id,
      dimension,
      element_key,
      element_value,
      source_conversation_id,
      source_model,
      extracted_at,
      raw_excerpt_id,
      created_at,
      updated_at
    FROM context_elements
    WHERE id = $1
      AND user_id = $2
  `;

  const result = await db.query(query, [elementId, userId]);
  if (!result.rows || result.rows.length === 0) {
    return null;
  }

  return rowToContextElementRecord(result.rows[0] as Record<string, unknown>);
}

/**
 * Fetch the excerpt record for a given raw_excerpt_id.
 * Returns null if no excerpt exists.
 */
export async function getExcerptById(
  excerptId: string
): Promise<ConversationExcerptRecord | null> {
  const query = `
    SELECT
      id,
      source_conversation_id,
      source_model,
      message_role,
      message_timestamp,
      excerpt_text,
      full_message_hash,
      created_at
    FROM conversation_excerpts
    WHERE id = $1
  `;

  const result = await db.query(query, [excerptId]);
  if (!result.rows || result.rows.length === 0) {
    return null;
  }

  return rowToConversationExcerptRecord(result.rows[0] as Record<string, unknown>);
}

/**
 * Persist a new context element (and optionally its excerpt) in a transaction.
 * Deduplicates excerpts by full_message_hash when provided.
 * Returns the created element record.
 */
export async function storeContextElement(
  input: StoreContextElementInput
): Promise<ContextElementRecord> {
  if (!VALID_DIMENSIONS.has(input.dimension)) {
    throw new Error(`Invalid dimension: ${input.dimension}`);
  }

  const client = await db.connect();

  try {
    await client.query('BEGIN');

    let excerptId: string | null = null;

    if (input.excerpt) {
      const { message_role, message_timestamp, excerpt_text, full_message_hash } = input.excerpt;

      // Attempt deduplication if hash is provided
      if (full_message_hash) {
        const dedupQuery = `
          SELECT id
          FROM conversation_excerpts
          WHERE full_message_hash = $1
            AND source_conversation_id = $2
          LIMIT 1
        `;
        const dedupResult = await client.query(dedupQuery, [
          full_message_hash,
          input.source_conversation_id,
        ]);

        if (dedupResult.rows && dedupResult.rows.length > 0) {
          excerptId = (dedupResult.rows[0] as Record<string, unknown>).id as string;
        }
      }

      // Insert new excerpt if no existing one was found
      if (excerptId === null) {
        const insertExcerptQuery = `
          INSERT INTO conversation_excerpts (
            source_conversation_id,
            source_model,
            message_role,
            message_timestamp,
            excerpt_text,
            full_message_hash
          )
          VALUES ($1, $2, $3, $4, $5, $6)
          RETURNING id
        `;

        const excerptResult = await client.query(insertExcerptQuery, [
          input.source_conversation_id,
          input.source_model,
          message_role,
          message_timestamp ?? null,
          excerpt_text,
          full_message_hash ?? null,
        ]);

        excerptId = (excerptResult.rows[0] as Record<string, unknown>).id as string;
      }
    }

    const insertElementQuery = `
      INSERT INTO context_elements (
        profile_id,
        user_id,
        dimension,
        element_key,
        element_value,
        source_conversation_id,
        source_model,
        raw_excerpt_id
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING
        id,
        profile_id,
        user_id,
        dimension,
        element_key,
        element_value,
        source_conversation_id,
        source_model,
        extracted_at,
        raw_excerpt_id,
        created_at,
        updated_at
    `;

    const elementResult = await client.query(insertElementQuery, [
      input.profile_id,
      input.user_id,
      input.dimension,
      input.element_key,
      JSON.stringify(input.element_value),
      input.source_conversation_id,
      input.source_model,
      excerptId,
    ]);

    await client.query('COMMIT');

    return rowToContextElementRecord(elementResult.rows[0] as Record<string, unknown>);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Delete all context elements for a profile (used during profile deletion cascade).
 */
export async function deleteElementsByProfile(
  profileId: string
): Promise<void> {
  const query = `
    DELETE FROM context_elements
    WHERE profile_id = $1
  `;

  await db.query(query, [profileId]);
}