import {
  getProfileInventory,
  getElementAttribution,
  persistExtractedElement,
} from './inventoryService';
import * as repo from './inventoryRepository';
import {
  ContextElementRecord,
  ConversationExcerptRecord,
  LMEFDimension,
  StoreContextElementInput,
} from '../types/contextInventory';

jest.mock('./inventoryRepository');

const mockedRepo = repo as jest.Mocked<typeof repo>;

// ─── Fixtures ───────────────────────────────────────────────────────────────

const PROFILE_ID = 'profile-uuid-001';
const USER_ID = 'user-uuid-001';
const ELEMENT_ID = 'element-uuid-001';
const EXCERPT_ID = 'excerpt-uuid-001';

function makeElement(
  overrides: Partial<ContextElementRecord> = {}
): ContextElementRecord {
  return {
    id: ELEMENT_ID,
    profile_id: PROFILE_ID,
    user_id: USER_ID,
    dimension: 'factual_profile',
    element_key: 'name',
    element_value: 'Maya Arazi',
    source_conversation_id: 'conv-001',
    source_model: 'chatgpt',
    extracted_at: '2024-01-15T10:00:00.000Z',
    raw_excerpt_id: null,
    created_at: '2024-01-15T10:00:00.000Z',
    updated_at: '2024-01-15T10:00:00.000Z',
    ...overrides,
  };
}

function makeExcerpt(
  overrides: Partial<ConversationExcerptRecord> = {}
): ConversationExcerptRecord {
  return {
    id: EXCERPT_ID,
    source_conversation_id: 'conv-001',
    source_model: 'chatgpt',
    message_role: 'user',
    message_timestamp: '2024-01-15T09:55:00.000Z',
    excerpt_text: 'My name is Maya and I prefer analytical reasoning.',
    full_message_hash: 'abc123hashvalue',
    created_at: '2024-01-15T10:00:00.000Z',
    ...overrides,
  };
}

function makeStoreInput(
  overrides: Partial<StoreContextElementInput> = {}
): StoreContextElementInput {
  return {
    profile_id: PROFILE_ID,
    user_id: USER_ID,
    dimension: 'factual_profile',
    element_key: 'name',
    element_value: 'Maya Arazi',
    source_conversation_id: 'conv-001',
    source_model: 'chatgpt',
    ...overrides,
  };
}

// ─── getProfileInventory ─────────────────────────────────────────────────────

