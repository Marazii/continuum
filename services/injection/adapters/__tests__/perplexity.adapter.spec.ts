import { Test, TestingModule } from '@nestjs/testing';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { of, throwError } from 'rxjs';
import { AxiosResponse, AxiosError } from 'axios';
import { PerplexityAdapter } from '../perplexity.adapter';
import { LMEFProfile } from '../../../../shared/types/lmef.types';

describe('PerplexityAdapter', () => {
  let adapter: PerplexityAdapter;
  let httpService: jest.Mocked<HttpService>;
  let configService: jest.Mocked<ConfigService>;

  const mockApiKey = 'pplx-test-api-key-12345';

  const mockLMEFProfile: LMEFProfile = {
    id: 'profile-123',
    version: '1.0.0',
    sourceModel: 'perplexity',
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    factual_profile: [
      { key: 'name', value: 'John Doe', confidence: 0.9 },
      { key: 'occupation', value: 'Software Engineer', confidence: 0.85 },
    ],
    reasoning_style: {
      approach: 'analytical',
      depth: 'detailed',
      patterns: ['systematic', 'evidence-based'],
    },
    communication_profile: {
      tone: 'professional',
      preferred_format: 'structured',
      preferences: ['bullet points', 'examples', 'concise summaries'],
    },
    knowledge_graph: {
      domains: [
        { name: 'TypeScript', proficiency: 'expert' },
        { name: 'Machine Learning', proficiency: 'intermediate' },
        { name: 'Cloud Architecture', proficiency: 'advanced' },
      ],
      entities: [],
      relationships: [],
    },
    interaction_history: {
      totalSessions: 42,
      averageSessionLength: 15,
      topicDistribution: {},
    },
  };

  const mockPerplexityApiResponse = {
    id: 'chatcmpl-abc123',
    choices: [
      {
        message: { role: 'assistant', content: 'Hello! How can I help you?' },
        finish_reason: 'stop',
      },
    ],
    usage: {
      prompt_tokens: 150,
      completion_tokens: 20,
      total_tokens: 170,
    },
  };

  const createAxiosResponse = <T>(data: T, status = 200): AxiosResponse<T> => ({
    data,
    status,
    statusText: 'OK',
    headers: {},
    config: {} as any,
  });

  beforeEach(async () => {
    const mockHttpService = {
      post: jest.fn(),
    };

    const mockConfigService = {
      get: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PerplexityAdapter,
        { provide: HttpService, useValue: mockHttpService },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    adapter = module.get<PerplexityAdapter>(PerplexityAdapter);
    httpService = module.get(HttpService);
    configService = module.get(ConfigService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('targetModel', () => {
    it('should have targetModel set to "perplexity"', () => {
      expect(adapter.targetModel).toBe('perplexity');
    });
  });

  describe('inject()', () => {
    const mockSessionConfig = {
      apiKey: mockApiKey,
      model: 'llama-3.1-sonar-large-128k-online',
      initialUserMessage: 'Hello, please acknowledge my profile.',
      temperature: 0.7,
      max_tokens: 1024,
    };

    it('should return successful InjectionResult on HTTP 200', async () => {
      httpService.post.mockReturnValue(
        of(createAxiosResponse(mockPerplexityApiResponse)),
      );

      const result = await adapter.inject(mockLMEFProfile, mockSessionConfig);

      expect(result.success).toBe(true);
      expect(result.targetModel).toBe('perplexity');
      expect(result.sessionId).toBe('chatcmpl-abc123');
      expect(result.tokensUsed).toBe(170);
      expect(result.injectedAt).toBeDefined();
      expect(new Date(result.injectedAt!).toISOString()).toBe(result.injectedAt);
    });

    it('should call the Perplexity API endpoint with correct URL', async () => {
      httpService.post.mockReturnValue(
        of(createAxiosResponse(mockPerplexityApiResponse)),
      );

      await adapter.inject(mockLMEFProfile, mockSessionConfig);

      expect(httpService.post).toHaveBeenCalledWith(
        'https://api.perplexity.ai/chat/completions',
        expect.any(Object),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: `Bearer ${mockApiKey}`,
          }),
        }),
      );
    });

    it('should include Authorization header with Bearer token', async () => {
      httpService.post.mockReturnValue(
        of(createAxiosResponse(mockPerplexityApiResponse)),
      );

      await adapter.inject(mockLMEFProfile, mockSessionConfig);

      const [, , options] = httpService.post.mock.calls[0];
      expect(options.headers['Authorization']).toBe(`Bearer ${mockApiKey}`);
    });

    it('should include Content-Type application/json header', async () => {
      httpService.post.mockReturnValue(
        of(createAxiosResponse(mockPerplexityApiResponse)),
      );

      await adapter.inject(mockLMEFProfile, mockSessionConfig);

      const [, , options] = httpService.post.mock.calls[0];
      expect(options.headers['Content-Type']).toBe('application/json');
    });

    it('should include system prompt in the API payload', async () => {
      httpService.post.mockReturnValue(
        of(createAxiosResponse(mockPerplexityApiResponse)),
      );

      await adapter.inject(mockLMEFProfile, mockSessionConfig);

      const [, payload] = httpService.post.mock.calls[0];
      expect(payload).toHaveProperty('system');
      expect(typeof payload.system).toBe('string');
      expect(payload.system.length).toBeGreaterThan(0);
    });

    it('should use the model from sessionConfig', async () => {
      httpService.post.mockReturnValue(
        of(createAxiosResponse(mockPerplexityApiResponse)),
      );

      await adapter.inject(mockLMEFProfile, mockSessionConfig);

      const [, payload] = httpService.post.mock.calls[0];
      expect(payload.model).toBe('llama-3.1-sonar-large-128k-online');
    });

    it('should use default model when model is not specified in sessionConfig', async () => {
      httpService.post.mockReturnValue(
        of(createAxiosResponse(mockPerplexityApiResponse)),
      );

      const configWithoutModel = { apiKey: mockApiKey };
      await adapter.inject(mockLMEFProfile, configWithoutModel);

      const [, payload] = httpService.post.mock.calls[0];
      expect(payload.model).toBe('llama-3.1-sonar-large-128k-online');
    });

    it('should include initialUserMessage in messages array when provided', async () => {
      httpService.post.mockReturnValue(
        of(createAxiosResponse(mockPerplexityApiResponse)),
      );

      await adapter.inject(mockLMEFProfile, mockSessionConfig);

      const [, payload] = httpService.post.mock.calls[0];
      expect(payload.messages).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            role: 'user',
            content: 'Hello, please acknowledge my profile.',
          }),
        ]),
      );
    });

    it('should include a default user message when initialUserMessage is not provided', async () => {
      httpService.post.mockReturnValue(
        of(createAxiosResponse(mockPerplexityApiResponse)),
      );

      const configWithoutMessage = { apiKey: mockApiKey };
      await adapter.inject(mockLMEFProfile, configWithoutMessage);

      const [, payload] = httpService.post.mock.calls[0];
      expect(payload.messages).toBeInstanceOf(Array);
      expect(payload.messages.length).toBeGreaterThan(0);
      expect(payload.messages[0]).toHaveProperty('role', 'user');
      expect(payload.messages[0]).toHaveProperty('content');
    });

    it('should return failure InjectionResult on HTTP 401 error', async () => {
      const axiosError = {
        isAxiosError: true,
        response: {
          status: 401,
          data: { error: { message: 'Unauthorized: Invalid API key' } },
        },
        message: 'Request failed with status code 401',
      } as unknown as AxiosError;

      httpService.post.mockReturnValue(throwError(() => axiosError));

      const result = await adapter.inject(mockLMEFProfile, mockSessionConfig);

      expect(result.success).toBe(false);
      expect(result.targetModel).toBe('perplexity');
      expect(result.error).toBeDefined();
      expect(result.errorCode).toBe(401);
    });

    it('should return failure InjectionResult on HTTP 429 rate limit error', async () => {
      const axiosError = {
        isAxiosError: true,
        response: {
          status: 429,
          data: { error: { message: 'Rate limit exceeded' } },
        },
        message: 'Request failed with status code 429',
      } as unknown as AxiosError;

      httpService.post.mockReturnValue(throwError(() => axiosError));

      const result = await adapter.inject(mockLMEFProfile, mockSessionConfig);

      expect(result.success).toBe(false);
      expect(result.targetModel).toBe('perplexity');
      expect(result.errorCode).toBe(429);
    });

    it('should return failure InjectionResult on HTTP 500 server error', async () => {
      const axiosError = {
        isAxiosError: true,
        response: {
          status: 500,
          data: { error: { message: 'Internal Server Error' } },
        },
        message: 'Request failed with status code 500',
      } as unknown as AxiosError;

      httpService.post.mockReturnValue(throwError(() => axiosError));

      const result = await adapter.inject(mockLMEFProfile, mockSessionConfig);

      expect(result.success).toBe(false);
      expect(result.targetModel).toBe('perplexity');
      expect(result.errorCode).toBe(500);
    });

    it('should return failure InjectionResult on network error (no response)', async () => {
      const networkError = new Error('Network Error');
      httpService.post.mockReturnValue(throwError(() => networkError));

      const result = await adapter.inject(mockLMEFProfile, mockSessionConfig);

      expect(result.success).toBe(false);
      expect(result.targetModel).toBe('perplexity');
      expect(result.error).toBeDefined();
    });

    it('should never throw an exception', async () => {
      httpService.post.mockReturnValue(throwError(() => new Error('Catastrophic failure')));

      await expect(
        adapter.inject(mockLMEFProfile, mockSessionConfig),
      ).resolves.not.toThrow();
    });

    it('should pass temperature to the API payload when provided', async () => {
      httpService.post.mockReturnValue(
        of(createAxiosResponse(mockPerplexityApiResponse)),
      );

      await adapter.inject(mockLMEFProfile, { ...mockSessionConfig, temperature: 0.5 });

      const [, payload] = httpService.post.mock.calls[0];
      expect(payload.temperature).toBe(0.5);
    });

    it('should pass max_tokens to the API payload when provided', async () => {
      httpService.post.mockReturnValue(
        of(createAxiosResponse(mockPerplexityApiResponse)),
      );

      await adapter.inject(mockLMEFProfile, { ...mockSessionConfig, max_tokens: 512 });

      const [, payload] = httpService.post.mock.calls[0];
      expect(payload.max_tokens).toBe(512);
    });

    it('should set injectedAt to a valid ISO8601 timestamp', async () => {
      httpService.post.mockReturnValue(
        of(createAxiosResponse(mockPerplexityApiResponse)),
      );

      const before = new Date().toISOString();
      const result = await adapter.inject(mockLMEFProfile, mockSessionConfig);
      const after = new Date().toISOString();

      expect(result.injectedAt).toBeDefined();
      expect(result.injectedAt! >= before).toBe(true);
      expect(result.injectedAt! <= after).toBe(true);
    });
  });

  describe('validateConnection()', () => {
    it('should return true when API responds with HTTP 200', async () => {
      const minimalResponse = {
        id: 'chatcmpl-test',
        choices: [{ message: { role: 'assistant', content: 'Hi' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7 },
      };

      httpService.post.mockReturnValue(of(createAxiosResponse(minimalResponse)));

      const result = await adapter.validateConnection(mockApiKey);

      expect(result).toBe(true);
    });

    it('should return false when API responds with HTTP 401', async () => {
      const axiosError = {
        isAxiosError: true,
        response: { status: 401, data: {} },
        message: 'Unauthorized',
      } as unknown as AxiosError;

      httpService.post.mockReturnValue(throwError(() => axiosError));

      const result = await adapter.validateConnection('invalid-api-key');

      expect(result).toBe(false);
    });

    it('should return false on network error', async () => {
      httpService.post.mockReturnValue(throwError(() => new Error('ECONNREFUSED')));

      const result = await adapter.validateConnection(mockApiKey);

      expect(result).toBe(false);
    });

    it('should call the Perplexity API endpoint for validation', async () => {
      const minimalResponse = {
        id: 'chatcmpl-test',
        choices: [{ message: { role: 'assistant', content: 'Hi' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7 },
      };

      httpService.post.mockReturnValue(of(createAxiosResponse(minimalResponse)));

      await adapter.validateConnection(mockApiKey);

      expect(httpService.post).toHaveBeenCalledWith(
        'https://api.perplexity.ai/chat/completions',
        expect.any(Object),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: `Bearer ${mockApiKey}`,
          }),
        }),
      );
    });

    it('should return false when API responds with HTTP 403', async () => {
      const axiosError = {
        isAxiosError: true,
        response: { status: 403, data: {} },
        message: 'Forbidden',
      } as unknown as AxiosError;

      httpService.post.mockReturnValue(throwError(() => axiosError));

      const result = await adapter.validateConnection(mockApiKey);

      expect(result).toBe(false);
    });

    it('should return false when API responds with HTTP 500', async () => {
      const axiosError = {
        isAxiosError: true,
        response: { status: 500, data: {} },
        message: 'Internal Server Error',
      } as unknown as AxiosError;

      httpService.post.mockReturnValue(throwError(() => axiosError));

      const result = await adapter.validateConnection(mockApiKey);

      expect(result).toBe(false);
    });

    it('should never throw an exception', async () => {
      httpService.post.mockReturnValue(throwError(() => new Error('Unexpected error')));

      await expect(adapter.validateConnection(mockApiKey)).resolves.not.toThrow();
    });
  });

  describe('formatProfileAsSystemPrompt()', () => {
    it('should return a non-empty string', () => {
      const result = adapter.formatProfileAsSystemPrompt(mockLMEFProfile);
      expect(typeof result).toBe('string');
      expect(result.length).toBeGreaterThan(0);
    });

    it('should include a User Profile section header', () => {
      const result = adapter.formatProfileAsSystemPrompt(mockLMEFProfile);
      expect(result).toContain('User Profile');
    });

    it('should include facts from factual_profile', () => {
      const result = adapter.formatProfileAsSystemPrompt(mockLMEFProfile);
      expect(result).toContain('John Doe');
      expect(result).toContain('Software Engineer');
    });

    it('should include reasoning style approach', () => {
      const result = adapter.formatProfileAsSystemPrompt(mockLMEFProfile);
      expect(result).toContain('analytical');
    });

    it('should include reasoning style depth', () => {
      const result = adapter.formatProfileAsSystemPrompt(mockLMEFProfile);
      expect(result).toContain('detailed');
    });

    it('should include communication tone', () => {
      const result = adapter.formatProfileAsSystemPrompt(mockLMEFProfile);
      expect(result).toContain('professional');
    });

    it('should include preferred format', () => {
      const result = adapter.formatProfileAsSystemPrompt(mockLMEFProfile);
      expect(result).toContain('structured');
    });

    it('should include knowledge domains', () => {
      const result = adapter.formatProfileAsSystemPrompt(mockLMEFProfile);
      expect(result).toContain('TypeScript');
      expect(result).toContain('Machine Learning');
      expect(result).toContain('Cloud Architecture');
    });

    it('should include proficiency levels for knowledge domains', () => {
      const result = adapter.formatProfileAsSystemPrompt(mockLMEFProfile);
      expect(result).toContain('expert');
      expect(result).toContain('intermediate');
      expect(result).toContain('advanced');
    });

    it('should include communication preferences', () => {
      const result = adapter.formatProfileAsSystemPrompt(mockLMEFProfile);
      expect(result).toContain('bullet points');
      expect(result).toContain('examples');
    });

    it('should include the profile version', () => {
      const result = adapter.formatProfileAsSystemPrompt(mockLMEFProfile);
      expect(result).toContain('1.0.0');
    });

    it('should include Continuum BridgeAI attribution', () => {
      const result = adapter.formatProfileAsSystemPrompt(mockLMEFProfile);
      expect(result).toContain('Continuum BridgeAI');
    });

    it('should include a personalized AI assistant instruction', () => {
      const result = adapter.formatProfileAsSystemPrompt(mockLMEFProfile);
      expect(result.toLowerCase()).toContain('personalized');
    });

    it('should handle profile with empty factual_profile array', () => {
      const profileWithNoFacts: LMEFProfile = {
        ...mockLMEFProfile,
        factual_profile: [],
      };

      const result = adapter.formatProfileAsSystemPrompt(profileWithNoFacts);
      expect(typeof result).toBe('string');
      expect(result.length).toBeGreaterThan(0);
    });

    it('should handle profile with empty knowledge domains', () => {
      const profileWithNoDomains: LMEFProfile = {
        ...mockLMEFProfile,
        knowledge_graph: {
          ...mockLMEFProfile.knowledge_graph,
          domains: [],
        },
      };

      const result = adapter.formatProfileAsSystemPrompt(profileWithNoDomains);
      expect(typeof result).toBe('string');
      expect(result.length).toBeGreaterThan(0);
    });

    it('should handle profile with empty communication preferences', () => {
      const profileWithNoPrefs: LMEFProfile = {
        ...mockLMEFProfile,
        communication_profile: {
          ...mockLMEFProfile.communication_profile,
          preferences: [],
        },
      };

      const result = adapter.formatProfileAsSystemPrompt(profileWithNoPrefs);
      expect(typeof result).toBe('string');
      expect(result.length).toBeGreaterThan(0);
    });

    it('should produce a structured markdown-formatted string', () => {
      const result = adapter.formatProfileAsSystemPrompt(mockLMEFProfile);
      expect(result).toMatch(/#{1,3}\s+\w+/);
    });

    it('should be deterministic — same profile produces same output', () => {
      const result1 = adapter.formatProfileAsSystemPrompt(mockLMEFProfile);
      const result2 = adapter.formatProfileAsSystemPrompt(mockLMEFProfile);
      expect(result1).toBe(result2);
    });
  });
});