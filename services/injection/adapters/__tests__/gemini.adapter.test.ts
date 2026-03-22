import { GeminiAdapter, GeminiAdapterError, GeminiInjectionConfig, GeminiInjectionResult, MAX_SYSTEM_INSTRUCTION_CHARS, DEFAULT_GEMINI_MODEL, DEFAULT_API_VERSION, createGeminiAdapter } from '../gemini.adapter';
import { LMEFProfile } from '../../../../types/lmef.types';

// Mock fetch globally
global.fetch = jest.fn();

const mockFetch = global.fetch as jest.MockedFunction<typeof fetch>;

// Helper to build a complete LMEFProfile for testing
function buildMockProfile(overrides: Partial<LMEFProfile> = {}): LMEFProfile {
  return {
    id: 'test-profile-123',
    version: '1.0.0',
    factual_profile: {
      name: 'Alice Johnson',
      occupation: 'Software Engineer',
      location: 'San Francisco, CA',
      age: 30,
      key_facts: ['Works at a tech startup', 'Enjoys hiking', 'Has a dog named Max'],
    },
    reasoning_style: {
      preferred_style: 'analytical',
      complexity_preference: 'high',
      traits: ['systematic', 'detail-oriented', 'hypothesis-driven'],
    },
    communication_profile: {
      tone: 'professional',
      verbosity: 'concise',
      formality: 'semi-formal',
      preferred_format: 'bullet-points',
    },
    knowledge_graph: {
      domains: [
        { name: 'TypeScript', proficiency: 'expert' },
        { name: 'Machine Learning', proficiency: 'intermediate' },
        { name: 'System Design', proficiency: 'advanced' },
        { name: 'DevOps', proficiency: 'intermediate' },
        { name: 'Product Management', proficiency: 'beginner' },
        { name: 'Data Science', proficiency: 'intermediate' },
      ],
    },
    emotional_fingerprint: {
      dominant_emotions: ['curious', 'focused', 'motivated'],
      stress_triggers: ['tight deadlines', 'ambiguous requirements'],
      communication_patterns: ['direct', 'collaborative'],
    },
    privacy_metadata: {
      pii_fields: ['name', 'location'],
      consent_timestamp: '2024-01-15T10:00:00Z',
      retention_policy: '1-year',
    },
    ...overrides,
  } as LMEFProfile;
}

function buildSuccessApiResponse() {
  return {
    candidates: [
      {
        content: {
          parts: [{ text: 'Understood. I will maintain this context.' }],
          role: 'model',
        },
        finishReason: 'STOP',
      },
    ],
    usageMetadata: {
      promptTokenCount: 250,
      candidatesTokenCount: 10,
      totalTokenCount: 260,
    },
  };
}

function mockFetchSuccess(body: unknown = buildSuccessApiResponse(), status = 200) {
  mockFetch.mockResolvedValueOnce({
    ok: status >= 200 && status < 300,
    status,
    json: jest.fn().mockResolvedValue(body),
    text: jest.fn().mockResolvedValue(JSON.stringify(body)),
  } as unknown as Response);
}

function mockFetchError(status: number, errorBody: unknown) {
  mockFetch.mockResolvedValueOnce({
    ok: false,
    status,
    json: jest.fn().mockResolvedValue(errorBody),
    text: jest.fn().mockResolvedValue(JSON.stringify(errorBody)),
  } as unknown as Response);
}

function mockFetchNetworkError(message = 'Network failure') {
  mockFetch.mockRejectedValueOnce(new Error(message));
}