describe('getProfileInventory', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns a well-formed InventoryResponse for a profile with elements', async () => {
    const elements: ContextElementRecord[] = [
      makeElement({ dimension: 'factual_profile', element_key: 'name' }),
      makeElement({
        id: 'element-uuid-002',
        dimension: 'factual_profile',
        element_key: 'location',
        element_value: 'Tel Aviv',
      }),
      makeElement({
        id: 'element-uuid-003',
        dimension: 'reasoning_style',
        element_key: 'preferred_style',
        element_value: 'analytical',
      }),
      makeElement({
        id: 'element-uuid-004',
        dimension: 'communication_profile',
        element_key: 'preferred_tone',
        element_value: 'formal',
      }),
      makeElement({
        id: 'element-uuid-005',
        dimension: 'knowledge_graph',
        element_key: 'domain',
        element_value: 'software_engineering',
      }),
      makeElement({
        id: 'element-uuid-006',
        dimension: 'emotional_fingerprint',
        element_key: 'baseline_sentiment',
        element_value: 'positive',
      }),
    ];

    mockedRepo.getElementsByProfile.mockResolvedValueOnce(elements);

    const result = await getProfileInventory(PROFILE_ID, USER_ID);

    expect(mockedRepo.getElementsByProfile).toHaveBeenCalledOnce();
    expect(mockedRepo.getElementsByProfile).toHaveBeenCalledWith(
      PROFILE_ID,
      USER_ID
    );

    expect(result.profile_id).toBe(PROFILE_ID);
    expect(result.user_id).toBe(USER_ID);
    expect(result.total_count).toBe(6);
    expect(result.elements).toHaveLength(6);

    expect(result.dimensions_summary).toEqual({
      factual_profile: 2,
      reasoning_style: 1,
      communication_profile: 1,
      knowledge_graph: 1,
      emotional_fingerprint: 1,
    });
  });

  it('returns zero counts for all dimensions when profile has no elements', async () => {
    mockedRepo.getElementsByProfile.mockResolvedValueOnce([]);

    const result = await getProfileInventory(PROFILE_ID, USER_ID);

    expect(result.total_count).toBe(0);
    expect(result.elements).toHaveLength(0);
    expect(result.dimensions_summary).toEqual({
      factual_profile: 0,
      reasoning_style: 0,
      communication_profile: 0,
      knowledge_graph: 0,
      emotional_fingerprint: 0,
    });
  });

  it('maps elements to InventoryResponseItem omitting internal fields', async () => {
    const element = makeElement({ raw_excerpt_id: EXCERPT_ID });
    mockedRepo.getElementsByProfile.mockResolvedValueOnce([element]);

    const result = await getProfileInventory(PROFILE_ID, USER_ID);

    const item = result.elements[0];
    expect(item.id).toBe(ELEMENT_ID);
    expect(item.dimension).toBe('factual_profile');
    expect(item.element_key).toBe('name');
    expect(item.element_value).toBe('Maya Arazi');
    expect(item.source_conversation_id).toBe('conv-001');
    expect(item.source_model).toBe('chatgpt');
    expect(item.extracted_at).toBe('2024-01-15T10:00:00.000Z');

    // Internal fields must not be present on the item
    expect(item).not.toHaveProperty('profile_id');
    expect(item).not.toHaveProperty('user_id');
    expect(item).not.toHaveProperty('raw_excerpt_id');
    expect(item).not.toHaveProperty('created_at');
    expect(item).not.toHaveProperty('updated_at');
  });

  it('includes profile_id and user_id at the top level of the response', async () => {
    mockedRepo.getElementsByProfile.mockResolvedValueOnce([makeElement()]);

    const result = await getProfileInventory(PROFILE_ID, USER_ID);

    expect(result.profile_id).toBe(PROFILE_ID);
    expect(result.user_id).toBe(USER_ID);
  });

  it('accumulates dimensions_summary correctly for multiple elements per dimension', async () => {
    const elements: ContextElementRecord[] = [
      makeElement({ id: 'e1', dimension: 'knowledge_graph', element_key: 'domain1' }),
      makeElement({ id: 'e2', dimension: 'knowledge_graph', element_key: 'domain2' }),
      makeElement({ id: 'e3', dimension: 'knowledge_graph', element_key: 'domain3' }),
      makeElement({ id: 'e4', dimension: 'emotional_fingerprint', element_key: 'trait1' }),
    ];
    mockedRepo.getElementsByProfile.mockResolvedValueOnce(elements);

    const result = await getProfileInventory(PROFILE_ID, USER_ID);

    expect(result.dimensions_summary.knowledge_graph).toBe(3);
    expect(result.dimensions_summary.emotional_fingerprint).toBe(1);
    expect(result.dimensions_summary.factual_profile).toBe(0);
    expect(result.dimensions_summary.reasoning_style).toBe(0);
    expect(result.dimensions_summary.communication_profile).toBe(0);
  });

  it('propagates repository errors to the caller', async () => {
    mockedRepo.getElementsByProfile.mockRejectedValueOnce(
      new Error('DB connection lost')
    );

    await expect(getProfileInventory(PROFILE_ID, USER_ID)).rejects.toThrow(
      'DB connection lost'
    );
  });

  it('passes userId to the repository for ownership enforcement', async () => {
    mockedRepo.getElementsByProfile.mockResolvedValueOnce([]);

    await getProfileInventory(PROFILE_ID, 'different-user-id');

    expect(mockedRepo.getElementsByProfile).toHaveBeenCalledWith(
      PROFILE_ID,
      'different-user-id'
    );
  });
});

