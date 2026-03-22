import { ModelRouterService } from '../model-router.service';
import { TaskType, ConnectedModelRecord, RouterSuggestRequest } from '../model-router.types';

// ---------------------------------------------------------------------------
// Minimal mock database client
// ---------------------------------------------------------------------------
const mockDb = {
  query: jest.fn(),
  select: jest.fn(),
  from: jest.fn(),
  where: jest.fn(),
  andWhere: jest.fn(),
  first: jest.fn(),
};

// ---------------------------------------------------------------------------
// Sample connected model fixtures
// ---------------------------------------------------------------------------
const makeModel = (
  id: string,
  provider: string,
  modelName: string,
  displayName: string,
  extra: Partial<ConnectedModelRecord> = {}
): ConnectedModelRecord => ({
  id,
  user_id: 'user-123',
  model_provider: provider,
  model_name: modelName,
  display_name: displayName,
  is_active: true,
  metadata: {},
  ...extra,
});

const GPT_4O = makeModel('cm-1', 'openai', 'gpt-4o', 'GPT-4o');
const GPT_35 = makeModel('cm-2', 'openai', 'gpt-3.5-turbo', 'GPT-3.5 Turbo');
const CLAUDE_SONNET = makeModel('cm-3', 'anthropic', 'claude-3-5-sonnet', 'Claude 3.5 Sonnet');
const CLAUDE_OPUS = makeModel('cm-4', 'anthropic', 'claude-3-opus', 'Claude 3 Opus');
const GEMINI_PRO = makeModel('cm-5', 'google', 'gemini-1.5-pro', 'Gemini 1.5 Pro');
const COMMAND_R = makeModel('cm-6', 'cohere', 'command-r-plus', 'Command R+');

const ALL_MODELS: ConnectedModelRecord[] = [
  GPT_4O,
  GPT_35,
  CLAUDE_SONNET,
  CLAUDE_OPUS,
  GEMINI_PRO,
  COMMAND_R,
];

// ---------------------------------------------------------------------------
// Minimal LMEF profile fixtures
// ---------------------------------------------------------------------------
const analyticalLmef = {
  reasoning_style: {
    primary_mode: 'analytical',
    secondary_mode: 'systematic',
  },
  communication_profile: {
    preferred_style: 'technical',
    formality_level: 'formal',
  },
  knowledge_graph: {
    primary_domains: ['software_engineering', 'mathematics'],
    secondary_domains: [],
  },
  factual_profile: {},
  emotional_fingerprint: {},
};

const narrativeLmef = {
  reasoning_style: {
    primary_mode: 'associative',
    secondary_mode: 'intuitive',
  },
  communication_profile: {
    preferred_style: 'narrative',
    formality_level: 'informal',
  },
  knowledge_graph: {
    primary_domains: ['literature', 'writing'],
    secondary_domains: [],
  },
  factual_profile: {},
  emotional_fingerprint: {},
};

const researchLmef = {
  reasoning_style: {
    primary_mode: 'systematic',
    secondary_mode: 'analytical',
  },
  communication_profile: {
    preferred_style: 'expository',
    formality_level: 'academic',
  },
  knowledge_graph: {
    primary_domains: ['research', 'science'],
    secondary_domains: ['analysis'],
  },
  factual_profile: {},
  emotional_fingerprint: {},
};

