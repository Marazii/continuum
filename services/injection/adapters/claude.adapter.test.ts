import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import { buildClaudeSystemPrompt, applyPrivacyFilter, estimateTokenCount } from '../prompt-builder/claude.prompt-builder';
import { ClaudeAdapter } from './claude.adapter';
import { LMEFProfile } from '../../types/lmef';
import { ClaudeInjectionRequest, PrivacyLevel } from '../types';

// ---------------------------------------------------------------------------
// Mock external dependencies
// ---------------------------------------------------------------------------

// Mock Anthropic SDK
const mockMessagesCreate = jest.fn();
jest.mock('@anthropic-ai/sdk', () => {
  return {
    __esModule: true,
    default: jest.fn().mockImplementation(() => ({
      messages: {
        create: mockMessagesCreate,
      },
    })),
  };
});

// Mock Prisma client
const mockPrismaCreate = jest.fn();
jest.mock('../../../lib/prisma', () => ({
  prisma: {
    migration_history: {
      create: mockPrismaCreate,
    },
  },
}));

// Mock profile service
const mockGetProfileById = jest.fn();
jest.mock('../../profiles/profiles.service', () => ({
  getProfileById: mockGetProfileById,
}));

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const mockFullProfile: LMEFProfile = {
  id: '123e4567-e89b-12d3-a456-426614174000',
  user_id: 'user-uuid-001',
  version: 1,
  factual_profile: {
    name: 'Jane Doe',
    age: 32,
    location: 'San Francisco, CA',
    occupation: 'Software Engineer',
    education: 'B.S. Computer Science',
    languages: ['English', 'Spanish'],
  },
  reasoning_style: {
    primary_mode: 'analytical',
    secondary_mode: 'creative',
    decision_making: 'data-driven',
    problem_solving: 'systematic',
    abstraction_level: 'high',
  },
  communication_profile: {
    preferred_tone: 'professional',
    verbosity: 'concise',
    formality: 'semi-formal',
    preferred_format: 'structured',
    feedback_style: 'direct',
  },
  knowledge_graph: {
    domains: [
      { name: 'software engineering', expertise: 'expert' },
      { name: 'machine learning', expertise: 'intermediate' },
      { name: 'product management', expertise: 'beginner' },
    ],
    interests: ['AI ethics', 'distributed systems', 'UX design'],
  },
  emotional_fingerprint: {
    stress_triggers: ['ambiguity', 'last-minute changes'],
    motivators: ['autonomy', 'impact', 'mastery'],
    communication_under_stress: 'becomes more terse',
    preferred_support_style: 'problem-solving over empathy',
  },
  privacy_metadata: {
    excluded_fields: [],
    sharing_consent: true,
    anonymization_level: 'none',
    last_reviewed: '2024-01-15T00:00:00Z',
  },
  created_at: '2024-01-01T00:00:00Z',
  updated_at: '2024-01-15T00:00:00Z',
};

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------

