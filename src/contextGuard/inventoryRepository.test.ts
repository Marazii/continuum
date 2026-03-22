import { v4 as uuidv4 } from 'uuid';
import { db } from '../db';
import {
  getElementsByProfile,
  getElementById,
  getExcerptById,
  storeContextElement,
  deleteElementsByProfile,
} from './inventoryRepository';
import {
  StoreContextElementInput,
  ContextElementRecord,
  ConversationExcerptRecord,
} from '../types/contextInventory';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeStoreInput(overrides: Partial<StoreContextElementInput> = {}): StoreContextElementInput {
  return {
    profile_id: uuidv4(),
    user_id: uuidv4(),
    dimension: 'factual_profile',
    element_key: 'name',
    element_value: 'Alice',
    source_conversation_id: 'conv-001',
    source_model: 'chatgpt',
    ...overrides,
  };
}

// We seed required rows into the DB before running repository tests.
// This requires real `users` and `lmef_profiles` rows; if the project uses
// a test database seeded via migrations, these helpers create minimal rows.

async function createUser(userId: string): Promise<void> {
  await db.query(
    `INSERT INTO users (id, email, password_hash, created_at, updated_at)
     VALUES ($1, $2, 'hashed', NOW(), NOW())
     ON CONFLICT (id) DO NOTHING`,
    [userId, `${userId}@test.example`]
  );
}

async function createProfile(profileId: string, userId: string): Promise<void> {
  await db.query(
    `INSERT INTO lmef_profiles (id, user_id, created_at, updated_at)
     VALUES ($1, $2, NOW(), NOW())
     ON CONFLICT (id) DO NOTHING`,
    [profileId, userId]
  );
}

async function cleanupElement(elementId: string): Promise<void> {
  await db.query('DELETE FROM context_elements WHERE id = $1', [elementId]);
}

async function cleanupExcerpt(excerptId: string): Promise<void> {
  await db.query('DELETE FROM conversation_excerpts WHERE id = $1', [excerptId]);
}

async function cleanupProfile(profileId: string): Promise<void> {
  await db.query('DELETE FROM context_elements WHERE profile_id = $1', [profileId]);
  await db.query('DELETE FROM lmef_profiles WHERE id = $1', [profileId]);
}

async function cleanupUser(userId: string): Promise<void> {
  await db.query('DELETE FROM users WHERE id = $1', [userId]);
}

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------