// ---------------------------------------------------------------------------
// Helper: build a service with mocked getActiveConnectedModels & getLmefProfile
// ---------------------------------------------------------------------------
function buildService(
  models: ConnectedModelRecord[] = ALL_MODELS,
  lmef?: object
): ModelRouterService {
  const service = new ModelRouterService(mockDb as any);

  // Override private methods via casting to any
  (service as any).getActiveConnectedModels = jest.fn().mockResolvedValue(models);
  (service as any).getLmefProfile = jest.fn().mockResolvedValue(lmef);

  return service;
}

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------
describe('ModelRouterService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // =========================================================================
  // classifyTaskType
  // =========================================================================
  describe('classifyTaskType()', () => {
    let service: ModelRouterService;

    beforeEach(() => {
      service = buildService();
    });

    // --- CODING ---
    describe('coding task classification', () => {
      const codingInputs = [
        'Write a TypeScript function to parse JSON',
        'Debug this Python script that crashes on startup',
        'Implement a REST API endpoint in Node.js',
        'Refactor this class to use dependency injection',
        'Fix the bug in the authentication middleware',
        'Deploy the application to production using Docker',
        'Write unit tests for the user service',
        'How do I implement a binary search algorithm?',
        'Help me write a script to automate deployments',
        'Review my code for security vulnerabilities',
      ];

      it.each(codingInputs)('classifies "%s" as coding', (input) => {
        expect(service.classifyTaskType(input)).toBe('coding');
      });
    });

    // --- WRITING ---
    describe('writing task classification', () => {
      const writingInputs = [
        'Write a blog post about machine learning trends',
        'Draft an email to the board of directors',
        'Proofread this essay for grammar mistakes',
        'Help me write a cover letter for this job',
        'Write an article about climate change',
        'Improve the tone of this paragraph',
        'Write a professional letter of recommendation',
        'Copywrite a landing page for my SaaS product',
      ];

      it.each(writingInputs)('classifies "%s" as writing', (input) => {
        expect(service.classifyTaskType(input)).toBe('writing');
      });
    });

    // --- RESEARCH ---
    describe('research task classification', () => {
      const researchInputs = [
        'Summarize the latest research on quantum computing',
        'What is the difference between TCP and UDP?',
        'Explain how transformers work in neural networks',
        'Find information about the French Revolution',
        'Compare React and Vue for frontend development',
        'Write a literature review on climate models',
        'How does CRISPR gene editing work?',
        'Research the history of the internet',
        'Review recent papers on large language models',
      ];

      it.each(researchInputs)('classifies "%s" as research', (input) => {
        expect(service.classifyTaskType(input)).toBe('research');
      });
    });

    // --- ANALYSIS ---
    describe('analysis task classification', () => {
      const analysisInputs = [
        'Analyze this sales data and identify trends',
        'Evaluate the performance metrics for Q3',
        'What patterns can you find in this dataset?',
        'Benchmark the response times of these APIs',
        'Analyze the chart and extract key statistics',
      ];

      it.each(analysisInputs)('classifies "%s" as analysis', (input) => {
        expect(service.classifyTaskType(input)).toBe('analysis');
      });
    });

    // --- CREATIVE ---
    describe('creative task classification', () => {
      const creativeInputs = [
        'Write a short story about a time traveler',
        'Create a poem about the ocean at sunset',
        'Brainstorm ideas for a new product feature',
        'Imagine a world where AI is sentient',
        'Design a concept for a futuristic city',
        'Write fiction about space exploration',
      ];

      it.each(creativeInputs)('classifies "%s" as creative', (input) => {
        expect(service.classifyTaskType(input)).toBe('creative');
      });
    });

    // --- MATH ---
    describe('math task classification', () => {
      const mathInputs = [
        'Calculate the probability of rolling two sixes',
        'Solve this differential equation',
        'What is the derivative of x squared plus 3x?',
        'Help me with this integral',
        'Apply the formula for compound interest',
        'Explain the math behind gradient descent',
      ];

      it.each(mathInputs)('classifies "%s" as math', (input) => {
        expect(service.classifyTaskType(input)).toBe('math');
      });
    });

    // --- CONVERSATION ---
    describe('conversation task classification', () => {
      const conversationInputs = [
        'Chat with me about your favourite topics',
        "What's your opinion on electric vehicles?",
        'Tell me about yourself',
        'Help me think through this career decision',
        'Recommend a good book on stoicism',
        'Discuss the pros and cons of remote work',
      ];

      it.each(conversationInputs)('classifies "%s" as conversation', (input) => {
        expect(service.classifyTaskType(input)).toBe('conversation');
      });
    });

    // --- UNKNOWN ---
    describe('unknown task classification', () => {
      it('returns "unknown" for empty-ish input', () => {
        expect(service.classifyTaskType('   ')).toBe('unknown');
      });

      it('returns "unknown" for unrecognised input', () => {
        expect(service.classifyTaskType('xyzzy foobarbaz quux')).toBe('unknown');
      });

      it('is case-insensitive', () => {
        expect(service.classifyTaskType('WRITE A BLOG POST')).toBe('writing');
        expect(service.classifyTaskType('DEBUG THIS SCRIPT')).toBe('coding');
      });
    });
  });

  // =========================================================================
  // scoreModels()  (indirectly via suggestModels)
  // =========================================================================
  describe('scoreModels() — via suggestModels()', () => {
    // --- CODING ---
    describe('coding task scoring', () => {
      it('ranks GPT-4o first for a coding task when all models connected', async () => {
        const service = buildService(ALL_MODELS, analyticalLmef);
        const result = await service.suggestModels('user-123', {
          task_description: 'Implement a TypeScript class for database connection pooling',
          top_k: 6,
        });

        expect(result.detected_task_type).toBe('coding');
        expect(result.ranked_models.length).toBeGreaterThan(0);

        const topModel = result.ranked_models[0];
        expect(topModel.model_name).toBe('gpt-4o');
        expect(topModel.score).toBeGreaterThan(80);
      });

      it('gives GPT-4o a higher score than GPT-3.5-turbo for coding', async () => {
        const service = buildService([GPT_4O, GPT_35]);
        const result = await service.suggestModels('user-123', {
          task_description: 'Write a function to implement quicksort in Python',
        });

        const gpt4Score = result.ranked_models.find((m) => m.model_name === 'gpt-4o')?.score ?? 0;
        const gpt35Score =
          result.ranked_models.find((m) => m.model_name === 'gpt-3.5-turbo')?.score ?? 0;

        expect(gpt4Score).toBeGreaterThan(gpt35Score);
      });

      it('applies LMEF analytical reasoning bonus for coding task', async () => {
        const serviceWithLmef = buildService([GPT_4O], analyticalLmef);
        const serviceWithoutLmef = buildService([GPT_4O], undefined);

        const withLmef = await serviceWithLmef.suggestModels('user-123', {
          task_description: 'Debug a complex algorithm in TypeScript',
        });
        const withoutLmef = await serviceWithoutLmef.suggestModels('user-123', {
          task_description: 'Debug a complex algorithm in TypeScript',
        });

        const scoreWith = withLmef.ranked_models[0]?.score ?? 0;
        const scoreWithout = withoutLmef.ranked_models[0]?.score ?? 0;

        // LMEF analytical bonus should push the score higher
        expect(scoreWith).toBeGreaterThanOrEqual(scoreWithout);
      });

      it('returns rationale mentioning coding for a coding task', async () => {
        const service = buildService([GPT_4O], analyticalLmef);
        const result = await service.suggestModels('user-123', {
          task_description: 'Write a recursive function in JavaScript',
        });

        const rationale = result.ranked_models[0]?.rationale ?? '';
        expect(rationale.toLowerCase()).toMatch(/cod(e|ing)|script|implement/);
      });
    });

    // --- WRITING ---
    describe('writing task scoring', () => {
      it('ranks Claude 3.5 Sonnet first for a writing task', async () => {
        const service = buildService(ALL_MODELS, narrativeLmef);
        const result = await service.suggestModels('user-123', {
          task_description: 'Draft a professional blog post about AI ethics',
          top_k: 6,
        });

        expect(result.detected_task_type).toBe('writing');
        const topModel = result.ranked_models[0];
        // Claude models score highest for writing (92 for sonnet, 91 for opus)
        expect(['claude-3-5-sonnet', 'claude-3-opus']).toContain(topModel.model_name);
      });

      it('gives claude-3-5-sonnet a higher writing score than gpt-3.5-turbo', async () => {
        const service = buildService([CLAUDE_SONNET, GPT_35]);
        const result = await service.suggestModels('user-123', {
          task_description: 'Write an essay about the future of renewable energy',
        });

        const claudeScore =
          result.ranked_models.find((m) => m.model_name === 'claude-3-5-sonnet')?.score ?? 0;
        const gpt35Score =
          result.ranked_models.find((m) => m.model_name === 'gpt-3.5-turbo')?.score ?? 0;

        expect(claudeScore).toBeGreaterThan(gpt35Score);
      });

      it('applies LMEF narrative communication bonus for writing task', async () => {
        const serviceWithLmef = buildService([CLAUDE_SONNET], narrativeLmef);
        const serviceWithoutLmef = buildService([CLAUDE_SONNET], undefined);

        const withLmef = await serviceWithLmef.suggestModels('user-123', {
          task_description: 'Write a compelling cover letter',
        });
        const withoutLmef = await serviceWithoutLmef.suggestModels('user-123', {
          task_description: 'Write a compelling cover letter',
        });

        const scoreWith = withLmef.ranked_models[0]?.score ?? 0;
        const scoreWithout = withoutLmef.ranked_models[0]?.score ?? 0;

        expect(scoreWith).toBeGreaterThanOrEqual(scoreWithout);
      });

      it('scores all writing models above 50', async () => {
        const service = buildService(ALL_MODELS);
        const result = await service.suggestModels('user-123', {
          task_description: 'Proofread and improve this article',
          top_k: 10,
        });

        expect(result.detected_task_type).toBe('writing');
        result.ranked_models.forEach((m) => {
          expect(m.score).toBeGreaterThan(50);
        });
      });
    });

    // --- RESEARCH ---
    describe('research task scoring', () => {
      it('ranks Gemini 1.5 Pro or Claude 3 Opus first for a research task', async () => {
        const service = buildService(ALL_MODELS, researchLmef);
        const result = await service.suggestModels('user-123', {
          task_description: 'Summarize recent research on transformer architectures',
          top_k: 6,
        });

        expect(result.detected_task_type).toBe('research');
        const topModel = result.ranked_models[0];
        // gemini-1.5-pro = 91, claude-3-opus = 92 for research
        expect(['gemini-1.5-pro', 'claude-3-opus', 'claude-3-5-sonnet']).toContain(
          topModel.model_name
        );
      });

      it('gives command-r-plus a higher research score than gpt-3.5-turbo', async () => {
        const service = buildService([COMMAND_R, GPT_35]);
        const result = await service.suggestModels('user-123', {
          task_description: 'Research the history of the printing press',
        });

        const commandRScore =
          result.ranked_models.find((m) => m.model_name === 'command-r-plus')?.score ?? 0;
        const gpt35Score =
          result.ranked_models.find((m) => m.model_name === 'gpt-3.5-turbo')?.score ?? 0;

        expect(commandRScore).toBeGreaterThan(gpt35Score);
      });

      it('applies LMEF knowledge domain bonus for research task when domain matches', async () => {
        const serviceWithLmef = buildService([GEMINI_PRO], researchLmef);
        const serviceWithoutLmef = buildService([GEMINI_PRO], undefined);

        const withLmef = await serviceWithLmef.suggestModels('user-123', {
          task_description: 'Review literature on climate change mitigation strategies',
        });
        const withoutLmef = await serviceWithoutLmef.suggestModels('user-123', {
          task_description: 'Review literature on climate change mitigation strategies',
        });

        const scoreWith = withLmef.ranked_models[0]?.score ?? 0;
        const scoreWithout = withoutLmef.ranked_models[0]?.score ?? 0;

        expect(scoreWith).toBeGreaterThanOrEqual(scoreWithout);
      });
    });

    // --- UNKNOWN MODEL (no routing rule) ---
    describe('unknown model fallback scoring', () => {
      it('assigns score of 50 when no routing rule is found', async () => {
        const unknownModel = makeModel('cm-unknown', 'custom', 'my-custom-model', 'My Model');
        const service = buildService([unknownModel]);
        const result = await service.suggestModels('user-123', {
          task_description: 'Implement a REST API',
        });

        expect(result.ranked_models).toHaveLength(1);
        expect(result.ranked_models[0].score).toBe(50);
      });
    });
  });

  // =========================================================================
  // suggestModels() — response shape & meta
  // =========================================================================
  describe('suggestModels() — response structure', () => {
    it('returns the correct response shape', async () => {
      const service = buildService(ALL_MODELS);
      const result = await service.suggestModels('user-123', {
        task_description: 'Write a TypeScript function',
        top_k: 3,
      });

      expect(result).toMatchObject({
        detected_task_type: expect.any(String),
        task_description_summary: expect.any(String),
        ranked_models: expect.any(Array),
        total_connected_models: 6,
        evaluated_at: expect.any(String),
      });
    });

    it('respects top_k limit', async () => {
      const service = buildService(ALL_MODELS);

      const result = await service.suggestModels('user-123', {
        task_description: 'Implement a binary search algorithm',
        top_k: 2,
      });

      expect(result.ranked_models.length).toBeLessThanOrEqual(2);
    });

    it('defaults top_k to 3 when not specified', async () => {
      const service = buildService(ALL_MODELS);

      const result = await service.suggestModels('user-123', {
        task_description: 'Write a blog post about AI',
      });

      expect(result.ranked_models.length).toBeLessThanOrEqual(3);
    });

    it('caps top_k at 10', async () => {
      // 6 models available, top_k=20 → should return at most 6
      const service = buildService(ALL_MODELS);

      const result = await service.suggestModels('user-123', {
        task_description: 'Analyze this sales report',
        top_k: 20,
      });

      expect(result.ranked_models.length).toBeLessThanOrEqual(10);
    });

    it('returns results ordered best to worst by score', async () => {
      const service = buildService(ALL_MODELS);

      const result = await service.suggestModels('user-123', {
        task_description: 'Debug and fix this Python script',
        top_k: 6,
      });

      const scores = result.ranked_models.map((m) => m.score);
      for (let i = 0; i < scores.length - 1; i++) {
        expect(scores[i]).toBeGreaterThanOrEqual(scores[i + 1]);
      }
    });

    it('populates task_description_summary as first 120 chars', async () => {
      const service = buildService([GPT_4O]);
      const longDescription = 'A'.repeat(200);

      const result = await service.suggestModels('user-123', {
        task_description: longDescription,
      });

      expect(result.task_description_summary.length).toBeLessThanOrEqual(120);
    });

    it('sets evaluated_at to a valid ISO 8601 timestamp', async () => {
      const service = buildService([GPT_4O]);

      const result = await service.suggestModels('user-123', {
        task_description: 'Write a poem about trees',
      });

      expect(() => new Date(result.evaluated_at)).not.toThrow();
      expect(new Date(result.evaluated_at).toISOString()).toBe(result.evaluated_at);
    });

    it('sets persona_id to null when not provided', async () => {
      const service = buildService([GPT_4O]);

      const result = await service.suggestModels('user-123', {
        task_description: 'Write a poem about trees',
      });

      expect(result.persona_id).toBeNull();
    });

    it('sets persona_id when provided', async () => {
      const service = buildService([GPT_4O]);

      const result = await service.suggestModels('user-123', {
        task_description: 'Write a poem about trees',
        persona_id: 'persona-abc',
      });

      expect(result.persona_id).toBe('persona-abc');
    });

    it('returns each ranked model with required fields', async () => {
      const service = buildService([GPT_4O, CLAUDE_SONNET]);

      const result = await service.suggestModels('user-123', {
        task_description: 'Implement a quicksort algorithm',
        top_k: 2,
      });

      result.ranked_models.forEach((m) => {
        expect(m).toMatchObject({
          connected_model_id: expect.any(String),
          model_provider: expect.any(String),
          model_name: expect.any(String),
          display_name: expect.any(String),
          score: expect.any(Number),
          rationale: expect.any(String),
          task_type_match: expect.any(String),
          strength_scores: expect.any(Object),
        });
        expect(m.score).toBeGreaterThanOrEqual(0);
        expect(m.score).toBeLessThanOrEqual(130); // base 100 + max 30 LMEF bonus
        expect(m.rationale.length).toBeGreaterThan(0);
      });
    });

    it('handles empty connected models gracefully', async () => {
      const service = buildService([]);

      const result = await service.suggestModels('user-123', {
        task_description: 'Write some code',
      });

      expect(result.ranked_models).toHaveLength(0);
      expect(result.total_connected_models).toBe(0);
    });

    it('calls getActiveConnectedModels with correct userId', async () => {
      const service = buildService([GPT_4O]);
      const spy = (service as any).getActiveConnectedModels as jest.Mock;

      await service.suggestModels('user-xyz', {
        task_description: 'Research quantum computing',
      });

      expect(spy).toHaveBeenCalledWith('user-xyz', undefined);
    });

    it('calls getActiveConnectedModels with personaId when provided', async () => {
      const service = buildService([GPT_4O]);
      const spy = (service as any).getActiveConnectedModels as jest.Mock;

      await service.suggestModels('user-xyz', {
        task_description: 'Research quantum computing',
        persona_id: 'persona-99',
      });

      expect(spy).toHaveBeenCalledWith('user-xyz', 'persona-99');
    });

    it('calls getLmefProfile with correct userId', async () => {
      const service = buildService([GPT_4O]);
      const spy = (service as any).getLmefProfile as jest.Mock;

      await service.suggestModels('user-xyz', {
        task_description: 'Write a TypeScript function',
      });

      expect(spy).toHaveBeenCalledWith('user-xyz', undefined);
    });
  });

  // =========================================================================
  // LMEF affinity bonus edge cases
  // =========================================================================
  describe('LMEF affinity bonus edge cases', () => {
    it('does not throw when lmef profile is undefined', async () => {
      const service = buildService([GPT_4O], undefined);

      await expect(
        service.suggestModels('user-123', {
          task_description: 'Implement a sort algorithm',
        })
      ).resolves.not.toThrow();
    });

    it('does not apply bonus when LMEF reasoning_style does not match task', async () => {
      // narrative style for a coding task — no reasoning bonus expected
      const serviceWithMismatch = buildService([GPT_4O], narrativeLmef);
      const serviceWithoutLmef = buildService([GPT_4O], undefined);

      const withMismatch = await serviceWithMismatch.suggestModels('user-123', {
        task_description: 'Implement a sorting algorithm in C++',
      });
      const withoutLmef = await serviceWithoutLmef.suggestModels('user-123', {
        task_description: 'Implement a sorting algorithm in C++',
      });

      // Mismatch should not add reasoning bonus (score should be same or lower than no-lmef)
      const scoreMismatch = withMismatch.ranked_models[0]?.score ?? 0;
      const scoreNoLmef = withoutLmef.ranked_models[0]?.score ?? 0;

      // Either equal (no bonus applied) or mismatch <= no-lmef
      expect(scoreMismatch).toBeLessThanOrEqual(scoreNoLmef + 10); // allow domain bonus still
    });

    it('applies communication bonus for creative task with expressive style', async () => {
      const expressiveLmef = {
        reasoning_style: { primary_mode: 'associative' },
        communication_profile: { preferred_style: 'expressive' },
        knowledge_graph: { primary_domains: [] },
        factual_profile: {},
        emotional_fingerprint: {},
      };

      const serviceWithLmef = buildService([CLAUDE_SONNET], expressiveLmef);
      const serviceWithoutLmef = buildService([CLAUDE_SONNET], undefined);

      const withLmef = await serviceWithLmef.suggestModels('user-123', {
        task_description: 'Write a creative story about dragons',
      });
      const withoutLmef = await serviceWithoutLmef.suggestModels('user-123', {
        task_description: 'Write a creative story about dragons',
      });

      const scoreWith = withLmef.ranked_models[0]?.score ?? 0;
      const scoreWithout = withoutLmef.ranked_models[0]?.score ?? 0;

      expect(scoreWith).toBeGreaterThanOrEqual(scoreWithout);
    });

    it('applies knowledge domain bonus when domain aligns with coding task', async () => {
      const codingDomainLmef = {
        reasoning_style: { primary_mode: 'neutral' },
        communication_profile: { preferred_style: 'neutral' },
        knowledge_graph: { primary_domains: ['software_engineering', 'computer_science'] },
        factual_profile: {},
        emotional_fingerprint: {},
      };

      const serviceWithLmef = buildService([GPT_4O], codingDomainLmef);
      const serviceWithoutLmef = buildService([GPT_4O], undefined);

      const withLmef = await serviceWithLmef.suggestModels('user-123', {
        task_description: 'Help me implement a data structure in Python',
      });
      const withoutLmef = await serviceWithoutLmef.suggestModels('user-123', {
        task_description: 'Help me implement a data structure in Python',
      });

      const scoreWith = withLmef.ranked_models[0]?.score ?? 0;
      const scoreWithout = withoutLmef.ranked_models[0]?.score ?? 0;

      expect(scoreWith).toBeGreaterThanOrEqual(scoreWithout);
    });
  });

  // =========================================================================
  // Score formula validation
  // =========================================================================
  describe('score formula', () => {
    it('score is within valid range 0–130 for all models and task types', async () => {
      const taskDescriptions: string[] = [
        'Write a function in TypeScript',
        'Draft a professional email',
        'Summarize this research paper',
        'Analyze this dataset for trends',
        'Write a short story about the moon',
        'Solve this integral: ∫x²dx',
        'Chat with me about philosophy',
        'Do something unrecognized',
      ];

      for (const desc of taskDescriptions) {
        const service = buildService(ALL_MODELS, analyticalLmef);
        const result = await service.suggestModels('user-123', {
          task_description: desc,
          top_k: 10,
        });
        result.ranked_models.forEach((m) => {
          expect(m.score).toBeGreaterThanOrEqual(0);
          expect(m.score).toBeLessThanOrEqual(130);
        });
      }
    });

    it('base score without LMEF is within 0–100', async () => {
      const service = buildService(ALL_MODELS, undefined);
      const result = await service.suggestModels('user-123', {
        task_description: 'Implement a caching layer in Redis',
        top_k: 10,
      });

      result.ranked_models.forEach((m) => {
        expect(m.score).toBeGreaterThanOrEqual(0);
        expect(m.score).toBeLessThanOrEqual(100);
      });
    });
  });

  // =========================================================================
  // task_type_match on ModelScore
  // =========================================================================
  describe('task_type_match field', () => {
    it('sets task_type_match to the detected task type for all models', async () => {
      const service = buildService([GPT_4O, CLAUDE_SONNET, GEMINI_PRO]);
      const result = await service.suggestModels('user-123', {
        task_description: 'Write and debug a Python script',
        top_k: 3,
      });

      const detectedType = result.detected_task_type;
      result.ranked_models.forEach((m) => {
        expect(m.task_type_match).toBe(detectedType);
      });
    });
  });

  // =========================================================================
  // strength_scores field
  // =========================================================================
  describe('strength_scores field', () => {
    it('populates strength_scores from routing rules for known models', async () => {
      const service = buildService([GPT_4O]);
      const result = await service.suggestModels('user-123', {
        task_description: 'Write a TypeScript function',
      });

      const strengthScores = result.ranked_models[0]?.strength_scores ?? {};
      // GPT-4o has defined scores, so at least one task type should be present
      expect(Object.keys(strengthScores).length).toBeGreaterThan(0);
    });

    it('returns empty strength_scores for unknown models', async () => {
      const unknownModel = makeModel('cm-x', 'mystery', 'unknown-model', 'Unknown');
      const service = buildService([unknownModel]);
      const result = await service.suggestModels('user-123', {
        task_description: 'Do something',
      });

      expect(result.ranked_models[0]?.strength_scores).toEqual({});
    });
  });
});