// ─── getElementAttribution ───────────────────────────────────────────────────

describe('getElementAttribution', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns attribution with excerpt when raw_excerpt_id is set', async () => {
    const element = makeElement({ raw_excerpt_id: EXCERPT_ID });
    const excerpt = makeExcerpt();

    mockedRepo.getElementById.mockResolvedValueOnce(element);
    mockedRepo.getExcerptById.mockResolvedValueOnce(excerpt);

    const result = await getElementAttribution(ELEMENT_ID, USER_ID);

    expect(mockedRepo.getElementById).toHaveBeenCalledWith(ELEMENT_ID, USER_ID);
    expect(mockedRepo.getExcerptById).toHaveBeenCalledWith(EXCERPT_ID);

    expect(result.element_id).toBe(ELEMENT_ID);
    expect(result.dimension).toBe('factual_profile');
    expect(result.element_key).toBe('name');
    expect(result.source_conversation_id).toBe('conv-001');
    expect(result.source_model).toBe('chatgpt');
    expect(result.extracted_at).toBe('2024-01-15T10:00:00.000Z');

    expect(result.excerpt).not.toBeNull();
    expect(result.excerpt!.id).toBe(EXCERPT_ID);
    expect(result.excerpt!.message_role).toBe('user');
    expect(result.excerpt!.message_timestamp).toBe('2024-01-15T09:55:00.000Z');
    expect(result.excerpt!.excerpt_text).toBe(
      'My name is Maya and I prefer analytical reasoning.'
    );
  });

  it('returns excerpt: null when raw_excerpt_id is null', async () => {
    const element = makeElement({ raw_excerpt_id: null });
    mockedRepo.getElementById.mockResolvedValueOnce(element);

    const result = await getElementAttribution(ELEMENT_ID, USER_ID);

    expect(mockedRepo.getExcerptById).not.toHaveBeenCalled();
    expect(result.excerpt).toBeNull();
  });

  it('throws 404 error when element is not found', async () => {
    mockedRepo.getElementById.mockResolvedValueOnce(null);

    await expect(getElementAttribution(ELEMENT_ID, USER_ID)).rejects.toMatchObject(
      {
        statusCode: 404,
      }
    );

    expect(mockedRepo.getExcerptById).not.toHaveBeenCalled();
  });

  it('throws 404 error when element is not owned by userId', async () => {
    // Repository returns null when ownership check fails
    mockedRepo.getElementById.mockResolvedValueOnce(null);

    await expect(
      getElementAttribution(ELEMENT_ID, 'wrong-user-id')
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('returns excerpt: null gracefully when excerpt record is missing despite raw_excerpt_id being set', async () => {
    const element = makeElement({ raw_excerpt_id: EXCERPT_ID });
    mockedRepo.getElementById.mockResolvedValueOnce(element);
    mockedRepo.getExcerptById.mockResolvedValueOnce(null);

    const result = await getElementAttribution(ELEMENT_ID, USER_ID);

    expect(result.excerpt).toBeNull();
  });

  it('assembles SourceAttributionResponse with correct field names', async () => {
    const element = makeElement({
      dimension: 'reasoning_style',
      element_key: 'preferred_style',
      raw_excerpt_id: null,
    });
    mockedRepo.getElementById.mockResolvedValueOnce(element);

    const result = await getElementAttribution(ELEMENT_ID, USER_ID);

    // Verify all required fields are present
    expect(Object.keys(result)).toEqual(
      expect.arrayContaining([
        'element_id',
        'dimension',
        'element_key',
        'source_conversation_id',
        'source_model',
        'extracted_at',
        'excerpt',
      ])
    );
  });

  it('propagates repository errors from getElementById', async () => {
    mockedRepo.getElementById.mockRejectedValueOnce(
      new Error('Query timeout')
    );

    await expect(getElementAttribution(ELEMENT_ID, USER_ID)).rejects.toThrow(
      'Query timeout'
    );
  });

  it('propagates repository errors from getExcerptById', async () => {
    const element = makeElement({ raw_excerpt_id: EXCERPT_ID });
    mockedRepo.getElementById.mockResolvedValueOnce(element);
    mockedRepo.getExcerptById.mockRejectedValueOnce(
      new Error('Excerpt fetch failed')
    );

    await expect(getElementAttribution(ELEMENT_ID, USER_ID)).rejects.toThrow(
      'Excerpt fetch failed'
    );
  });

  it('passes userId to getElementById for ownership enforcement', async () => {
    mockedRepo.getElementById.mockResolvedValueOnce(null);

    await expect(
      getElementAttribution(ELEMENT_ID, 'specific-user-id')
    ).rejects.toMatchObject({ statusCode: 404 });

    expect(mockedRepo.getElementById).toHaveBeenCalledWith(
      ELEMENT_ID,
      'specific-user-id'
    );
  });
});

// ─── persistExtractedElement ─────────────────────────────────────────────────

describe('persistExtractedElement', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const VALID_DIMENSIONS: LMEFDimension[] = [
    'factual_profile',
    'reasoning_style',
    'communication_profile',
    'knowledge_graph',
    'emotional_fingerprint',
  ];

  it.each(VALID_DIMENSIONS)(
    'accepts valid dimension "%s"',
    async (dimension) => {
      const input = makeStoreInput({ dimension });
      const stored = makeElement({ dimension });
      mockedRepo.storeContextElement.mockResolvedValueOnce(stored);

      const result = await persistExtractedElement(input);

      expect(mockedRepo.storeContextElement).toHaveBeenCalledOnce();
      expect(result.dimension).toBe(dimension);
    }
  );

  it('throws 400 error for an invalid dimension value', async () => {
    const input = makeStoreInput({
      dimension: 'invalid_dimension' as LMEFDimension,
    });

    await expect(persistExtractedElement(input)).rejects.toMatchObject({
      statusCode: 400,
    });

    expect(mockedRepo.storeContextElement).not.toHaveBeenCalled();
  });

  it('throws 400 for an empty string dimension', async () => {
    const input = makeStoreInput({ dimension: '' as LMEFDimension });

    await expect(persistExtractedElement(input)).rejects.toMatchObject({
      statusCode: 400,
    });

    expect(mockedRepo.storeContextElement).not.toHaveBeenCalled();
  });

  it('trims excerpt_text to 500 characters before storage', async () => {
    const longText = 'A'.repeat(600);
    const input = makeStoreInput({
      excerpt: {
        message_role: 'user',
        excerpt_text: longText,
      },
    });

    const stored = makeElement({ raw_excerpt_id: EXCERPT_ID });
    mockedRepo.storeContextElement.mockResolvedValueOnce(stored);

    await persistExtractedElement(input);

    expect(mockedRepo.storeContextElement).toHaveBeenCalledOnce();
    const calledWith = mockedRepo.storeContextElement.mock.calls[0][0];
    expect(calledWith.excerpt!.excerpt_text).toHaveLength(500);
    expect(calledWith.excerpt!.excerpt_text).toBe('A'.repeat(500));
  });

  it('does not modify excerpt_text that is exactly 500 characters', async () => {
    const text500 = 'B'.repeat(500);
    const input = makeStoreInput({
      excerpt: {
        message_role: 'assistant',
        excerpt_text: text500,
      },
    });

    const stored = makeElement({ raw_excerpt_id: EXCERPT_ID });
    mockedRepo.storeContextElement.mockResolvedValueOnce(stored);

    await persistExtractedElement(input);

    const calledWith = mockedRepo.storeContextElement.mock.calls[0][0];
    expect(calledWith.excerpt!.excerpt_text).toHaveLength(500);
  });

  it('does not modify excerpt_text shorter than 500 characters', async () => {
    const shortText = 'Short excerpt.';
    const input = makeStoreInput({
      excerpt: {
        message_role: 'user',
        excerpt_text: shortText,
      },
    });

    const stored = makeElement({ raw_excerpt_id: EXCERPT_ID });
    mockedRepo.storeContextElement.mockResolvedValueOnce(stored);

    await persistExtractedElement(input);

    const calledWith = mockedRepo.storeContextElement.mock.calls[0][0];
    expect(calledWith.excerpt!.excerpt_text).toBe(shortText);
  });

  it('passes input through unchanged when no excerpt is provided', async () => {
    const input = makeStoreInput(); // no excerpt field
    const stored = makeElement();
    mockedRepo.storeContextElement.mockResolvedValueOnce(stored);

    await persistExtractedElement(input);

    const calledWith = mockedRepo.storeContextElement.mock.calls[0][0];
    expect(calledWith.excerpt).toBeUndefined();
  });

  it('returns the stored ContextElementRecord from the repository', async () => {
    const input = makeStoreInput();
    const stored = makeElement({ id: 'new-element-id' });
    mockedRepo.storeContextElement.mockResolvedValueOnce(stored);

    const result = await persistExtractedElement(input);

    expect(result).toEqual(stored);
  });

  it('preserves all other excerpt fields when trimming text', async () => {
    const msgDate = new Date('2024-03-01T12:00:00.000Z');
    const input = makeStoreInput({
      excerpt: {
        message_role: 'assistant',
        message_timestamp: msgDate,
        excerpt_text: 'X'.repeat(700),
        full_message_hash: 'sha256hashvalue',
      },
    });

    const stored = makeElement({ raw_excerpt_id: EXCERPT_ID });
    mockedRepo.storeContextElement.mockResolvedValueOnce(stored);

    await persistExtractedElement(input);

    const calledWith = mockedRepo.storeContextElement.mock.calls[0][0];
    expect(calledWith.excerpt!.message_role).toBe('assistant');
    expect(calledWith.excerpt!.message_timestamp).toBe(msgDate);
    expect(calledWith.excerpt!.full_message_hash).toBe('sha256hashvalue');
    expect(calledWith.excerpt!.excerpt_text).toHaveLength(500);
  });

  it('propagates repository errors to the caller', async () => {
    const input = makeStoreInput();
    mockedRepo.storeContextElement.mockRejectedValueOnce(
      new Error('Insert failed: FK violation')
    );

    await expect(persistExtractedElement(input)).rejects.toThrow(
      'Insert failed: FK violation'
    );
  });

  it('validates dimension before calling repository', async () => {
    const input = makeStoreInput({ dimension: 'nonexistent' as LMEFDimension });

    await expect(persistExtractedElement(input)).rejects.toMatchObject({
      statusCode: 400,
    });

    // Repository must not be touched on validation failure
    expect(mockedRepo.storeContextElement).not.toHaveBeenCalled();
  });

  it('passes profile_id and user_id unchanged to the repository', async () => {
    const input = makeStoreInput({
      profile_id: 'specific-profile-id',
      user_id: 'specific-user-id',
    });
    const stored = makeElement({
      profile_id: 'specific-profile-id',
      user_id: 'specific-user-id',
    });
    mockedRepo.storeContextElement.mockResolvedValueOnce(stored);

    await persistExtractedElement(input);

    const calledWith = mockedRepo.storeContextElement.mock.calls[0][0];
    expect(calledWith.profile_id).toBe('specific-profile-id');
    expect(calledWith.user_id).toBe('specific-user-id');
  });

  it('passes element_value of any JSON-compatible type', async () => {
    const complexValue = {
      tags: ['analytical', 'structured'],
      confidence: 0.92,
      nested: { level: 2 },
    };
    const input = makeStoreInput({
      dimension: 'knowledge_graph',
      element_key: 'expertise',
      element_value: complexValue,
    });
    const stored = makeElement({
      dimension: 'knowledge_graph',
      element_value: complexValue,
    });
    mockedRepo.storeContextElement.mockResolvedValueOnce(stored);

    const result = await persistExtractedElement(input);

    expect(result.element_value).toEqual(complexValue);
  });
});