describe('inventoryRepository', () => {
  // Shared identifiers created once per suite
  const userId1 = uuidv4();
  const userId2 = uuidv4();
  const profileId1 = uuidv4();
  const profileId2 = uuidv4();

  const createdElementIds: string[] = [];
  const createdExcerptIds: string[] = [];

  beforeAll(async () => {
    await createUser(userId1);
    await createUser(userId2);
    await createProfile(profileId1, userId1);
    await createProfile(profileId2, userId2);
  });

  afterAll(async () => {
    // Clean up in FK-safe order
    for (const id of createdElementIds) {
      await cleanupElement(id).catch(() => undefined);
    }
    for (const id of createdExcerptIds) {
      await cleanupExcerpt(id).catch(() => undefined);
    }
    await cleanupProfile(profileId1);
    await cleanupProfile(profileId2);
    await cleanupUser(userId1);
    await cleanupUser(userId2);
  });

  // -------------------------------------------------------------------------
  // storeContextElement
  // -------------------------------------------------------------------------

  describe('storeContextElement', () => {
    it('stores a context element without an excerpt', async () => {
      const input = makeStoreInput({ profile_id: profileId1, user_id: userId1 });
      const record = await storeContextElement(input);

      createdElementIds.push(record.id);

      expect(record.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      );
      expect(record.profile_id).toBe(profileId1);
      expect(record.user_id).toBe(userId1);
      expect(record.dimension).toBe('factual_profile');
      expect(record.element_key).toBe('name');
      expect(record.element_value).toBe('Alice');
      expect(record.source_conversation_id).toBe('conv-001');
      expect(record.source_model).toBe('chatgpt');
      expect(record.raw_excerpt_id).toBeNull();
      expect(record.created_at).toBeTruthy();
      expect(record.updated_at).toBeTruthy();
    });

    it('stores a context element with an excerpt and links them', async () => {
      const input = makeStoreInput({
        profile_id: profileId1,
        user_id: userId1,
        dimension: 'communication_profile',
        element_key: 'preferred_tone',
        element_value: 'formal',
        source_conversation_id: 'conv-002',
        source_model: 'claude',
        excerpt: {
          message_role: 'user',
          message_timestamp: new Date('2024-01-15T10:00:00Z'),
          excerpt_text: 'I always prefer formal language in my replies.',
          full_message_hash: 'abc123hash',
        },
      });

      const record = await storeContextElement(input);
      createdElementIds.push(record.id);

      expect(record.raw_excerpt_id).not.toBeNull();
      if (record.raw_excerpt_id) {
        createdExcerptIds.push(record.raw_excerpt_id);
      }

      expect(record.dimension).toBe('communication_profile');
      expect(record.element_key).toBe('preferred_tone');
      expect(record.raw_excerpt_id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      );
    });

    it('stores excerpt fields correctly in conversation_excerpts table', async () => {
      const excerptText = 'My reasoning is always methodical.';
      const hash = 'hash_reasoning_' + uuidv4();

      const input = makeStoreInput({
        profile_id: profileId1,
        user_id: userId1,
        dimension: 'reasoning_style',
        element_key: 'approach',
        element_value: 'methodical',
        source_conversation_id: 'conv-003',
        source_model: 'gemini',
        excerpt: {
          message_role: 'assistant',
          excerpt_text: excerptText,
          full_message_hash: hash,
        },
      });

      const record = await storeContextElement(input);
      createdElementIds.push(record.id);

      expect(record.raw_excerpt_id).not.toBeNull();

      const excerptRecord = await getExcerptById(record.raw_excerpt_id!);
      createdExcerptIds.push(record.raw_excerpt_id!);

      expect(excerptRecord).not.toBeNull();
      expect(excerptRecord!.excerpt_text).toBe(excerptText);
      expect(excerptRecord!.message_role).toBe('assistant');
      expect(excerptRecord!.source_conversation_id).toBe('conv-003');
      expect(excerptRecord!.source_model).toBe('gemini');
      expect(excerptRecord!.full_message_hash).toBe(hash);
      expect(excerptRecord!.message_timestamp).toBeNull();
    });

    it('deduplicates excerpts by full_message_hash + source_conversation_id', async () => {
      const hash = 'dedup_hash_' + uuidv4();
      const convId = 'conv-dedup-' + uuidv4();

      const input1 = makeStoreInput({
        profile_id: profileId1,
        user_id: userId1,
        dimension: 'knowledge_graph',
        element_key: 'topic',
        element_value: 'machine learning',
        source_conversation_id: convId,
        source_model: 'chatgpt',
        excerpt: {
          message_role: 'user',
          excerpt_text: 'I love machine learning topics.',
          full_message_hash: hash,
        },
      });

      const input2 = makeStoreInput({
        profile_id: profileId1,
        user_id: userId1,
        dimension: 'knowledge_graph',
        element_key: 'subtopic',
        element_value: 'neural networks',
        source_conversation_id: convId,
        source_model: 'chatgpt',
        excerpt: {
          message_role: 'user',
          excerpt_text: 'I love machine learning topics.',
          full_message_hash: hash,
        },
      });

      const record1 = await storeContextElement(input1);
      const record2 = await storeContextElement(input2);

      createdElementIds.push(record1.id, record2.id);
      if (record1.raw_excerpt_id) createdExcerptIds.push(record1.raw_excerpt_id);

      // Both elements should link to the SAME excerpt
      expect(record1.raw_excerpt_id).not.toBeNull();
      expect(record2.raw_excerpt_id).not.toBeNull();
      expect(record1.raw_excerpt_id).toBe(record2.raw_excerpt_id);
    });

    it('does NOT deduplicate when full_message_hash differs', async () => {
      const convId = 'conv-nodeduplicate-' + uuidv4();

      const input1 = makeStoreInput({
        profile_id: profileId1,
        user_id: userId1,
        dimension: 'emotional_fingerprint',
        element_key: 'mood',
        element_value: 'happy',
        source_conversation_id: convId,
        source_model: 'chatgpt',
        excerpt: {
          message_role: 'user',
          excerpt_text: 'I feel great today.',
          full_message_hash: 'hashA_' + uuidv4(),
        },
      });

      const input2 = makeStoreInput({
        profile_id: profileId1,
        user_id: userId1,
        dimension: 'emotional_fingerprint',
        element_key: 'mood',
        element_value: 'excited',
        source_conversation_id: convId,
        source_model: 'chatgpt',
        excerpt: {
          message_role: 'user',
          excerpt_text: 'I feel fantastic today.',
          full_message_hash: 'hashB_' + uuidv4(),
        },
      });

      const record1 = await storeContextElement(input1);
      const record2 = await storeContextElement(input2);

      createdElementIds.push(record1.id, record2.id);
      if (record1.raw_excerpt_id) createdExcerptIds.push(record1.raw_excerpt_id);
      if (record2.raw_excerpt_id) createdExcerptIds.push(record2.raw_excerpt_id);

      expect(record1.raw_excerpt_id).not.toBeNull();
      expect(record2.raw_excerpt_id).not.toBeNull();
      expect(record1.raw_excerpt_id).not.toBe(record2.raw_excerpt_id);
    });

    it('does NOT deduplicate when same hash but different source_conversation_id', async () => {
      const hash = 'same_hash_diff_conv_' + uuidv4();

      const input1 = makeStoreInput({
        profile_id: profileId1,
        user_id: userId1,
        dimension: 'factual_profile',
        element_key: 'location',
        element_value: 'NYC',
        source_conversation_id: 'conv-X-' + uuidv4(),
        source_model: 'chatgpt',
        excerpt: {
          message_role: 'user',
          excerpt_text: 'I live in New York City.',
          full_message_hash: hash,
        },
      });

      const input2 = makeStoreInput({
        profile_id: profileId1,
        user_id: userId1,
        dimension: 'factual_profile',
        element_key: 'location',
        element_value: 'NYC',
        source_conversation_id: 'conv-Y-' + uuidv4(),
        source_model: 'chatgpt',
        excerpt: {
          message_role: 'user',
          excerpt_text: 'I live in New York City.',
          full_message_hash: hash,
        },
      });

      const record1 = await storeContextElement(input1);
      const record2 = await storeContextElement(input2);

      createdElementIds.push(record1.id, record2.id);
      if (record1.raw_excerpt_id) createdExcerptIds.push(record1.raw_excerpt_id);
      if (record2.raw_excerpt_id) createdExcerptIds.push(record2.raw_excerpt_id);

      expect(record1.raw_excerpt_id).not.toBe(record2.raw_excerpt_id);
    });

    it('handles excerpt without full_message_hash (no dedup attempt)', async () => {
      const input = makeStoreInput({
        profile_id: profileId1,
        user_id: userId1,
        dimension: 'reasoning_style',
        element_key: 'style',
        element_value: 'analytical',
        source_conversation_id: 'conv-no-hash',
        source_model: 'claude',
        excerpt: {
          message_role: 'assistant',
          excerpt_text: 'Let me break this down analytically.',
          // no full_message_hash
        },
      });

      const record = await storeContextElement(input);
      createdElementIds.push(record.id);
      if (record.raw_excerpt_id) createdExcerptIds.push(record.raw_excerpt_id);

      expect(record.raw_excerpt_id).not.toBeNull();

      const excerpt = await getExcerptById(record.raw_excerpt_id!);
      expect(excerpt).not.toBeNull();
      expect(excerpt!.full_message_hash).toBeNull();
    });

    it('stores complex JSONB element_value correctly', async () => {
      const complexValue = { tags: ['science', 'tech'], confidence: 0.95 };
      const input = makeStoreInput({
        profile_id: profileId1,
        user_id: userId1,
        dimension: 'knowledge_graph',
        element_key: 'interests',
        element_value: complexValue,
      });

      const record = await storeContextElement(input);
      createdElementIds.push(record.id);

      expect(record.element_value).toEqual(complexValue);
    });

    it('stores all five dimension types', async () => {
      const dimensions = [
        'factual_profile',
        'reasoning_style',
        'communication_profile',
        'knowledge_graph',
        'emotional_fingerprint',
      ] as const;

      for (const dimension of dimensions) {
        const input = makeStoreInput({
          profile_id: profileId1,
          user_id: userId1,
          dimension,
          element_key: `test_key_${dimension}`,
          element_value: `value_${dimension}`,
          source_conversation_id: `conv-dim-${dimension}`,
        });

        const record = await storeContextElement(input);
        createdElementIds.push(record.id);

        expect(record.dimension).toBe(dimension);
      }
    });
  });

  // -------------------------------------------------------------------------
  // getElementsByProfile
  // -------------------------------------------------------------------------

  describe('getElementsByProfile', () => {
    const localProfileId = uuidv4();
    const localUserId = uuidv4();
    const insertedIds: string[] = [];

    beforeAll(async () => {
      await createUser(localUserId);
      await createProfile(localProfileId, localUserId);

      // Insert 3 elements in different dimensions
      for (const [dimension, key] of [
        ['factual_profile', 'age'],
        ['reasoning_style', 'depth'],
        ['emotional_fingerprint', 'baseline'],
      ] as const) {
        const r = await storeContextElement(
          makeStoreInput({
            profile_id: localProfileId,
            user_id: localUserId,
            dimension,
            element_key: key,
            element_value: key + '_value',
            source_conversation_id: 'conv-list-' + key,
          })
        );
        insertedIds.push(r.id);
        createdElementIds.push(r.id);
      }
    });

    afterAll(async () => {
      await cleanupProfile(localProfileId);
      await cleanupUser(localUserId);
    });

    it('returns all elements for a profile', async () => {
      const elements = await getElementsByProfile(localProfileId, localUserId);
      const returnedIds = elements.map((e) => e.id);

      for (const id of insertedIds) {
        expect(returnedIds).toContain(id);
      }
      // Should contain at least the 3 we inserted
      expect(elements.length).toBeGreaterThanOrEqual(3);
    });

    it('returns only elements belonging to the given profile', async () => {
      // Insert an element for a different profile
      const otherProfileId = uuidv4();
      const otherUserId = uuidv4();
      await createUser(otherUserId);
      await createProfile(otherProfileId, otherUserId);

      const other = await storeContextElement(
        makeStoreInput({
          profile_id: otherProfileId,
          user_id: otherUserId,
          dimension: 'factual_profile',
          element_key: 'name',
          element_value: 'Bob',
        })
      );
      createdElementIds.push(other.id);

      const elements = await getElementsByProfile(localProfileId, localUserId);
      const returnedIds = elements.map((e) => e.id);

      expect(returnedIds).not.toContain(other.id);

      await cleanupProfile(otherProfileId);
      await cleanupUser(otherUserId);
    });

    it('enforces ownership — returns empty array when userId does not match profile owner', async () => {
      const foreignUserId = uuidv4();
      await createUser(foreignUserId);

      const elements = await getElementsByProfile(localProfileId, foreignUserId);
      expect(elements).toEqual([]);

      await cleanupUser(foreignUserId);
    });

    it('returns empty array for a profile with no elements', async () => {
      const emptyProfileId = uuidv4();
      await createProfile(emptyProfileId, localUserId);

      const elements = await getElementsByProfile(emptyProfileId, localUserId);
      expect(elements).toEqual([]);

      await db.query('DELETE FROM lmef_profiles WHERE id = $1', [emptyProfileId]);
    });

    it('returns well-typed ContextElementRecord objects', async () => {
      const elements = await getElementsByProfile(localProfileId, localUserId);
      expect(elements.length).toBeGreaterThan(0);

      const el = elements[0];
      expect(el).toHaveProperty('id');
      expect(el).toHaveProperty('profile_id');
      expect(el).toHaveProperty('user_id');
      expect(el).toHaveProperty('dimension');
      expect(el).toHaveProperty('element_key');
      expect(el).toHaveProperty('element_value');
      expect(el).toHaveProperty('source_conversation_id');
      expect(el).toHaveProperty('source_model');
      expect(el).toHaveProperty('extracted_at');
      expect(el).toHaveProperty('raw_excerpt_id');
      expect(el).toHaveProperty('created_at');
      expect(el).toHaveProperty('updated_at');
    });
  });

  // -------------------------------------------------------------------------
  // getElementById
  // -------------------------------------------------------------------------

  describe('getElementById', () => {
    let storedRecord: ContextElementRecord;

    beforeAll(async () => {
      storedRecord = await storeContextElement(
        makeStoreInput({
          profile_id: profileId1,
          user_id: userId1,
          dimension: 'factual_profile',
          element_key: 'email',
          element_value: 'alice@example.com',
          source_conversation_id: 'conv-getbyid',
        })
      );
      createdElementIds.push(storedRecord.id);
    });

    it('returns the element when found and userId matches', async () => {
      const result = await getElementById(storedRecord.id, userId1);
      expect(result).not.toBeNull();
      expect(result!.id).toBe(storedRecord.id);
      expect(result!.element_key).toBe('email');
      expect(result!.element_value).toBe('alice@example.com');
    });

    it('returns null when element does not exist', async () => {
      const fakeId = uuidv4();
      const result = await getElementById(fakeId, userId1);
      expect(result).toBeNull();
    });

    it('returns null when userId does not match the element owner', async () => {
      const result = await getElementById(storedRecord.id, userId2);
      expect(result).toBeNull();
    });

    it('returns the correct dimension field', async () => {
      const result = await getElementById(storedRecord.id, userId1);
      expect(result!.dimension).toBe('factual_profile');
    });

    it('returns raw_excerpt_id as null when no excerpt was provided', async () => {
      const result = await getElementById(storedRecord.id, userId1);
      expect(result!.raw_excerpt_id).toBeNull();
    });

    it('returns raw_excerpt_id correctly when excerpt was provided', async () => {
      const withExcerpt = await storeContextElement(
        makeStoreInput({
          profile_id: profileId1,
          user_id: userId1,
          dimension: 'communication_profile',
          element_key: 'verbosity',
          element_value: 'concise',
          source_conversation_id: 'conv-excerpt-id',
          excerpt: {
            message_role: 'user',
            excerpt_text: 'Keep it short please.',
            full_message_hash: 'hash_verbosity_' + uuidv4(),
          },
        })
      );
      createdElementIds.push(withExcerpt.id);
      if (withExcerpt.raw_excerpt_id) createdExcerptIds.push(withExcerpt.raw_excerpt_id);

      const result = await getElementById(withExcerpt.id, userId1);
      expect(result!.raw_excerpt_id).toBe(withExcerpt.raw_excerpt_id);
    });
  });

  // -------------------------------------------------------------------------
  // getExcerptById
  // -------------------------------------------------------------------------

  describe('getExcerptById', () => {
    let excerptRecord: ConversationExcerptRecord;
    let linkedElementId: string;

    beforeAll(async () => {
      const record = await storeContextElement(
        makeStoreInput({
          profile_id: profileId1,
          user_id: userId1,
          dimension: 'emotional_fingerprint',
          element_key: 'tone',
          element_value: 'optimistic',
          source_conversation_id: 'conv-excerpt-fetch',
          source_model: 'claude',
          excerpt: {
            message_role: 'assistant',
            message_timestamp: new Date('2024-03-20T14:30:00Z'),
            excerpt_text: 'I feel very optimistic about this direction.',
            full_message_hash: 'excerpt_hash_' + uuidv4(),
          },
        })
      );

      createdElementIds.push(record.id);
      linkedElementId = record.id;

      const fetched = await getElementById(record.id, userId1);
      const exc = await getExcerptById(fetched!.raw_excerpt_id!);
      excerptRecord = exc!;
      createdExcerptIds.push(fetched!.raw_excerpt_id!);
    });

    it('returns the excerpt when found', async () => {
      expect(excerptRecord).not.toBeNull();
      expect(excerptRecord.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      );
    });

    it('returns correct excerpt fields', async () => {
      expect(excerptRecord.source_conversation_id).toBe('conv-excerpt-fetch');
      expect(excerptRecord.source_model).toBe('claude');
      expect(excerptRecord.message_role).toBe('assistant');
      expect(excerptRecord.excerpt_text).toBe('I feel very optimistic about this direction.');
    });

    it('returns message_timestamp correctly', async () => {
      expect(excerptRecord.message_timestamp).not.toBeNull();
      const ts = new Date(excerptRecord.message_timestamp!);
      expect(ts.getFullYear()).toBe(2024);
      expect(ts.getMonth()).toBe(2); // 0-indexed, March = 2
      expect(ts.getDate()).toBe(20);
    });

    it('returns null for a non-existent excerpt id', async () => {
      const result = await getExcerptById(uuidv4());
      expect(result).toBeNull();
    });

    it('returns full_message_hash in the excerpt record', async () => {
      expect(excerptRecord.full_message_hash).not.toBeNull();
      expect(typeof excerptRecord.full_message_hash).toBe('string');
    });

    it('returns created_at in the excerpt record', async () => {
      expect(excerptRecord.created_at).toBeTruthy();
      expect(() => new Date(excerptRecord.created_at)).not.toThrow();
    });
  });

  // -------------------------------------------------------------------------
  // deleteElementsByProfile
  // -------------------------------------------------------------------------

  describe('deleteElementsByProfile', () => {
    const deleteProfileId = uuidv4();
    const deleteUserId = uuidv4();

    beforeAll(async () => {
      await createUser(deleteUserId);
      await createProfile(deleteProfileId, deleteUserId);

      // Insert several elements
      for (let i = 0; i < 4; i++) {
        const r = await storeContextElement(
          makeStoreInput({
            profile_id: deleteProfileId,
            user_id: deleteUserId,
            dimension: 'factual_profile',
            element_key: `key_${i}`,
            element_value: `value_${i}`,
            source_conversation_id: `conv-delete-${i}`,
          })
        );
        // Don't add to createdElementIds since we're testing deletion
        void r;
      }
    });

    afterAll(async () => {
      // In case test fails partway, clean up
      await cleanupProfile(deleteProfileId).catch(() => undefined);
      await cleanupUser(deleteUserId).catch(() => undefined);
    });

    it('deletes all elements for the given profile', async () => {
      // Verify elements exist first
      const before = await getElementsByProfile(deleteProfileId, deleteUserId);
      expect(before.length).toBe(4);

      await deleteElementsByProfile(deleteProfileId);

      const after = await getElementsByProfile(deleteProfileId, deleteUserId);
      expect(after.length).toBe(0);
    });

    it('does not affect elements belonging to other profiles', async () => {
      // Insert into profileId1 before and after deletion
      const r = await storeContextElement(
        makeStoreInput({
          profile_id: profileId1,
          user_id: userId1,
          dimension: 'factual_profile',
          element_key: 'safe_key',
          element_value: 'safe_value',
          source_conversation_id: 'conv-safe',
        })
      );
      createdElementIds.push(r.id);

      await deleteElementsByProfile(deleteProfileId);

      const safeElements = await getElementsByProfile(profileId1, userId1);
      const returnedIds = safeElements.map((e) => e.id);
      expect(returnedIds).toContain(r.id);
    });

    it('is idempotent — calling twice does not throw', async () => {
      await expect(deleteElementsByProfile(deleteProfileId)).resolves.toBeUndefined();
      await expect(deleteElementsByProfile(deleteProfileId)).resolves.toBeUndefined();
    });

    it('resolves with undefined (no return value)', async () => {
      const result = await deleteElementsByProfile(profileId2);
      expect(result).toBeUndefined();
    });
  });

  // -------------------------------------------------------------------------
  // Transaction integrity
  // -------------------------------------------------------------------------

  describe('transaction integrity', () => {
    it('does not create an excerpt if element insert would fail', async () => {
      // Attempt to insert with an invalid dimension to trigger a DB check constraint
      const invalidInput = {
        profile_id: profileId1,
        user_id: userId1,
        dimension: 'invalid_dimension' as any,
        element_key: 'key',
        element_value: 'value',
        source_conversation_id: 'conv-tx-fail',
        source_model: 'chatgpt',
        excerpt: {
          message_role: 'user' as const,
          excerpt_text: 'This excerpt should not persist.',
          full_message_hash: 'tx_fail_hash_' + uuidv4(),
        },
      };

      await expect(storeContextElement(invalidInput)).rejects.toThrow();

      // The excerpt with the hash should NOT exist in the DB
      const row = await db.query(
        `SELECT id FROM conversation_excerpts WHERE full_message_hash = $1`,
        [invalidInput.excerpt.full_message_hash]
      );
      expect(row.rows.length).toBe(0);
    });

    it('does not create an element if excerpt insert fails (simulated by constraint)', async () => {
      // Force an excerpt failure by providing a message_role that violates check
      const invalidExcerptInput = {
        profile_id: profileId1,
        user_id: userId1,
        dimension: 'factual_profile' as const,
        element_key: 'tx_test_key',
        element_value: 'tx_test_value',
        source_conversation_id: 'conv-tx-excerpt-fail',
        source_model: 'chatgpt',
        excerpt: {
          message_role: 'invalid_role' as any,
          excerpt_text: 'Should not persist.',
        },
      };

      await expect(storeContextElement(invalidExcerptInput)).rejects.toThrow();

      // Verify no dangling element was created
      const row = await db.query(
        `SELECT id FROM context_elements
         WHERE profile_id = $1 AND element_key = $2`,
        [profileId1, 'tx_test_key']
      );
      // Should not have persisted
      const found = row.rows.find((r: any) => r.element_key === 'tx_test_key');
      expect(found).toBeUndefined();
    });
  });

  // -------------------------------------------------------------------------
  // Edge cases and data integrity
  // -------------------------------------------------------------------------

  describe('edge cases', () => {
    it('handles element_value as an array', async () => {
      const input = makeStoreInput({
        profile_id: profileId1,
        user_id: userId1,
        dimension: 'knowledge_graph',
        element_key: 'languages',
        element_value: ['English', 'Spanish', 'French'],
        source_conversation_id: 'conv-array-val',
      });

      const record = await storeContextElement(input);
      createdElementIds.push(record.id);

      expect(Array.isArray(record.element_value)).toBe(true);
      expect(record.element_value).toEqual(['English', 'Spanish', 'French']);
    });

    it('handles element_value as a number', async () => {
      const input = makeStoreInput({
        profile_id: profileId1,
        user_id: userId1,
        dimension: 'factual_profile',
        element_key: 'age',
        element_value: 42,
        source_conversation_id: 'conv-num-val',
      });

      const record = await storeContextElement(input);
      createdElementIds.push(record.id);

      expect(record.element_value).toBe(42);
    });

    it('handles element_value as null', async () => {
      const input = makeStoreInput({
        profile_id: profileId1,
        user_id: userId1,
        dimension: 'factual_profile',
        element_key: 'nickname',
        element_value: null,
        source_conversation_id: 'conv-null-val',
      });

      const record = await storeContextElement(input);
      createdElementIds.push(record.id);

      expect(record.element_value).toBeNull();
    });

    it('handles element_value as boolean', async () => {
      const input = makeStoreInput({
        profile_id: profileId1,
        user_id: userId1,
        dimension: 'reasoning_style',
        element_key: 'prefers_examples',
        element_value: true,
        source_conversation_id: 'conv-bool-val',
      });

      const record = await storeContextElement(input);
      createdElementIds.push(record.id);

      expect(record.element_value).toBe(true);
    });

    it('multiple elements can share the same element_key within a profile', async () => {
      const input1 = makeStoreInput({
        profile_id: profileId1,
        user_id: userId1,
        dimension: 'factual_profile',
        element_key: 'duplicate_key',
        element_value: 'value_one',
        source_conversation_id: 'conv-dup-key-1',
      });
      const input2 = makeStoreInput({
        profile_id: profileId1,
        user_id: userId1,
        dimension: 'factual_profile',
        element_key: 'duplicate_key',
        element_value: 'value_two',
        source_conversation_id: 'conv-dup-key-2',
      });

      const r1 = await storeContextElement(input1);
      const r2 = await storeContextElement(input2);
      createdElementIds.push(r1.id, r2.id);

      expect(r1.id).not.toBe(r2.id);
      expect(r1.element_value).toBe('value_one');
      expect(r2.element_value).toBe('value_two');
    });

    it('extracted_at defaults to a recent timestamp', async () => {
      const before = new Date();
      const input = makeStoreInput({
        profile_id: profileId1,
        user_id: userId1,
        dimension: 'emotional_fingerprint',
        element_key: 'timestamp_test',
        element_value: 'now',
        source_conversation_id: 'conv-ts-test',
      });

      const record = await storeContextElement(input);
      createdElementIds.push(record.id);
      const after = new Date();

      const extractedAt = new Date(record.extracted_at);
      expect(extractedAt.getTime()).toBeGreaterThanOrEqual(before.getTime() - 1000);
      expect(extractedAt.getTime()).toBeLessThanOrEqual(after.getTime() + 1000);
    });

    it('stores and retrieves Unicode content in excerpt_text', async () => {
      const unicodeText = '日本語テスト 🎉 العربية Ünïcödé';
      const input = makeStoreInput({
        profile_id: profileId1,
        user_id: userId1,
        dimension: 'communication_profile',
        element_key: 'language_preference',
        element_value: 'multilingual',
        source_conversation_id: 'conv-unicode',
        excerpt: {
          message_role: 'user',
          excerpt_text: unicodeText,
        },
      });

      const record = await storeContextElement(input);
      createdElementIds.push(record.id);
      if (record.raw_excerpt_id) createdExcerptIds.push(record.raw_excerpt_id);

      const excerpt = await getExcerptById(record.raw_excerpt_id!);
      expect(excerpt!.excerpt_text).toBe(unicodeText);
    });
  });
});