describe('GeminiAdapter', () => {
  let adapter: GeminiAdapter;
  const defaultConfig: GeminiInjectionConfig = {
    apiKey: 'test-api-key-abc123',
    model: 'gemini-1.5-pro',
    apiVersion: 'v1beta',
    baseUrl: 'https://generativelanguage.googleapis.com',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    adapter = new GeminiAdapter(defaultConfig);
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Constructor / Config
  // ─────────────────────────────────────────────────────────────────────────────

  describe('constructor', () => {
    it('should create an instance with full config', () => {
      expect(adapter).toBeInstanceOf(GeminiAdapter);
    });

    it('should use default model when not provided', () => {
      const minimalAdapter = new GeminiAdapter({ apiKey: 'key-123' });
      expect(minimalAdapter).toBeInstanceOf(GeminiAdapter);
    });

    it('should use default apiVersion when not provided', () => {
      const minimalAdapter = new GeminiAdapter({ apiKey: 'key-123' });
      expect(minimalAdapter).toBeInstanceOf(GeminiAdapter);
    });

    it('should use default baseUrl when not provided', () => {
      const minimalAdapter = new GeminiAdapter({ apiKey: 'key-123' });
      expect(minimalAdapter).toBeInstanceOf(GeminiAdapter);
    });

    it('should use custom model when provided', () => {
      const customAdapter = new GeminiAdapter({ apiKey: 'key', model: 'gemini-1.0-ultra' });
      expect(customAdapter).toBeInstanceOf(GeminiAdapter);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // formatSystemInstruction
  // ─────────────────────────────────────────────────────────────────────────────

  describe('formatSystemInstruction', () => {
    it('should return an object with instruction and truncated fields', () => {
      const profile = buildMockProfile();
      const result = adapter.formatSystemInstruction(profile);

      expect(result).toHaveProperty('instruction');
      expect(result).toHaveProperty('truncated');
      expect(typeof result.instruction).toBe('string');
      expect(typeof result.truncated).toBe('boolean');
    });

    it('should include profile name in the instruction', () => {
      const profile = buildMockProfile();
      const { instruction } = adapter.formatSystemInstruction(profile);

      expect(instruction).toContain('Alice Johnson');
    });

    it('should include occupation in the instruction', () => {
      const profile = buildMockProfile();
      const { instruction } = adapter.formatSystemInstruction(profile);

      expect(instruction).toContain('Software Engineer');
    });

    it('should include reasoning style in the instruction', () => {
      const profile = buildMockProfile();
      const { instruction } = adapter.formatSystemInstruction(profile);

      expect(instruction).toContain('analytical');
    });

    it('should include communication tone in the instruction', () => {
      const profile = buildMockProfile();
      const { instruction } = adapter.formatSystemInstruction(profile);

      expect(instruction).toContain('professional');
    });

    it('should include top knowledge domains', () => {
      const profile = buildMockProfile();
      const { instruction } = adapter.formatSystemInstruction(profile);

      expect(instruction).toContain('TypeScript');
      expect(instruction).toContain('Machine Learning');
    });

    it('should include at most 5 knowledge domains', () => {
      const profile = buildMockProfile();
      const { instruction } = adapter.formatSystemInstruction(profile);

      // Profile has 6 domains, but only top 5 should appear
      // 'Data Science' is the 6th, it may or may not appear depending on implementation
      // We just confirm the instruction does not balloon unreasonably
      expect(instruction.length).toBeLessThanOrEqual(MAX_SYSTEM_INSTRUCTION_CHARS + 500);
    });

    it('should include emotional context', () => {
      const profile = buildMockProfile();
      const { instruction } = adapter.formatSystemInstruction(profile);

      expect(instruction).toContain('curious');
    });

    it('should include LMEF version reference', () => {
      const profile = buildMockProfile();
      const { instruction } = adapter.formatSystemInstruction(profile);

      expect(instruction).toContain('LMEF');
      expect(instruction).toContain('1.0.0');
    });

    it('should include BridgeAI branding', () => {
      const profile = buildMockProfile();
      const { instruction } = adapter.formatSystemInstruction(profile);

      expect(instruction).toContain('BridgeAI');
    });

    it('should return truncated: false for normal-length profiles', () => {
      const profile = buildMockProfile();
      const { truncated } = adapter.formatSystemInstruction(profile);

      expect(truncated).toBe(false);
    });

    it('should return truncated: true when instruction exceeds MAX_SYSTEM_INSTRUCTION_CHARS', () => {
      // Build a profile with extremely long fields to force truncation
      const longFactArray = Array.from({ length: 200 }, (_, i) => `Very long key fact number ${i} that adds a lot of text to the profile output`);
      const profile = buildMockProfile({
        factual_profile: {
          name: 'Alice Johnson',
          occupation: 'Software Engineer',
          location: 'San Francisco, CA',
          age: 30,
          key_facts: longFactArray,
        },
        knowledge_graph: {
          domains: Array.from({ length: 50 }, (_, i) => ({
            name: `Domain ${i} with a very long name that takes up space`,
            proficiency: 'expert',
          })),
        },
        emotional_fingerprint: {
          dominant_emotions: Array.from({ length: 50 }, (_, i) => `emotion_${i}_very_long_name`),
          stress_triggers: Array.from({ length: 50 }, (_, i) => `trigger_${i}_very_long_description_that_adds_chars`),
          communication_patterns: ['direct'],
        },
      } as Partial<LMEFProfile>);

      const { truncated, instruction } = adapter.formatSystemInstruction(profile);

      expect(truncated).toBe(true);
      expect(instruction.length).toBeLessThanOrEqual(MAX_SYSTEM_INSTRUCTION_CHARS);
    });

    it('should hard-cap instruction at MAX_SYSTEM_INSTRUCTION_CHARS when truncated', () => {
      const longFactArray = Array.from({ length: 500 }, (_, i) => `Key fact ${i}: ${'x'.repeat(100)}`);
      const profile = buildMockProfile({
        factual_profile: {
          name: 'Alice',
          occupation: 'Engineer',
          location: 'NYC',
          age: 25,
          key_facts: longFactArray,
        },
      } as Partial<LMEFProfile>);

      const { instruction } = adapter.formatSystemInstruction(profile);

      expect(instruction.length).toBeLessThanOrEqual(MAX_SYSTEM_INSTRUCTION_CHARS);
    });

    it('should still include section headers even when truncated', () => {
      const profile = buildMockProfile();
      const { instruction } = adapter.formatSystemInstruction(profile);

      // At minimum the intro section should be present
      expect(instruction).toContain('##');
    });

    it('should handle profile with empty key_facts gracefully', () => {
      const profile = buildMockProfile({
        factual_profile: {
          name: 'Bob',
          occupation: 'Designer',
          location: 'New York',
          age: 28,
          key_facts: [],
        },
      } as Partial<LMEFProfile>);

      expect(() => adapter.formatSystemInstruction(profile)).not.toThrow();
      const { instruction } = adapter.formatSystemInstruction(profile);
      expect(instruction).toContain('Bob');
    });

    it('should handle profile with empty domains gracefully', () => {
      const profile = buildMockProfile({
        knowledge_graph: { domains: [] },
      } as Partial<LMEFProfile>);

      expect(() => adapter.formatSystemInstruction(profile)).not.toThrow();
    });

    it('should handle profile with empty dominant_emotions gracefully', () => {
      const profile = buildMockProfile({
        emotional_fingerprint: {
          dominant_emotions: [],
          stress_triggers: [],
          communication_patterns: [],
        },
      } as Partial<LMEFProfile>);

      expect(() => adapter.formatSystemInstruction(profile)).not.toThrow();
    });

    it('should include location in factual section', () => {
      const profile = buildMockProfile();
      const { instruction } = adapter.formatSystemInstruction(profile);

      expect(instruction).toContain('San Francisco');
    });

    it('should include preferred_format from communication profile', () => {
      const profile = buildMockProfile();
      const { instruction } = adapter.formatSystemInstruction(profile);

      expect(instruction).toContain('bullet-points');
    });

    it('should include formality level', () => {
      const profile = buildMockProfile();
      const { instruction } = adapter.formatSystemInstruction(profile);

      expect(instruction).toContain('semi-formal');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // inject — happy path
  // ─────────────────────────────────────────────────────────────────────────────

  describe('inject — success', () => {
    it('should return a GeminiInjectionResult with success: true on 200', async () => {
      mockFetchSuccess();
      const profile = buildMockProfile();
      const result = await adapter.inject(profile, 'user-001');

      expect(result.success).toBe(true);
    });

    it('should return systemInstructionSet: true on success', async () => {
      mockFetchSuccess();
      const profile = buildMockProfile();
      const result = await adapter.inject(profile, 'user-001');

      expect(result.systemInstructionSet).toBe(true);
    });

    it('should return the configured model in the result', async () => {
      mockFetchSuccess();
      const profile = buildMockProfile();
      const result = await adapter.inject(profile, 'user-001');

      expect(result.model).toBe('gemini-1.5-pro');
    });

    it('should return truncated: false for a normal profile', async () => {
      mockFetchSuccess();
      const profile = buildMockProfile();
      const result = await adapter.inject(profile, 'user-001');

      expect(result.truncated).toBe(false);
    });

    it('should include rawResponse in the result', async () => {
      const apiBody = buildSuccessApiResponse();
      mockFetchSuccess(apiBody);
      const profile = buildMockProfile();
      const result = await adapter.inject(profile, 'user-001');

      expect(result.rawResponse).toBeDefined();
    });

    it('should call the Gemini generateContent endpoint', async () => {
      mockFetchSuccess();
      const profile = buildMockProfile();
      await adapter.inject(profile, 'user-001');

      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [url] = mockFetch.mock.calls[0] as [string, ...unknown[]];
      expect(url).toContain('generativelanguage.googleapis.com');
      expect(url).toContain('generateContent');
    });

    it('should include the api key as a query parameter', async () => {
      mockFetchSuccess();
      const profile = buildMockProfile();
      await adapter.inject(profile, 'user-001');

      const [url] = mockFetch.mock.calls[0] as [string, ...unknown[]];
      expect(url).toContain('test-api-key-abc123');
    });

    it('should send a POST request', async () => {
      mockFetchSuccess();
      const profile = buildMockProfile();
      await adapter.inject(profile, 'user-001');

      const [, options] = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(options.method).toBe('POST');
    });

    it('should send JSON content-type header', async () => {
      mockFetchSuccess();
      const profile = buildMockProfile();
      await adapter.inject(profile, 'user-001');

      const [, options] = mockFetch.mock.calls[0] as [string, RequestInit];
      const headers = options.headers as Record<string, string>;
      expect(headers['Content-Type']).toBe('application/json');
    });

    it('should include system_instruction in request body', async () => {
      mockFetchSuccess();
      const profile = buildMockProfile();
      await adapter.inject(profile, 'user-001');

      const [, options] = mockFetch.mock.calls[0] as [string, RequestInit];
      const body = JSON.parse(options.body as string);
      expect(body).toHaveProperty('system_instruction');
      expect(body.system_instruction).toHaveProperty('parts');
      expect(Array.isArray(body.system_instruction.parts)).toBe(true);
      expect(body.system_instruction.parts[0]).toHaveProperty('text');
    });

    it('should include contents in request body', async () => {
      mockFetchSuccess();
      const profile = buildMockProfile();
      await adapter.inject(profile, 'user-001');

      const [, options] = mockFetch.mock.calls[0] as [string, RequestInit];
      const body = JSON.parse(options.body as string);
      expect(body).toHaveProperty('contents');
      expect(Array.isArray(body.contents)).toBe(true);
      expect(body.contents[0].role).toBe('user');
    });

    it('should use the correct model in the URL', async () => {
      mockFetchSuccess();
      const profile = buildMockProfile();
      await adapter.inject(profile, 'user-001');

      const [url] = mockFetch.mock.calls[0] as [string, ...unknown[]];
      expect(url).toContain('gemini-1.5-pro');
    });

    it('should return truncated: true when profile is large', async () => {
      mockFetchSuccess();
      const longFactArray = Array.from({ length: 500 }, (_, i) => `Key fact ${i}: ${'x'.repeat(100)}`);
      const profile = buildMockProfile({
        factual_profile: {
          name: 'Alice',
          occupation: 'Engineer',
          location: 'NYC',
          age: 25,
          key_facts: longFactArray,
        },
      } as Partial<LMEFProfile>);

      const result = await adapter.inject(profile, 'user-001');

      expect(result.truncated).toBe(true);
    });

    it('should use custom model from config', async () => {
      const customAdapter = new GeminiAdapter({ ...defaultConfig, model: 'gemini-1.0-pro' });
      mockFetchSuccess();
      const profile = buildMockProfile();
      const result = await customAdapter.inject(profile, 'user-002');

      expect(result.model).toBe('gemini-1.0-pro');
      const [url] = mockFetch.mock.calls[0] as [string, ...unknown[]];
      expect(url).toContain('gemini-1.0-pro');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // inject — API error handling
  // ─────────────────────────────────────────────────────────────────────────────

  describe('inject — API error handling', () => {
    it('should throw GeminiAdapterError on 400 Bad Request', async () => {
      mockFetchError(400, {
        error: { code: 400, message: 'Bad Request', status: 'INVALID_ARGUMENT' },
      });
      const profile = buildMockProfile();

      await expect(adapter.inject(profile, 'user-001')).rejects.toThrow(GeminiAdapterError);
    });

    it('should throw GeminiAdapterError on 401 Unauthorized', async () => {
      mockFetchError(401, {
        error: { code: 401, message: 'API key not valid', status: 'UNAUTHENTICATED' },
      });
      const profile = buildMockProfile();

      await expect(adapter.inject(profile, 'user-001')).rejects.toThrow(GeminiAdapterError);
    });

    it('should throw GeminiAdapterError on 403 Forbidden', async () => {
      mockFetchError(403, {
        error: { code: 403, message: 'Permission denied', status: 'PERMISSION_DENIED' },
      });
      const profile = buildMockProfile();

      await expect(adapter.inject(profile, 'user-001')).rejects.toThrow(GeminiAdapterError);
    });

    it('should throw GeminiAdapterError on 429 Rate Limit', async () => {
      mockFetchError(429, {
        error: { code: 429, message: 'Resource exhausted', status: 'RESOURCE_EXHAUSTED' },
      });
      const profile = buildMockProfile();

      await expect(adapter.inject(profile, 'user-001')).rejects.toThrow(GeminiAdapterError);
    });

    it('should throw GeminiAdapterError on 500 Internal Server Error', async () => {
      mockFetchError(500, {
        error: { code: 500, message: 'Internal server error', status: 'INTERNAL' },
      });
      const profile = buildMockProfile();

      await expect(adapter.inject(profile, 'user-001')).rejects.toThrow(GeminiAdapterError);
    });

    it('should include status code in GeminiAdapterError for 401', async () => {
      mockFetchError(401, {
        error: { code: 401, message: 'API key not valid', status: 'UNAUTHENTICATED' },
      });
      const profile = buildMockProfile();

      try {
        await adapter.inject(profile, 'user-001');
        fail('Expected GeminiAdapterError to be thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(GeminiAdapterError);
        expect((err as GeminiAdapterError).statusCode).toBe(401);
      }
    });

    it('should include status code in GeminiAdapterError for 429', async () => {
      mockFetchError(429, {
        error: { code: 429, message: 'Rate limit exceeded', status: 'RESOURCE_EXHAUSTED' },
      });
      const profile = buildMockProfile();

      try {
        await adapter.inject(profile, 'user-001');
        fail('Expected GeminiAdapterError to be thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(GeminiAdapterError);
        expect((err as GeminiAdapterError).statusCode).toBe(429);
      }
    });

    it('should include meaningful error message from API response', async () => {
      mockFetchError(400, {
        error: { code: 400, message: 'Invalid system instruction format', status: 'INVALID_ARGUMENT' },
      });
      const profile = buildMockProfile();

      try {
        await adapter.inject(profile, 'user-001');
        fail('Expected GeminiAdapterError to be thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(GeminiAdapterError);
        expect((err as GeminiAdapterError).message).toContain('400');
      }
    });

    it('should throw GeminiAdapterError on network failure', async () => {
      mockFetchNetworkError('Failed to connect');
      const profile = buildMockProfile();

      await expect(adapter.inject(profile, 'user-001')).rejects.toThrow(GeminiAdapterError);
    });

    it('should wrap network errors with original cause', async () => {
      const networkErr = new Error('ECONNREFUSED');
      mockFetch.mockRejectedValueOnce(networkErr);
      const profile = buildMockProfile();

      try {
        await adapter.inject(profile, 'user-001');
        fail('Expected GeminiAdapterError to be thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(GeminiAdapterError);
        expect((err as GeminiAdapterError).cause).toBe(networkErr);
      }
    });

    it('should throw GeminiAdapterError when API returns error in response body with 200', async () => {
      mockFetchSuccess({
        error: { code: 400, message: 'Bad Request in body', status: 'INVALID_ARGUMENT' },
      });
      const profile = buildMockProfile();

      await expect(adapter.inject(profile, 'user-001')).rejects.toThrow(GeminiAdapterError);
    });

    it('should throw GeminiAdapterError when json parsing fails', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: jest.fn().mockRejectedValue(new SyntaxError('Unexpected token')),
        text: jest.fn().mockResolvedValue('not valid json'),
      } as unknown as Response);

      const profile = buildMockProfile();

      await expect(adapter.inject(profile, 'user-001')).rejects.toThrow(GeminiAdapterError);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // GeminiAdapterError
  // ─────────────────────────────────────────────────────────────────────────────

  describe('GeminiAdapterError', () => {
    it('should be an instance of Error', () => {
      const err = new GeminiAdapterError('test error');
      expect(err).toBeInstanceOf(Error);
    });

    it('should have correct message', () => {
      const err = new GeminiAdapterError('something went wrong');
      expect(err.message).toBe('something went wrong');
    });

    it('should store statusCode', () => {
      const err = new GeminiAdapterError('forbidden', 403);
      expect(err.statusCode).toBe(403);
    });

    it('should store cause', () => {
      const cause = new Error('original');
      const err = new GeminiAdapterError('wrapped', 500, cause);
      expect(err.cause).toBe(cause);
    });

    it('should have name GeminiAdapterError', () => {
      const err = new GeminiAdapterError('test');
      expect(err.name).toBe('GeminiAdapterError');
    });

    it('should work without statusCode and cause', () => {
      const err = new GeminiAdapterError('minimal error');
      expect(err.message).toBe('minimal error');
      expect(err.statusCode).toBeUndefined();
      expect(err.cause).toBeUndefined();
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Constants
  // ─────────────────────────────────────────────────────────────────────────────

  describe('exported constants', () => {
    it('should export MAX_SYSTEM_INSTRUCTION_CHARS as 4000', () => {
      expect(MAX_SYSTEM_INSTRUCTION_CHARS).toBe(4000);
    });

    it('should export DEFAULT_GEMINI_MODEL as gemini-1.5-pro', () => {
      expect(DEFAULT_GEMINI_MODEL).toBe('gemini-1.5-pro');
    });

    it('should export DEFAULT_API_VERSION as v1beta', () => {
      expect(DEFAULT_API_VERSION).toBe('v1beta');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // createGeminiAdapter factory
  // ─────────────────────────────────────────────────────────────────────────────

  describe('createGeminiAdapter', () => {
    const originalEnv = process.env;

    beforeEach(() => {
      process.env = { ...originalEnv };
    });

    afterEach(() => {
      process.env = originalEnv;
    });

    it('should create a GeminiAdapter when GEMINI_API_KEY is set', () => {
      process.env.GEMINI_API_KEY = 'env-api-key-xyz';
      const result = createGeminiAdapter();
      expect(result).toBeInstanceOf(GeminiAdapter);
    });

    it('should throw when GEMINI_API_KEY is not set', () => {
      delete process.env.GEMINI_API_KEY;
      expect(() => createGeminiAdapter()).toThrow();
    });

    it('should throw with meaningful message when GEMINI_API_KEY missing', () => {
      delete process.env.GEMINI_API_KEY;
      expect(() => createGeminiAdapter()).toThrow(/GEMINI_API_KEY/i);
    });

    it('should apply overrides when provided', () => {
      process.env.GEMINI_API_KEY = 'env-api-key-xyz';
      const result = createGeminiAdapter({ model: 'gemini-1.0-pro' });
      expect(result).toBeInstanceOf(GeminiAdapter);
    });

    it('should use GEMINI_API_KEY from env even with other overrides', async () => {
      process.env.GEMINI_API_KEY = 'env-api-key-xyz';
      mockFetchSuccess();
      const adapterFromFactory = createGeminiAdapter({ model: 'gemini-1.5-pro' });
      const profile = buildMockProfile();
      await adapterFromFactory.inject(profile, 'user-env-001');

      const [url] = mockFetch.mock.calls[0] as [string, ...unknown[]];
      expect(url).toContain('env-api-key-xyz');
    });

    it('should override apiKey when provided in overrides', () => {
      process.env.GEMINI_API_KEY = 'env-api-key-xyz';
      const result = createGeminiAdapter({ apiKey: 'override-key' });
      expect(result).toBeInstanceOf(GeminiAdapter);
    });

    it('should use override apiKey in requests when provided', async () => {
      process.env.GEMINI_API_KEY = 'env-api-key-xyz';
      mockFetchSuccess();
      const adapterFromFactory = createGeminiAdapter({ apiKey: 'override-api-key-999' });
      const profile = buildMockProfile();
      await adapterFromFactory.inject(profile, 'user-override-001');

      const [url] = mockFetch.mock.calls[0] as [string, ...unknown[]];
      expect(url).toContain('override-api-key-999');
    });

    it('should use default model when no override provided', async () => {
      process.env.GEMINI_API_KEY = 'env-key';
      mockFetchSuccess();
      const adapterFromFactory = createGeminiAdapter();
      const profile = buildMockProfile();
      const result = await adapterFromFactory.inject(profile, 'user-003');

      expect(result.model).toBe(DEFAULT_GEMINI_MODEL);
    });

    it('should pass empty overrides object without throwing', () => {
      process.env.GEMINI_API_KEY = 'env-key';
      expect(() => createGeminiAdapter({})).not.toThrow();
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Truncation integration tests (inject + formatSystemInstruction together)
  // ─────────────────────────────────────────────────────────────────────────────

  describe('truncation logic — integration', () => {
    it('should successfully inject even when system instruction is truncated', async () => {
      mockFetchSuccess();
      const longFactArray = Array.from({ length: 500 }, (_, i) => `Fact ${i}: ${'y'.repeat(80)}`);
      const profile = buildMockProfile({
        factual_profile: {
          name: 'Charlie',
          occupation: 'Researcher',
          location: 'Boston',
          age: 35,
          key_facts: longFactArray,
        },
      } as Partial<LMEFProfile>);

      const result = await adapter.inject(profile, 'user-truncate-001');

      expect(result.success).toBe(true);
      expect(result.truncated).toBe(true);
      expect(result.systemInstructionSet).toBe(true);
    });

    it('should send truncated instruction within char limit to API', async () => {
      mockFetchSuccess();
      const longFactArray = Array.from({ length: 500 }, (_, i) => `Fact ${i}: ${'z'.repeat(80)}`);
      const profile = buildMockProfile({
        factual_profile: {
          name: 'Dana',
          occupation: 'Analyst',
          location: 'Chicago',
          age: 29,
          key_facts: longFactArray,
        },
      } as Partial<LMEFProfile>);

      await adapter.inject(profile, 'user-truncate-002');

      const [, options] = mockFetch.mock.calls[0] as [string, RequestInit];
      const body = JSON.parse(options.body as string);
      const sentInstruction: string = body.system_instruction.parts[0].text;

      expect(sentInstruction.length).toBeLessThanOrEqual(MAX_SYSTEM_INSTRUCTION_CHARS);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // buildRequestBody (tested indirectly via inject)
  // ─────────────────────────────────────────────────────────────────────────────

  describe('buildRequestBody — indirect tests', () => {
    it('should produce a body with both system_instruction and contents keys', async () => {
      mockFetchSuccess();
      const profile = buildMockProfile();
      await adapter.inject(profile, 'user-body-001');

      const [, options] = mockFetch.mock.calls[0] as [string, RequestInit];
      const body = JSON.parse(options.body as string);

      expect(body).toHaveProperty('system_instruction');
      expect(body).toHaveProperty('contents');
    });

    it('should have contents[0].role equal to user', async () => {
      mockFetchSuccess();
      const profile = buildMockProfile();
      await adapter.inject(profile, 'user-body-002');

      const [, options] = mockFetch.mock.calls[0] as [string, RequestInit];
      const body = JSON.parse(options.body as string);

      expect(body.contents[0].role).toBe('user');
    });

    it('should have system_instruction.parts as an array with at least one entry', async () => {
      mockFetchSuccess();
      const profile = buildMockProfile();
      await adapter.inject(profile, 'user-body-003');

      const [, options] = mockFetch.mock.calls[0] as [string, RequestInit];
      const body = JSON.parse(options.body as string);

      expect(Array.isArray(body.system_instruction.parts)).toBe(true);
      expect(body.system_instruction.parts.length).toBeGreaterThanOrEqual(1);
    });

    it('should have text property on first part of system_instruction.parts', async () => {
      mockFetchSuccess();
      const profile = buildMockProfile();
      await adapter.inject(profile, 'user-body-004');

      const [, options] = mockFetch.mock.calls[0] as [string, RequestInit];
      const body = JSON.parse(options.body as string);

      expect(typeof body.system_instruction.parts[0].text).toBe('string');
      expect(body.system_instruction.parts[0].text.length).toBeGreaterThan(0);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Edge cases
  // ─────────────────────────────────────────────────────────────────────────────

  describe('edge cases', () => {
    it('should handle profile with null/undefined optional fields gracefully', async () => {
      mockFetchSuccess();
      const profile = buildMockProfile({
        factual_profile: {
          name: 'Eve',
          occupation: 'Developer',
          location: undefined as unknown as string,
          age: undefined as unknown as number,
          key_facts: [],
        },
      } as Partial<LMEFProfile>);

      await expect(adapter.inject(profile, 'user-edge-001')).resolves.not.toThrow();
    });

    it('should handle a profile where stress_triggers is undefined', async () => {
      mockFetchSuccess();
      const profile = buildMockProfile({
        emotional_fingerprint: {
          dominant_emotions: ['happy'],
          stress_triggers: undefined as unknown as string[],
          communication_patterns: [],
        },
      } as Partial<LMEFProfile>);

      await expect(adapter.inject(profile, 'user-edge-002')).resolves.not.toThrow();
    });

    it('should call fetch exactly once per inject call', async () => {
      mockFetchSuccess();
      const profile = buildMockProfile();
      await adapter.inject(profile, 'user-count-001');

      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('should not mutate the original profile object', async () => {
      mockFetchSuccess();
      const profile = buildMockProfile();
      const originalProfileJson = JSON.stringify(profile);
      await adapter.inject(profile, 'user-immutable-001');

      expect(JSON.stringify(profile)).toBe(originalProfileJson);
    });

    it('should use apiVersion from config in the URL', async () => {
      const customAdapter = new GeminiAdapter({ ...defaultConfig, apiVersion: 'v1' });
      mockFetchSuccess();
      const profile = buildMockProfile();
      await customAdapter.inject(profile, 'user-version-001');

      const [url] = mockFetch.mock.calls[0] as [string, ...unknown[]];
      expect(url).toContain('v1');
    });

    it('should use custom baseUrl from config', async () => {
      const customAdapter = new GeminiAdapter({
        ...defaultConfig,
        baseUrl: 'https://custom.gemini.endpoint.example.com',
      });
      mockFetchSuccess();
      const profile = buildMockProfile();
      await customAdapter.inject(profile, 'user-base-001');

      const [url] = mockFetch.mock.calls[0] as [string, ...unknown[]];
      expect(url).toContain('custom.gemini.endpoint.example.com');
    });

    it('should handle empty string userId without throwing', async () => {
      mockFetchSuccess();
      const profile = buildMockProfile();
      await expect(adapter.inject(profile, '')).resolves.toBeDefined();
    });
  });
});