// ─── Integration-style: buildDimensionsSummary edge cases ────────────────────

describe('dimensions_summary edge cases via getProfileInventory', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('always includes all five dimensions even when some have zero elements', async () => {
    const elements: ContextElementRecord[] = [
      makeElement({ dimension: 'factual_profile' }),
    ];
    mockedRepo.getElementsByProfile.mockResolvedValueOnce(elements);

    const result = await getProfileInventory(PROFILE_ID, USER_ID);

    expect(result.dimensions_summary).toHaveProperty('factual_profile', 1);
    expect(result.dimensions_summary).toHaveProperty('reasoning_style', 0);
    expect(result.dimensions_summary).toHaveProperty('communication_profile', 0);
    expect(result.dimensions_summary).toHaveProperty('knowledge_graph', 0);
    expect(result.dimensions_summary).toHaveProperty('emotional_fingerprint', 0);
  });

  it('total_count matches the length of elements array', async () => {
    const elements = Array.from({ length: 17 }, (_, i) =>
      makeElement({ id: `element-${i}`, element_key: `key_${i}` })
    );
    mockedRepo.getElementsByProfile.mockResolvedValueOnce(elements);

    const result = await getProfileInventory(PROFILE_ID, USER_ID);

    expect(result.total_count).toBe(17);
    expect(result.elements).toHaveLength(17);
  });

  it('dimensions_summary values sum to total_count', async () => {
    const elements: ContextElementRecord[] = [
      makeElement({ id: 'e1', dimension: 'factual_profile' }),
      makeElement({ id: 'e2', dimension: 'factual_profile' }),
      makeElement({ id: 'e3', dimension: 'reasoning_style' }),
      makeElement({ id: 'e4', dimension: 'emotional_fingerprint' }),
    ];
    mockedRepo.getElementsByProfile.mockResolvedValueOnce(elements);

    const result = await getProfileInventory(PROFILE_ID, USER_ID);

    const summaryTotal = Object.values(result.dimensions_summary).reduce(
      (sum, count) => sum + count,
      0
    );
    expect(summaryTotal).toBe(result.total_count);
  });
});