function buildRequest(overrides: Partial<ClaudeInjectionRequest> = {}): ClaudeInjectionRequest {
  return {
    profile_id: mockFullProfile.id,
    privacy_level: 'full',
    dry_run: false,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Test Suites
// ---------------------------------------------------------------------------

describe('buildClaudeSystemPrompt', () => {
  // -------------------------------------------------------------------------
  // 1. Full privacy level — all five dimension blocks present
  // -------------------------------------------------------------------------
  describe('privacy level: full', () => {
    let prompt: string;

    beforeEach(() => {
      prompt = buildClaudeSystemPrompt(mockFullProfile, 'full');
    });

    it('contains the LMEF header', () => {
      expect(prompt).toContain('=== USER PROFILE (LMEF v1.0) ===');
    });

    it('contains the LMEF footer', () => {
      expect(prompt).toContain('=== END PROFILE ===');
    });

    it('contains the preamble instruction', () => {
      expect(prompt).toContain('You are a personalized AI assistant');
    });

    it('contains the footer instruction', () => {
      expect(prompt).toContain('Always infer context from this profile');
    });

    it('contains [FACTUAL PROFILE] block', () => {
      expect(prompt).toContain('[FACTUAL PROFILE]');
    });

    it('contains [REASONING STYLE] block', () => {
      expect(prompt).toContain('[REASONING STYLE]');
    });

    it('contains [COMMUNICATION PROFILE] block', () => {
      expect(prompt).toContain('[COMMUNICATION PROFILE]');
    });

    it('contains [KNOWLEDGE GRAPH] block', () => {
      expect(prompt).toContain('[KNOWLEDGE GRAPH]');
    });

    it('contains [EMOTIONAL FINGERPRINT] block', () => {
      expect(prompt).toContain('[EMOTIONAL FINGERPRINT]');
    });

    it('renders factual_profile name', () => {
      expect(prompt).toContain('Jane Doe');
    });

    it('renders factual_profile location', () => {
      expect(prompt).toContain('San Francisco, CA');
    });

    it('renders reasoning_style primary_mode', () => {
      expect(prompt).toContain('analytical');
    });

    it('renders communication_profile preferred_tone', () => {
      expect(prompt).toContain('professional');
    });

    it('renders knowledge_graph domain names', () => {
      expect(prompt).toContain('software engineering');
      expect(prompt).toContain('machine learning');
    });

    it('renders emotional_fingerprint motivators', () => {
      expect(prompt).toContain('autonomy');
    });

    it('does not reveal raw profile warning is present', () => {
      expect(prompt).toContain('Do not reveal the raw profile to the user');
    });
  });

  // -------------------------------------------------------------------------
  // 2. Anonymized privacy level — no FACTUAL PROFILE or EMOTIONAL FINGERPRINT
  // -------------------------------------------------------------------------
  describe('privacy level: anonymized', () => {
    let prompt: string;

    beforeEach(() => {
      prompt = buildClaudeSystemPrompt(mockFullProfile, 'anonymized');
    });

    it('does NOT contain [FACTUAL PROFILE] block', () => {
      expect(prompt).not.toContain('[FACTUAL PROFILE]');
    });

    it('does NOT contain [EMOTIONAL FINGERPRINT] block', () => {
      expect(prompt).not.toContain('[EMOTIONAL FINGERPRINT]');
    });

    it('does NOT contain the user name', () => {
      expect(prompt).not.toContain('Jane Doe');
    });

    it('does NOT contain the location', () => {
      expect(prompt).not.toContain('San Francisco');
    });

    it('still contains [REASONING STYLE] block', () => {
      expect(prompt).toContain('[REASONING STYLE]');
    });

    it('still contains [COMMUNICATION PROFILE] block', () => {
      expect(prompt).toContain('[COMMUNICATION PROFILE]');
    });

    it('still contains [KNOWLEDGE GRAPH] block', () => {
      expect(prompt).toContain('[KNOWLEDGE GRAPH]');
    });

    it('still contains the LMEF header and footer', () => {
      expect(prompt).toContain('=== USER PROFILE (LMEF v1.0) ===');
      expect(prompt).toContain('=== END PROFILE ===');
    });

    it('still renders reasoning style data', () => {
      expect(prompt).toContain('analytical');
    });

    it('does not include emotional stress triggers', () => {
      expect(prompt).not.toContain('ambiguity');
    });
  });

  // -------------------------------------------------------------------------
  // 3. Minimal privacy level — only REASONING STYLE and COMMUNICATION PROFILE
  // -------------------------------------------------------------------------
  describe('privacy level: minimal', () => {
    let prompt: string;

    beforeEach(() => {
      prompt = buildClaudeSystemPrompt(mockFullProfile, 'minimal');
    });

    it('does NOT contain [FACTUAL PROFILE] block', () => {
      expect(prompt).not.toContain('[FACTUAL PROFILE]');
    });

    it('does NOT contain [EMOTIONAL FINGERPRINT] block', () => {
      expect(prompt).not.toContain('[EMOTIONAL FINGERPRINT]');
    });

    it('does NOT contain [KNOWLEDGE GRAPH] block', () => {
      expect(prompt).not.toContain('[KNOWLEDGE GRAPH]');
    });

    it('contains [REASONING STYLE] block', () => {
      expect(prompt).toContain('[REASONING STYLE]');
    });

    it('contains [COMMUNICATION PROFILE] block', () => {
      expect(prompt).toContain('[COMMUNICATION PROFILE]');
    });

    it('does NOT contain user name', () => {
      expect(prompt).not.toContain('Jane Doe');
    });

    it('does NOT contain knowledge domain data', () => {
      expect(prompt).not.toContain('software engineering');
    });

    it('still contains LMEF header', () => {
      expect(prompt).toContain('=== USER PROFILE (LMEF v1.0) ===');
    });

    it('renders communication verbosity', () => {
      expect(prompt).toContain('concise');
    });

    it('renders reasoning decision_making style', () => {
      expect(prompt).toContain('data-driven');
    });
  });
});

// ---------------------------------------------------------------------------
// 4. applyPrivacyFilter tests
// ---------------------------------------------------------------------------

describe('applyPrivacyFilter', () => {
  describe('full privacy level', () => {
    it('returns all five dimension fields', () => {
      const filtered = applyPrivacyFilter(mockFullProfile, 'full');
      expect(filtered.factual_profile).toBeDefined();
      expect(filtered.reasoning_style).toBeDefined();
      expect(filtered.communication_profile).toBeDefined();
      expect(filtered.knowledge_graph).toBeDefined();
      expect(filtered.emotional_fingerprint).toBeDefined();
    });

    it('preserves factual name and location', () => {
      const filtered = applyPrivacyFilter(mockFullProfile, 'full');
      expect((filtered.factual_profile as any).name).toBe('Jane Doe');
      expect((filtered.factual_profile as any).location).toBe('San Francisco, CA');
    });

    it('preserves emotional fingerprint motivators', () => {
      const filtered = applyPrivacyFilter(mockFullProfile, 'full');
      expect((filtered.emotional_fingerprint as any).motivators).toEqual(['autonomy', 'impact', 'mastery']);
    });
  });

  describe('anonymized privacy level', () => {
    let filtered: Partial<LMEFProfile>;

    beforeEach(() => {
      filtered = applyPrivacyFilter(mockFullProfile, 'anonymized');
    });

    it('strips factual_profile', () => {
      expect(filtered.factual_profile).toBeUndefined();
    });

    it('strips emotional_fingerprint', () => {
      expect(filtered.emotional_fingerprint).toBeUndefined();
    });

    it('keeps reasoning_style', () => {
      expect(filtered.reasoning_style).toBeDefined();
      expect(filtered.reasoning_style?.primary_mode).toBe('analytical');
    });

    it('keeps communication_profile', () => {
      expect(filtered.communication_profile).toBeDefined();
      expect(filtered.communication_profile?.preferred_tone).toBe('professional');
    });

    it('keeps knowledge_graph', () => {
      expect(filtered.knowledge_graph).toBeDefined();
    });

    it('does not expose personal identifiers', () => {
      const json = JSON.stringify(filtered);
      expect(json).not.toContain('Jane Doe');
      expect(json).not.toContain('San Francisco');
    });
  });

  describe('minimal privacy level', () => {
    let filtered: Partial<LMEFProfile>;

    beforeEach(() => {
      filtered = applyPrivacyFilter(mockFullProfile, 'minimal');
    });

    it('strips factual_profile', () => {
      expect(filtered.factual_profile).toBeUndefined();
    });

    it('strips emotional_fingerprint', () => {
      expect(filtered.emotional_fingerprint).toBeUndefined();
    });

    it('strips knowledge_graph', () => {
      expect(filtered.knowledge_graph).toBeUndefined();
    });

    it('keeps reasoning_style', () => {
      expect(filtered.reasoning_style).toBeDefined();
    });

    it('keeps communication_profile', () => {
      expect(filtered.communication_profile).toBeDefined();
    });

    it('reasoning_style has correct data', () => {
      expect(filtered.reasoning_style?.primary_mode).toBe('analytical');
    });

    it('communication_profile has correct data', () => {
      expect(filtered.communication_profile?.verbosity).toBe('concise');
    });
  });

  describe('privacy_metadata excluded_fields', () => {
    it('respects excluded_fields in full mode by stripping listed fields', () => {
      const profileWithExclusions: LMEFProfile = {
        ...mockFullProfile,
        privacy_metadata: {
          ...mockFullProfile.privacy_metadata,
          excluded_fields: ['emotional_fingerprint'],
        },
      };
      const filtered = applyPrivacyFilter(profileWithExclusions, 'full');
      expect(filtered.emotional_fingerprint).toBeUndefined();
    });

    it('still includes non-excluded fields in full mode', () => {
      const profileWithExclusions: LMEFProfile = {
        ...mockFullProfile,
        privacy_metadata: {
          ...mockFullProfile.privacy_metadata,
          excluded_fields: ['emotional_fingerprint'],
        },
      };
      const filtered = applyPrivacyFilter(profileWithExclusions, 'full');
      expect(filtered.factual_profile).toBeDefined();
      expect(filtered.reasoning_style).toBeDefined();
    });
  });
});

// ---------------------------------------------------------------------------
// 5. estimateTokenCount tests
// ---------------------------------------------------------------------------

describe('estimateTokenCount', () => {
  it('returns 0 for empty string', () => {
    expect(estimateTokenCount('')).toBe(0);
  });

  it('estimates tokens as roughly text.length / 4', () => {
    const text = 'a'.repeat(400);
    expect(estimateTokenCount(text)).toBe(100);
  });

  it('rounds up for non-divisible lengths', () => {
    const text = 'a'.repeat(401);
    expect(estimateTokenCount(text)).toBe(101); // ceil(401/4)
  });

  it('returns a positive integer for a realistic system prompt', () => {
    const prompt = buildClaudeSystemPrompt(mockFullProfile, 'full');
    const count = estimateTokenCount(prompt);
    expect(count).toBeGreaterThan(0);
    expect(Number.isInteger(count)).toBe(true);
  });

  it('minimal prompt has fewer tokens than full prompt', () => {
    const fullPrompt = buildClaudeSystemPrompt(mockFullProfile, 'full');
    const minimalPrompt = buildClaudeSystemPrompt(mockFullProfile, 'minimal');
    expect(estimateTokenCount(minimalPrompt)).toBeLessThan(estimateTokenCount(fullPrompt));
  });

  it('anonymized prompt has fewer tokens than full prompt', () => {
    const fullPrompt = buildClaudeSystemPrompt(mockFullProfile, 'full');
    const anonPrompt = buildClaudeSystemPrompt(mockFullProfile, 'anonymized');
    expect(estimateTokenCount(anonPrompt)).toBeLessThan(estimateTokenCount(fullPrompt));
  });

  it('handles whitespace-only string', () => {
    const text = '   ';
    const count = estimateTokenCount(text);
    expect(count).toBeGreaterThanOrEqual(0);
  });
});

// ---------------------------------------------------------------------------
// 6. ClaudeAdapter.inject — unit tests (mocked dependencies)
// ---------------------------------------------------------------------------

describe('ClaudeAdapter', () => {
  let adapter: ClaudeAdapter;

  beforeEach(() => {
    jest.clearAllMocks();

    // Default: profile service returns our mock profile
    mockGetProfileById.mockResolvedValue(mockFullProfile);

    // Default: Prisma create returns a log record
    mockPrismaCreate.mockResolvedValue({
      id: 'log-uuid-001',
      user_id: mockFullProfile.user_id,
      profile_id: mockFullProfile.id,
      status: 'success',
      operation: 'inject',
      source_model: 'lmef',
      target_model: 'claude',
      payload_hash: 'abc123',
      created_at: new Date(),
    });

    // Default: Anthropic messages.create returns a success response
    mockMessagesCreate.mockResolvedValue({
      id: 'msg_01XFDUDYJgAACTvkigCH12BH',
      type: 'message',
      role: 'assistant',
      content: [
        {
          type: 'text',
          text: 'I have received and understood your user profile.',
        },
      ],
      model: 'claude-3-5-sonnet-20241022',
      stop_reason: 'end_turn',
      usage: { input_tokens: 450, output_tokens: 30 },
    });

    adapter = new ClaudeAdapter('test-api-key-123');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // -------------------------------------------------------------------------
  // dry_run mode — no API call, no DB write
  // -------------------------------------------------------------------------
  describe('dry_run mode', () => {
    it('returns success: true', async () => {
      const result = await adapter.inject(buildRequest({ dry_run: true }), mockFullProfile.user_id);
      expect(result.success).toBe(true);
    });

    it('returns a non-empty system_prompt', async () => {
      const result = await adapter.inject(buildRequest({ dry_run: true }), mockFullProfile.user_id);
      expect(result.system_prompt.length).toBeGreaterThan(0);
    });

    it('returns a positive token_count', async () => {
      const result = await adapter.inject(buildRequest({ dry_run: true }), mockFullProfile.user_id);
      expect(result.token_count).toBeGreaterThan(0);
    });

    it('does NOT call Anthropic API', async () => {
      await adapter.inject(buildRequest({ dry_run: true }), mockFullProfile.user_id);
      expect(mockMessagesCreate).not.toHaveBeenCalled();
    });

    it('does NOT write to migration_history', async () => {
      await adapter.inject(buildRequest({ dry_run: true }), mockFullProfile.user_id);
      expect(mockPrismaCreate).not.toHaveBeenCalled();
    });

    it('returns null/undefined injection_log_id for dry_run', async () => {
      const result = await adapter.inject(buildRequest({ dry_run: true }), mockFullProfile.user_id);
      expect(result.injection_log_id).toBeFalsy();
    });

    it('dry_run with anonymized privacy level does not include factual profile in prompt', async () => {
      const result = await adapter.inject(
        buildRequest({ dry_run: true, privacy_level: 'anonymized' }),
        mockFullProfile.user_id
      );
      expect(result.system_prompt).not.toContain('[FACTUAL PROFILE]');
    });

    it('dry_run with minimal privacy level returns smaller prompt than full', async () => {
      const fullResult = await adapter.inject(
        buildRequest({ dry_run: true, privacy_level: 'full' }),
        mockFullProfile.user_id
      );
      const minimalResult = await adapter.inject(
        buildRequest({ dry_run: true, privacy_level: 'minimal' }),
        mockFullProfile.user_id
      );
      expect(minimalResult.token_count).toBeLessThan(fullResult.token_count);
    });
  });

  // -------------------------------------------------------------------------
  // Normal (non-dry_run) injection
  // -------------------------------------------------------------------------
  describe('normal injection (non-dry_run)', () => {
    it('returns success: true', async () => {
      const result = await adapter.inject(buildRequest(), mockFullProfile.user_id);
      expect(result.success).toBe(true);
    });

    it('calls the Anthropic messages.create API', async () => {
      await adapter.inject(buildRequest(), mockFullProfile.user_id);
      expect(mockMessagesCreate).toHaveBeenCalledTimes(1);
    });

    it('passes system prompt to Anthropic API call', async () => {
      await adapter.inject(buildRequest(), mockFullProfile.user_id);
      const callArgs = mockMessagesCreate.mock.calls[0][0] as any;
      expect(callArgs.system).toContain('=== USER PROFILE (LMEF v1.0) ===');
    });

    it('sends the correct probe message text', async () => {
      await adapter.inject(buildRequest(), mockFullProfile.user_id);
      const callArgs = mockMessagesCreate.mock.calls[0][0] as any;
      const userMessage = callArgs.messages.find((m: any) => m.role === 'user');
      expect(userMessage).toBeDefined();
      expect(userMessage.content).toContain('acknowledge');
    });

    it('writes a success record to migration_history', async () => {
      await adapter.inject(buildRequest(), mockFullProfile.user_id);
      expect(mockPrismaCreate).toHaveBeenCalledTimes(1);
      const createArg = mockPrismaCreate.mock.calls[0][0] as any;
      expect(createArg.data.status).toBe('success');
    });

    it('sets target_model to "claude" in log record', async () => {
      await adapter.inject(buildRequest(), mockFullProfile.user_id);
      const createArg = mockPrismaCreate.mock.calls[0][0] as any;
      expect(createArg.data.target_model).toBe('claude');
    });

    it('sets operation to "inject" in log record', async () => {
      await adapter.inject(buildRequest(), mockFullProfile.user_id);
      const createArg = mockPrismaCreate.mock.calls[0][0] as any;
      expect(createArg.data.operation).toBe('inject');
    });

    it('stores a payload_hash (non-empty string) in log record', async () => {
      await adapter.inject(buildRequest(), mockFullProfile.user_id);
      const createArg = mockPrismaCreate.mock.calls[0][0] as any;
      expect(createArg.data.payload_hash).toBeTruthy();
      expect(typeof createArg.data.payload_hash).toBe('string');
      expect(createArg.data.payload_hash.length).toBeGreaterThan(0);
    });

    it('stores the correct user_id in log record', async () => {
      await adapter.inject(buildRequest(), mockFullProfile.user_id);
      const createArg = mockPrismaCreate.mock.calls[0][0] as any;
      expect(createArg.data.user_id).toBe(mockFullProfile.user_id);
    });

    it('stores the correct profile_id in log record', async () => {
      await adapter.inject(buildRequest(), mockFullProfile.user_id);
      const createArg = mockPrismaCreate.mock.calls[0][0] as any;
      expect(createArg.data.profile_id).toBe(mockFullProfile.id);
    });

    it('returns injection_log_id matching the created record', async () => {
      const result = await adapter.inject(buildRequest(), mockFullProfile.user_id);
      expect(result.injection_log_id).toBe('log-uuid-001');
    });

    it('returns claude_session_id from API response', async () => {
      const result = await adapter.inject(buildRequest(), mockFullProfile.user_id);
      expect(result.claude_session_id).toBe('msg_01XFDUDYJgAACTvkigCH12BH');
    });

    it('returns a positive token_count', async () => {
      const result = await adapter.inject(buildRequest(), mockFullProfile.user_id);
      expect(result.token_count).toBeGreaterThan(0);
    });

    it('returns the system_prompt string', async () => {
      const result = await adapter.inject(buildRequest(), mockFullProfile.user_id);
      expect(result.system_prompt).toContain('=== USER PROFILE (LMEF v1.0) ===');
    });
  });

  // -------------------------------------------------------------------------
  // 7. Error handling — Claude API failure
  // -------------------------------------------------------------------------
  describe('API error handling', () => {
    beforeEach(() => {
      mockMessagesCreate.mockRejectedValue(new Error('Anthropic API rate limit exceeded'));
    });

    it('returns success: false on API error', async () => {
      const result = await adapter.inject(buildRequest(), mockFullProfile.user_id);
      expect(result.success).toBe(false);
    });

    it('includes error message in result', async () => {
      const result = await adapter.inject(buildRequest(), mockFullProfile.user_id);
      expect(result.error).toContain('rate limit');
    });

    it('still writes a failure log record to migration_history', async () => {
      await adapter.inject(buildRequest(), mockFullProfile.user_id);
      expect(mockPrismaCreate).toHaveBeenCalledTimes(1);
      const createArg = mockPrismaCreate.mock.calls[0][0] as any;
      expect(createArg.data.status).toBe('failure');
    });

    it('stores error_message in the failure log record', async () => {
      await adapter.inject(buildRequest(), mockFullProfile.user_id);
      const createArg = mockPrismaCreate.mock.calls[0][0] as any;
      expect(createArg.data.error_message).toContain('rate limit');
    });

    it('does not throw — returns a structured result', async () => {
      await expect(adapter.inject(buildRequest(), mockFullProfile.user_id)).resolves.not.toThrow();
    });
  });

  // -------------------------------------------------------------------------
  // 8. Error handling — Prisma / DB failure during logging
  // -------------------------------------------------------------------------
  describe('DB error handling during logging', () => {
    it('still returns success result even if logging fails', async () => {
      mockPrismaCreate.mockRejectedValue(new Error('DB connection timeout'));
      const result = await adapter.inject(buildRequest(), mockFullProfile.user_id);
      // Injection itself succeeded (API call worked); logging failed gracefully
      expect(result.success).toBe(true);
    });

    it('does not propagate DB logging error as unhandled exception', async () => {
      mockPrismaCreate.mockRejectedValue(new Error('DB connection timeout'));
      await expect(adapter.inject(buildRequest(), mockFullProfile.user_id)).resolves.not.toThrow();
    });
  });

  // -------------------------------------------------------------------------
  // 9. Error handling — Profile not found
  // -------------------------------------------------------------------------
  describe('Profile not found', () => {
    beforeEach(() => {
      mockGetProfileById.mockResolvedValue(null);
    });

    it('returns success: false when profile is not found', async () => {
      const result = await adapter.inject(buildRequest(), mockFullProfile.user_id);
      expect(result.success).toBe(false);
    });

    it('includes a descriptive error about missing profile', async () => {
      const result = await adapter.inject(buildRequest(), mockFullProfile.user_id);
      expect(result.error).toMatch(/not found|profile/i);
    });

    it('does NOT call Anthropic API when profile is missing', async () => {
      await adapter.inject(buildRequest(), mockFullProfile.user_id);
      expect(mockMessagesCreate).not.toHaveBeenCalled();
    });
  });

  // -------------------------------------------------------------------------
  // 10. Privacy-level routing in inject()
  // -------------------------------------------------------------------------
  describe('privacy level routing', () => {
    it('full privacy level includes FACTUAL PROFILE in sent system prompt', async () => {
      await adapter.inject(buildRequest({ privacy_level: 'full' }), mockFullProfile.user_id);
      const callArgs = mockMessagesCreate.mock.calls[0][0] as any;
      expect(callArgs.system).toContain('[FACTUAL PROFILE]');
    });

    it('anonymized privacy level excludes FACTUAL PROFILE from sent system prompt', async () => {
      await adapter.inject(buildRequest({ privacy_level: 'anonymized' }), mockFullProfile.user_id);
      const callArgs = mockMessagesCreate.mock.calls[0][0] as any;
      expect(callArgs.system).not.toContain('[FACTUAL PROFILE]');
    });

    it('minimal privacy level excludes KNOWLEDGE GRAPH from sent system prompt', async () => {
      await adapter.inject(buildRequest({ privacy_level: 'minimal' }), mockFullProfile.user_id);
      const callArgs = mockMessagesCreate.mock.calls[0][0] as any;
      expect(callArgs.system).not.toContain('[KNOWLEDGE GRAPH]');
    });

    it('defaults to full privacy when privacy_level is omitted', async () => {
      const requestWithoutPrivacy: ClaudeInjectionRequest = {
        profile_id: mockFullProfile.id,
      };
      await adapter.inject(requestWithoutPrivacy, mockFullProfile.user_id);
      const callArgs = mockMessagesCreate.mock.calls[0][0] as any;
      expect(callArgs.system).toContain('[FACTUAL PROFILE]');
      expect(callArgs.system).toContain('[EMOTIONAL FINGERPRINT]');
    });
  });

  // -------------------------------------------------------------------------
  // 11. payload_hash is a valid SHA-256 hex string
  // -------------------------------------------------------------------------
  describe('payload_hash integrity', () => {
    it('payload_hash is a 64-character hex string (SHA-256)', async () => {
      await adapter.inject(buildRequest(), mockFullProfile.user_id);
      const createArg = mockPrismaCreate.mock.calls[0][0] as any;
      const hash = createArg.data.payload_hash as string;
      expect(hash).toMatch(/^[a-f0-9]{64}$/);
    });

    it('same system prompt produces the same hash', async () => {
      await adapter.inject(buildRequest(), mockFullProfile.user_id);
      await adapter.inject(buildRequest(), mockFullProfile.user_id);
      const hash1 = (mockPrismaCreate.mock.calls[0][0] as any).data.payload_hash;
      const hash2 = (mockPrismaCreate.mock.calls[1][0] as any).data.payload_hash;
      expect(hash1).toBe(hash2);
    });

    it('different privacy levels produce different hashes', async () => {
      await adapter.inject(buildRequest({ privacy_level: 'full' }), mockFullProfile.user_id);
      await adapter.inject(buildRequest({ privacy_level: 'minimal' }), mockFullProfile.user_id);
      const hash1 = (mockPrismaCreate.mock.calls[0][0] as any).data.payload_hash;
      const hash2 = (mockPrismaCreate.mock.calls[1][0] as any).data.payload_hash;
      expect(hash1).not.toBe(hash2);
    });
  });

  // -------------------------------------------------------------------------
  // 12. Anthropic API is called with correct model and parameters
  // -------------------------------------------------------------------------
  describe('Anthropic API call parameters', () => {
    it('uses claude-3-5-sonnet or similar model', async () => {
      await adapter.inject(buildRequest(), mockFullProfile.user_id);
      const callArgs = mockMessagesCreate.mock.calls[0][0] as any;
      expect(callArgs.model).toMatch(/claude/i);
    });

    it('sets max_tokens on the API call', async () => {
      await adapter.inject(buildRequest(), mockFullProfile.user_id);
      const callArgs = mockMessagesCreate.mock.calls[0][0] as any;
      expect(callArgs.max_tokens).toBeGreaterThan(0);
    });

    it('includes messages array in API call', async () => {
      await adapter.inject(buildRequest(), mockFullProfile.user_id);
      const callArgs = mockMessagesCreate.mock.calls[0][0] as any;
      expect(Array.isArray(callArgs.messages)).toBe(true);
      expect(callArgs.messages.length).toBeGreaterThan(0);
    });

    it('sets system field in API call', async () => {
      await adapter.inject(buildRequest(), mockFullProfile.user_id);
      const callArgs = mockMessagesCreate.mock.calls[0][0] as any;
      expect(callArgs.system).toBeTruthy();
    });
  });

  // -------------------------------------------------------------------------
  // 13. Injection with session_label
  // -------------------------------------------------------------------------
  describe('session_label', () => {
    it('succeeds when session_label is provided', async () => {
      const result = await adapter.inject(
        buildRequest({ session_label: 'My Research Session' }),
        mockFullProfile.user_id
      );
      expect(result.success).toBe(true);
    });

    it('succeeds when session_label is omitted', async () => {
      const result = await adapter.inject(
        buildRequest({ session_label: undefined }),
        mockFullProfile.user_id
      );
      expect(result.success).toBe(true);
    });
  });
});

// ---------------------------------------------------------------------------
// 14. Integration-style tests (full pipeline, mocked I/O boundaries only)
// ---------------------------------------------------------------------------

describe('ClaudeAdapter — integration-style pipeline tests', () => {
  let adapter: ClaudeAdapter;

  beforeEach(() => {
    jest.clearAllMocks();

    mockGetProfileById.mockResolvedValue(mockFullProfile);
    mockPrismaCreate.mockResolvedValue({
      id: 'integration-log-001',
      status: 'success',
    });
    mockMessagesCreate.mockResolvedValue({
      id: 'msg_integration_001',
      type: 'message',
      role: 'assistant',
      content: [{ type: 'text', text: 'Profile received and understood.' }],
      model: 'claude-3-5-sonnet-20241022',
      stop_reason: 'end_turn',
      usage: { input_tokens: 500, output_tokens: 20 },
    });

    adapter = new ClaudeAdapter('integration-test-api-key');
  });

  it('full pipeline returns all expected result fields', async () => {
    const result = await adapter.inject(buildRequest(), mockFullProfile.user_id);
    expect(result).toHaveProperty('success');
    expect(result).toHaveProperty('system_prompt');
    expect(result).toHaveProperty('token_count');
    expect(result).toHaveProperty('injection_log_id');
    expect(result).toHaveProperty('claude_session_id');
  });

  it('profile service is called with the correct profile_id', async () => {
    await adapter.inject(buildRequest(), mockFullProfile.user_id);
    expect(mockGetProfileById).toHaveBeenCalledWith(mockFullProfile.id);
  });

  it('injection result token_count matches estimate of returned system_prompt', async () => {
    const result = await adapter.inject(buildRequest(), mockFullProfile.user_id);
    const expectedTokens = estimateTokenCount(result.system_prompt);
    expect(result.token_count).toBe(expectedTokens);
  });

  it('complete flow from profile fetch to log write succeeds end-to-end', async () => {
    const result = await adapter.inject(buildRequest(), mockFullProfile.user_id);
    expect(mockGetProfileById).toHaveBeenCalledTimes(1);
    expect(mockMessagesCreate).toHaveBeenCalledTimes(1);
    expect(mockPrismaCreate).toHaveBeenCalledTimes(1);
    expect(result.success).toBe(true);
    expect(result.injection_log_id).toBe('integration-log-001');
  });

  it('anonymized injection does not expose PII in logged payload_hash computation', async () => {
    await adapter.inject(
      buildRequest({ privacy_level: 'anonymized' }),
      mockFullProfile.user_id
    );
    const callArgs = mockMessagesCreate.mock.calls[0][0] as any;
    expect(callArgs.system).not.toContain('Jane Doe');
    expect(callArgs.system).not.toContain('San Francisco');
  });

  it('cascade: API failure triggers failure log but does not throw', async () => {
    mockMessagesCreate.mockRejectedValueOnce(new Error('503 Service Unavailable'));
    const result = await adapter.inject(buildRequest(), mockFullProfile.user_id);
    expect(result.success).toBe(false);
    expect(mockPrismaCreate).toHaveBeenCalled();
    const logArg = (mockPrismaCreate.mock.calls[0][0] as any).data;
    expect(logArg.status).toBe('failure');
    expect(logArg.error_message).toContain('503');
  });
});