// ─── Type safety tests ───────────────────────────────────────────────────────

describe('SourceAttributionResponse structure', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('excerpt object contains only the expected subset of ConversationExcerptRecord fields', async () => {
    const element = makeElement({ raw_excerpt_id: EXCERPT_ID });
    const excerpt = makeExcerpt({
      full_message_hash: 'should-not-appear',
      source_conversation_id: 'should-not-appear-either',
    });

    mockedRepo.getElementById.mockResolvedValueOnce(element);
    mockedRepo.getExcerptById.mockResolvedValueOnce(excerpt);

    const result = await getElementAttribution(ELEMENT_ID, USER_ID);

    expect(result.excerpt).not.toBeNull();
    const excerptKeys = Object.keys(result.excerpt!);

    // Must include these
    expect(excerptKeys).toContain('id');
    expect(excerptKeys).toContain('message_role');
    expect(excerptKeys).toContain('message_timestamp');
    expect(excerptKeys).toContain('excerpt_text');

    // Must NOT expose internal/redundant fields
    expect(excerptKeys).not.toContain('full_message_hash');
    expect(excerptKeys).not.toContain('source_conversation_id');
    expect(excerptKeys).not.toContain('source_model');
    expect(excerptKeys).not.toContain('created_at');
  });

  it('handles null message_timestamp in excerpt gracefully', async () => {
    const element = makeElement({ raw_excerpt_id: EXCERPT_ID });
    const excerpt = makeExcerpt({ message_timestamp: null });

    mockedRepo.getElementById.mockResolvedValueOnce(element);
    mockedRepo.getExcerptById.mockResolvedValueOnce(excerpt);

    const result = await getElementAttribution(ELEMENT_ID, USER_ID);

    expect(result.excerpt!.message_timestamp).toBeNull();
  });
});