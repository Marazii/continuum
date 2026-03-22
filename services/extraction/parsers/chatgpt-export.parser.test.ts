import { ChatGPTExportParser } from './chatgpt-export.parser';
import { ExtractionResult, ExtractedSignal, LMEFDimension } from './chatgpt-export.types';
import { ExtractionResultSchema } from '../schemas/extraction-intermediate.schema';

// Load fixtures
import sampleExport from './__fixtures__/chatgpt-export.sample.json';
import emptyExport from './__fixtures__/chatgpt-export.empty.json';
import malformedExport from './__fixtures__/chatgpt-export.malformed.json';

const TEST_USER_ID = 'test-user-123';

// Helper: find signals by dimension
function signalsByDimension(result: ExtractionResult, dimension: LMEFDimension): ExtractedSignal[] {
  return result.signals.filter((s) => s.dimension === dimension);
}

// Helper: find signals by sub_dimension
function signalsBySubDimension(result: ExtractionResult, subDimension: string): ExtractedSignal[] {
  return result.signals.filter((s) => s.sub_dimension === subDimension);
}

describe('ChatGPTExportParser', () => {
  let parser: ChatGPTExportParser;

  beforeEach(() => {
    parser = new ChatGPTExportParser(TEST_USER_ID);
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Constructor & Basic Instantiation
  // ─────────────────────────────────────────────────────────────────────────────

  describe('constructor', () => {
    it('should instantiate with a userId', () => {
      expect(parser).toBeInstanceOf(ChatGPTExportParser);
    });

    it('should accept any non-empty userId string', () => {
      const p = new ChatGPTExportParser('user-abc-456');
      expect(p).toBeDefined();
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Output Schema Validation
  // ─────────────────────────────────────────────────────────────────────────────

  describe('output schema conformance', () => {
    it('should return a result that passes Zod schema validation for sample export', () => {
      const result = parser.parse(sampleExport);
      const parsed = ExtractionResultSchema.safeParse(result);
      if (!parsed.success) {
        console.error('Zod validation errors:', JSON.stringify(parsed.error.issues, null, 2));
      }
      expect(parsed.success).toBe(true);
    });

    it('should return a result that passes Zod schema validation for empty export', () => {
      const result = parser.parse(emptyExport);
      const parsed = ExtractionResultSchema.safeParse(result);
      expect(parsed.success).toBe(true);
    });

    it('should always include schema_version "1.0"', () => {
      const result = parser.parse(sampleExport);
      expect(result.schema_version).toBe('1.0');
    });

    it('should always include source_type "chatgpt_export"', () => {
      const result = parser.parse(sampleExport);
      expect(result.source_type).toBe('chatgpt_export');
    });

    it('should include the user_id passed to constructor', () => {
      const result = parser.parse(sampleExport);
      expect(result.user_id).toBe(TEST_USER_ID);
    });

    it('should include a valid ISO 8601 extracted_at timestamp', () => {
      const result = parser.parse(sampleExport);
      expect(() => new Date(result.extracted_at)).not.toThrow();
      expect(new Date(result.extracted_at).toISOString()).toBe(result.extracted_at);
    });

    it('all signal_ids should be valid UUID v4 strings', () => {
      const result = parser.parse(sampleExport);
      const uuidV4Regex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      result.signals.forEach((signal) => {
        expect(signal.signal_id).toMatch(uuidV4Regex);
      });
    });

    it('all signal confidence values should be between 0 and 1', () => {
      const result = parser.parse(sampleExport);
      result.signals.forEach((signal) => {
        expect(signal.confidence).toBeGreaterThanOrEqual(0);
        expect(signal.confidence).toBeLessThanOrEqual(1);
      });
    });

    it('all signals should have at least one source reference', () => {
      const result = parser.parse(sampleExport);
      result.signals.forEach((signal) => {
        expect(signal.sources.length).toBeGreaterThanOrEqual(1);
      });
    });

    it('all source excerpts should not exceed 300 characters', () => {
      const result = parser.parse(sampleExport);
      result.signals.forEach((signal) => {
        signal.sources.forEach((source) => {
          expect(source.excerpt.length).toBeLessThanOrEqual(300);
        });
      });
    });

    it('signals_by_dimension counts should match actual signal counts', () => {
      const result = parser.parse(sampleExport);
      const dims: LMEFDimension[] = [
        'factual_profile',
        'reasoning_style',
        'communication_profile',
        'knowledge_graph',
        'emotional_fingerprint',
      ];
      dims.forEach((dim) => {
        const actual = result.signals.filter((s) => s.dimension === dim).length;
        expect(result.stats.signals_by_dimension[dim]).toBe(actual);
      });
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Stats
  // ─────────────────────────────────────────────────────────────────────────────

  describe('stats', () => {
    it('conversation_count should match the number of conversations in the export', () => {
      const result = parser.parse(sampleExport);
      expect(result.conversation_count).toBe((sampleExport as unknown[]).length);
    });

    it('conversations_processed should equal conversation_count when all succeed', () => {
      const result = parser.parse(sampleExport);
      expect(result.stats.conversations_processed).toBe(result.conversation_count);
    });

    it('message_count should be a positive integer for the sample export', () => {
      const result = parser.parse(sampleExport);
      expect(result.message_count).toBeGreaterThan(0);
      expect(Number.isInteger(result.message_count)).toBe(true);
    });

    it('user_messages + assistant_messages should be <= messages_processed', () => {
      const result = parser.parse(sampleExport);
      expect(result.stats.user_messages + result.stats.assistant_messages).toBeLessThanOrEqual(
        result.stats.messages_processed
      );
    });

    it('user_messages should be greater than 0 for sample export', () => {
      const result = parser.parse(sampleExport);
      expect(result.stats.user_messages).toBeGreaterThan(0);
    });

    it('assistant_messages should be greater than 0 for sample export', () => {
      const result = parser.parse(sampleExport);
      expect(result.stats.assistant_messages).toBeGreaterThan(0);
    });

    it('skipped_nodes should be a non-negative integer', () => {
      const result = parser.parse(sampleExport);
      expect(result.stats.skipped_nodes).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(result.stats.skipped_nodes)).toBe(true);
    });

    it('all dimension keys should be present in signals_by_dimension', () => {
      const result = parser.parse(sampleExport);
      const expectedDims: LMEFDimension[] = [
        'factual_profile',
        'reasoning_style',
        'communication_profile',
        'knowledge_graph',
        'emotional_fingerprint',
      ];
      expectedDims.forEach((dim) => {
        expect(result.stats.signals_by_dimension).toHaveProperty(dim);
      });
    });

    it('empty export should have zero counts', () => {
      const result = parser.parse(emptyExport);
      expect(result.conversation_count).toBe(0);
      expect(result.message_count).toBe(0);
      expect(result.stats.conversations_processed).toBe(0);
      expect(result.stats.messages_processed).toBe(0);
      expect(result.stats.user_messages).toBe(0);
      expect(result.stats.assistant_messages).toBe(0);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // LMEF Dimension: factual_profile
  // ─────────────────────────────────────────────────────────────────────────────

  describe('factual_profile extraction', () => {
    it('should extract at least one factual_profile signal from sample export', () => {
      const result = parser.parse(sampleExport);
      const signals = signalsByDimension(result, 'factual_profile');
      expect(signals.length).toBeGreaterThan(0);
    });

    it('should detect occupation from "I am a [occupation]" pattern', () => {
      const input = [
        {
          title: 'Test occupation',
          create_time: 1700000000,
          update_time: 1700000000,
          conversation_id: 'conv-occ-001',
          current_node: 'node-2',
          mapping: {
            'node-1': {
              id: 'node-1',
              message: null,
              parent: null,
              children: ['node-2'],
            },
            'node-2': {
              id: 'node-2',
              message: {
                id: 'msg-1',
                author: { role: 'user' },
                create_time: 1700000001,
                content: {
                  content_type: 'text',
                  parts: ['I am a software engineer working on distributed systems.'],
                },
                metadata: {},
              },
              parent: 'node-1',
              children: [],
            },
          },
        },
      ];

      const result = parser.parse(input);
      const occupationSignals = signalsBySubDimension(result, 'occupation');
      expect(occupationSignals.length).toBeGreaterThan(0);
      expect(occupationSignals[0].dimension).toBe('factual_profile');
      expect(occupationSignals[0].extraction_method).toBe('pattern_match');
    });

    it('should detect location from "I live in [location]" pattern', () => {
      const input = [
        {
          title: 'Test location',
          create_time: 1700000000,
          update_time: 1700000000,
          conversation_id: 'conv-loc-001',
          current_node: 'node-2',
          mapping: {
            'node-1': {
              id: 'node-1',
              message: null,
              parent: null,
              children: ['node-2'],
            },
            'node-2': {
              id: 'node-2',
              message: {
                id: 'msg-1',
                author: { role: 'user' },
                create_time: 1700000001,
                content: {
                  content_type: 'text',
                  parts: ['I live in San Francisco, California.'],
                },
                metadata: {},
              },
              parent: 'node-1',
              children: [],
            },
          },
        },
      ];

      const result = parser.parse(input);
      const locationSignals = signalsBySubDimension(result, 'location');
      expect(locationSignals.length).toBeGreaterThan(0);
      expect(locationSignals[0].dimension).toBe('factual_profile');
    });

    it('should detect name from "my name is [name]" pattern', () => {
      const input = [
        {
          title: 'Test name',
          create_time: 1700000000,
          update_time: 1700000000,
          conversation_id: 'conv-name-001',
          current_node: 'node-2',
          mapping: {
            'node-1': {
              id: 'node-1',
              message: null,
              parent: null,
              children: ['node-2'],
            },
            'node-2': {
              id: 'node-2',
              message: {
                id: 'msg-1',
                author: { role: 'user' },
                create_time: 1700000001,
                content: {
                  content_type: 'text',
                  parts: ['My name is Alex and I want to learn programming.'],
                },
                metadata: {},
              },
              parent: 'node-1',
              children: [],
            },
          },
        },
      ];

      const result = parser.parse(input);
      const nameSignals = signalsBySubDimension(result, 'name');
      expect(nameSignals.length).toBeGreaterThan(0);
    });

    it('should detect age_range from "I\'m [number] years old" pattern', () => {
      const input = [
        {
          title: 'Test age',
          create_time: 1700000000,
          update_time: 1700000000,
          conversation_id: 'conv-age-001',
          current_node: 'node-2',
          mapping: {
            'node-1': {
              id: 'node-1',
              message: null,
              parent: null,
              children: ['node-2'],
            },
            'node-2': {
              id: 'node-2',
              message: {
                id: 'msg-1',
                author: { role: 'user' },
                create_time: 1700000001,
                content: {
                  content_type: 'text',
                  parts: ["I'm 28 years old and just started my career."],
                },
                metadata: {},
              },
              parent: 'node-1',
              children: [],
            },
          },
        },
      ];

      const result = parser.parse(input);
      const ageSignals = signalsBySubDimension(result, 'age_range');
      expect(ageSignals.length).toBeGreaterThan(0);
    });

    it('should detect hobby from "I enjoy/love [hobby]" pattern', () => {
      const input = [
        {
          title: 'Test hobby',
          create_time: 1700000000,
          update_time: 1700000000,
          conversation_id: 'conv-hobby-001',
          current_node: 'node-2',
          mapping: {
            'node-1': {
              id: 'node-1',
              message: null,
              parent: null,
              children: ['node-2'],
            },
            'node-2': {
              id: 'node-2',
              message: {
                id: 'msg-1',
                author: { role: 'user' },
                create_time: 1700000001,
                content: {
                  content_type: 'text',
                  parts: ['I enjoy hiking and photography on weekends.'],
                },
                metadata: {},
              },
              parent: 'node-1',
              children: [],
            },
          },
        },
      ];

      const result = parser.parse(input);
      const hobbySignals = signalsBySubDimension(result, 'hobby');
      expect(hobbySignals.length).toBeGreaterThan(0);
    });

    it('should detect family_context from "my [family member]" pattern', () => {
      const input = [
        {
          title: 'Test family',
          create_time: 1700000000,
          update_time: 1700000000,
          conversation_id: 'conv-family-001',
          current_node: 'node-2',
          mapping: {
            'node-1': {
              id: 'node-1',
              message: null,
              parent: null,
              children: ['node-2'],
            },
            'node-2': {
              id: 'node-2',
              message: {
                id: 'msg-1',
                author: { role: 'user' },
                create_time: 1700000001,
                content: {
                  content_type: 'text',
                  parts: ['My daughter is starting school next year and I want to help her.'],
                },
                metadata: {},
              },
              parent: 'node-1',
              children: [],
            },
          },
        },
      ];

      const result = parser.parse(input);
      const familySignals = signalsBySubDimension(result, 'family_context');
      expect(familySignals.length).toBeGreaterThan(0);
    });

    it('should only extract factual_profile signals from user messages, not assistant', () => {
      const input = [
        {
          title: 'Test roles',
          create_time: 1700000000,
          update_time: 1700000000,
          conversation_id: 'conv-roles-001',
          current_node: 'node-3',
          mapping: {
            'node-1': {
              id: 'node-1',
              message: null,
              parent: null,
              children: ['node-2'],
            },
            'node-2': {
              id: 'node-2',
              message: {
                id: 'msg-1',
                author: { role: 'assistant' },
                create_time: 1700000001,
                content: {
                  content_type: 'text',
                  parts: ['I am a software engineer who can help you. I live in the cloud.'],
                },
                metadata: {},
              },
              parent: 'node-1',
              children: ['node-3'],
            },
            'node-3': {
              id: 'node-3',
              message: {
                id: 'msg-2',
                author: { role: 'user' },
                create_time: 1700000002,
                content: {
                  content_type: 'text',
                  parts: ['Can you help me with Python?'],
                },
                metadata: {},
              },
              parent: 'node-2',
              children: [],
            },
          },
        },
      ];

      const result = parser.parse(input);
      const factualSignals = signalsByDimension(result, 'factual_profile');
      factualSignals.forEach((signal) => {
        signal.sources.forEach((source) => {
          expect(source.author_role).toBe('user');
        });
      });
    });

    it('factual_profile signals should have extraction_method "pattern_match"', () => {
      const result = parser.parse(sampleExport);
      const factualSignals = signalsByDimension(result, 'factual_profile');
      if (factualSignals.length > 0) {
        factualSignals.forEach((signal) => {
          expect(signal.extraction_method).toBe('pattern_match');
        });
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // LMEF Dimension: reasoning_style
  // ─────────────────────────────────────────────────────────────────────────────

  describe('reasoning_style extraction', () => {
    it('should extract at least one reasoning_style signal from sample export', () => {
      const result = parser.parse(sampleExport);
      const signals = signalsByDimension(result, 'reasoning_style');
      expect(signals.length).toBeGreaterThan(0);
    });

    it('should detect prefers_step_by_step when user asks for step by step explanation', () => {
      const input = [
        {
          title: 'Step by step test',
          create_time: 1700000000,
          update_time: 1700000000,
          conversation_id: 'conv-sbs-001',
          current_node: 'node-2',
          mapping: {
            'node-1': {
              id: 'node-1',
              message: null,
              parent: null,
              children: ['node-2'],
            },
            'node-2': {
              id: 'node-2',
              message: {
                id: 'msg-1',
                author: { role: 'user' },
                create_time: 1700000001,
                content: {
                  content_type: 'text',
                  parts: ['Can you explain this step by step? I find it easier to follow.'],
                },
                metadata: {},
              },
              parent: 'node-1',
              children: [],
            },
          },
        },
      ];

      const result = parser.parse(input);
      const sbsSignals = signalsBySubDimension(result, 'prefers_step_by_step');
      expect(sbsSignals.length).toBeGreaterThan(0);
      expect(sbsSignals[0].dimension).toBe('reasoning_style');
    });

    it('should detect asks_for_examples when user requests examples', () => {
      const input = [
        {
          title: 'Examples test',
          create_time: 1700000000,
          update_time: 1700000000,
          conversation_id: 'conv-ex-001',
          current_node: 'node-2',
          mapping: {
            'node-1': {
              id: 'node-1',
              message: null,
              parent: null,
              children: ['node-2'],
            },
            'node-2': {
              id: 'node-2',
              message: {
                id: 'msg-1',
                author: { role: 'user' },
                create_time: 1700000001,
                content: {
                  content_type: 'text',
                  parts: ['Can you give me an example of how this works in practice?'],
                },
                metadata: {},
              },
              parent: 'node-1',
              children: [],
            },
          },
        },
      ];

      const result = parser.parse(input);
      const exampleSignals = signalsBySubDimension(result, 'asks_for_examples');
      expect(exampleSignals.length).toBeGreaterThan(0);
    });

    it('should measure question_complexity based on message content', () => {
      const result = parser.parse(sampleExport);
      const complexitySignals = signalsBySubDimension(result, 'question_complexity');
      expect(complexitySignals.length).toBeGreaterThan(0);
    });

    it('should detect uses_analogies when user uses comparison language', () => {
      const input = [
        {
          title: 'Analogies test',
          create_time: 1700000000,
          update_time: 1700000000,
          conversation_id: 'conv-ana-001',
          current_node: 'node-2',
          mapping: {
            'node-1': {
              id: 'node-1',
              message: null,
              parent: null,
              children: ['node-2'],
            },
            'node-2': {
              id: 'node-2',
              message: {
                id: 'msg-1',
                author: { role: 'user' },
                create_time: 1700000001,
                content: {
                  content_type: 'text',
                  parts: [
                    'It\'s like comparing apples to oranges. Can you explain it using an analogy?',
                  ],
                },
                metadata: {},
              },
              parent: 'node-1',
              children: [],
            },
          },
        },
      ];

      const result = parser.parse(input);
      const analogySignals = signalsBySubDimension(result, 'uses_analogies');
      expect(analogySignals.length).toBeGreaterThan(0);
    });

    it('reasoning_style signals should use keyword_detection or heuristic methods', () => {
      const result = parser.parse(sampleExport);
      const reasoningSignals = signalsByDimension(result, 'reasoning_style');
      if (reasoningSignals.length > 0) {
        reasoningSignals.forEach((signal) => {
          expect(['keyword_detection', 'heuristic', 'frequency_analysis']).toContain(
            signal.extraction_method
          );
        });
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // LMEF Dimension: communication_profile
  // ─────────────────────────────────────────────────────────────────────────────

  describe('communication_profile extraction', () => {
    it('should extract at least one communication_profile signal from sample export', () => {
      const result = parser.parse(sampleExport);
      const signals = signalsByDimension(result, 'communication_profile');
      expect(signals.length).toBeGreaterThan(0);
    });

    it('should measure vocabulary_richness', () => {
      const result = parser.parse(sampleExport);
      const vocabSignals = signalsBySubDimension(result, 'vocabulary_richness');
      expect(vocabSignals.length).toBeGreaterThan(0);
      const signal = vocabSignals[0];
      expect(typeof signal.value).toBe('number');
      expect(signal.value as number).toBeGreaterThanOrEqual(0);
      expect(signal.value as number).toBeLessThanOrEqual(1);
    });

    it('should detect formality_level', () => {
      const result = parser.parse(sampleExport);
      const formalitySignals = signalsBySubDimension(result, 'formality_level');
      expect(formalitySignals.length).toBeGreaterThan(0);
    });

    it('should measure average_message_length', () => {
      const result = parser.parse(sampleExport);
      const lengthSignals = signalsBySubDimension(result, 'average_message_length');
      expect(lengthSignals.length).toBeGreaterThan(0);
      const signal = lengthSignals[0];
      expect(typeof signal.value).toBe('number');
      expect(signal.value as number).toBeGreaterThan(0);
    });

    it('should detect preferred_response_style', () => {
      const result = parser.parse(sampleExport);
      const styleSignals = signalsBySubDimension(result, 'preferred_response_style');
      expect(styleSignals.length).toBeGreaterThan(0);
    });

    it('communication_profile signals should use frequency_analysis or heuristic methods', () => {
      const result = parser.parse(sampleExport);
      const commSignals = signalsByDimension(result, 'communication_profile');
      if (commSignals.length > 0) {
        commSignals.forEach((signal) => {
          expect(['frequency_analysis', 'heuristic', 'keyword_detection']).toContain(
            signal.extraction_method
          );
        });
      }
    });

    it('vocabulary_richness should be between 0 and 1', () => {
      const input = [
        {
          title: 'Vocab test',
          create_time: 1700000000,
          update_time: 1700000000,
          conversation_id: 'conv-vocab-001',
          current_node: 'node-2',
          mapping: {
            'node-1': {
              id: 'node-1',
              message: null,
              parent: null,
              children: ['node-2'],
            },
            'node-2': {
              id: 'node-2',
              message: {
                id: 'msg-1',
                author: { role: 'user' },
                create_time: 1700000001,
                content: {
                  content_type: 'text',
                  parts: [
                    'The epistemological implications of quantum mechanics are fundamentally profound and significantly impact our understanding of reality.',
                  ],
                },
                metadata: {},
              },
              parent: 'node-1',
              children: [],
            },
          },
        },
      ];

      const result = parser.parse(input);
      const vocabSignals = signalsBySubDimension(result, 'vocabulary_richness');
      if (vocabSignals.length > 0) {
        expect(vocabSignals[0].value as number).toBeGreaterThan(0);
        expect(vocabSignals[0].value as number).toBeLessThanOrEqual(1);
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // LMEF Dimension: knowledge_graph
  // ─────────────────────────────────────────────────────────────────────────────

  describe('knowledge_graph extraction', () => {
    it('should extract at least one knowledge_graph signal from sample export', () => {
      const result = parser.parse(sampleExport);
      const signals = signalsByDimension(result, 'knowledge_graph');
      expect(signals.length).toBeGreaterThan(0);
    });

    it('should detect topic_affinity from conversation topics', () => {
      const result = parser.parse(sampleExport);
      const topicSignals = signalsBySubDimension(result, 'topic_affinity');
      expect(topicSignals.length).toBeGreaterThan(0);
    });

    it('should detect domain_expertise signals', () => {
      const result = parser.parse(sampleExport);
      const expertiseSignals = signalsBySubDimension(result, 'domain_expertise');
      expect(expertiseSignals.length).toBeGreaterThan(0);
    });

    it('topic_affinity signal value should be an array of strings', () => {
      const result = parser.parse(sampleExport);
      const topicSignals = signalsBySubDimension(result, 'topic_affinity');
      if (topicSignals.length > 0) {
        expect(Array.isArray(topicSignals[0].value)).toBe(true);
        (topicSignals[0].value as string[]).forEach((topic) => {
          expect(typeof topic).toBe('string');
        });
      }
    });

    it('should detect technical topics from technical conversations', () => {
      const input = [
        {
          title: 'Python programming help',
          create_time: 1700000000,
          update_time: 1700000000,
          conversation_id: 'conv-tech-001',
          current_node: 'node-2',
          mapping: {
            'node-1': {
              id: 'node-1',
              message: null,
              parent: null,
              children: ['node-2'],
            },
            'node-2': {
              id: 'node-2',
              message: {
                id: 'msg-1',
                author: { role: 'user' },
                create_time: 1700000001,
                content: {
                  content_type: 'text',
                  parts: [
                    'How do I implement a binary search tree in Python? I need to understand recursion.',
                  ],
                },
                metadata: {},
              },
              parent: 'node-1',
              children: [],
            },
          },
        },
      ];

      const result = parser.parse(input);
      const knowledgeSignals = signalsByDimension(result, 'knowledge_graph');
      expect(knowledgeSignals.length).toBeGreaterThan(0);
    });

    it('knowledge_graph signals should use frequency_analysis or keyword_detection', () => {
      const result = parser.parse(sampleExport);
      const kgSignals = signalsByDimension(result, 'knowledge_graph');
      if (kgSignals.length > 0) {
        kgSignals.forEach((signal) => {
          expect(['frequency_analysis', 'keyword_detection', 'heuristic']).toContain(
            signal.extraction_method
          );
        });
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // LMEF Dimension: emotional_fingerprint
  // ─────────────────────────────────────────────────────────────────────────────

  describe('emotional_fingerprint extraction', () => {
    it('should extract at least one emotional_fingerprint signal from sample export', () => {
      const result = parser.parse(sampleExport);
      const signals = signalsByDimension(result, 'emotional_fingerprint');
      expect(signals.length).toBeGreaterThan(0);
    });

    it('should detect frustration signals from frustrated messages', () => {
      const input = [
        {
          title: 'Frustration test',
          create_time: 1700000000,
          update_time: 1700000000,
          conversation_id: 'conv-frust-001',
          current_node: 'node-2',
          mapping: {
            'node-1': {
              id: 'node-1',
              message: null,
              parent: null,
              children: ['node-2'],
            },
            'node-2': {
              id: 'node-2',
              message: {
                id: 'msg-1',
                author: { role: 'user' },
                create_time: 1700000001,
                content: {
                  content_type: 'text',
                  parts: [
                    "This is so frustrating! I've tried everything and nothing works. I'm so confused and annoyed.",
                  ],
                },
                metadata: {},
              },
              parent: 'node-1',
              children: [],
            },
          },
        },
      ];

      const result = parser.parse(input);
      const emotionalSignals = signalsByDimension(result, 'emotional_fingerprint');
      expect(emotionalSignals.length).toBeGreaterThan(0);

      // Should detect some form of negative sentiment or frustration
      const frustrationOrSentiment = emotionalSignals.filter(
        (s) =>
          s.sub_dimension === 'frustration_indicators' ||
          s.sub_dimension === 'sentiment_tendency' ||
          s.sub_dimension === 'emotional_tone'
      );
      expect(frustrationOrSentiment.length).toBeGreaterThan(0);
    });

    it('should detect enthusiasm signals from enthusiastic messages', () => {
      const input = [
        {
          title: 'Enthusiasm test',
          create_time: 1700000000,
          update_time: 1700000000,
          conversation_id: 'conv-enthu-001',
          current_node: 'node-2',
          mapping: {
            'node-1': {
              id: 'node-1',
              message: null,
              parent: null,
              children: ['node-2'],
            },
            'node-2': {
              id: 'node-2',
              message: {
                id: 'msg-1',
                author: { role: 'user' },
                create_time: 1700000001,
                content: {
                  content_type: 'text',
                  parts: [
                    "This is amazing! I love learning about this topic. It's so exciting and wonderful!",
                  ],
                },
                metadata: {},
              },
              parent: 'node-1',
              children: [],
            },
          },
        },
      ];

      const result = parser.parse(input);
      const emotionalSignals = signalsByDimension(result, 'emotional_fingerprint');
      expect(emotionalSignals.length).toBeGreaterThan(0);
    });

    it('should detect sentiment_tendency as positive, negative, or neutral', () => {
      const result = parser.parse(sampleExport);
      const sentimentSignals = signalsBySubDimension(result, 'sentiment_tendency');
      if (sentimentSignals.length > 0) {
        sentimentSignals.forEach((signal) => {
          if (typeof signal.value === 'string') {
            expect(['positive', 'negative', 'neutral', 'mixed']).toContain(signal.value);
          }
        });
      }
    });

    it('emotional_fingerprint signals should use keyword_detection or heuristic', () => {
      const result = parser.parse(sampleExport);
      const emotionalSignals = signalsByDimension(result, 'emotional_fingerprint');
      if (emotionalSignals.length > 0) {
        emotionalSignals.forEach((signal) => {
          expect(['keyword_detection', 'heuristic', 'pattern_match']).toContain(
            signal.extraction_method
          );
        });
      }
    });

    it('emotional signals should have raw_evidence containing relevant text', () => {
      const result = parser.parse(sampleExport);
      const emotionalSignals = signalsByDimension(result, 'emotional_fingerprint');
      if (emotionalSignals.length > 0) {
        emotionalSignals.forEach((signal) => {
          expect(Array.isArray(signal.raw_evidence)).toBe(true);
        });
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Input Handling: String vs Object Input
  // ─────────────────────────────────────────────────────────────────────────────

  describe('input handling', () => {
    it('should accept a JSON string as input', () => {
      const jsonString = JSON.stringify(sampleExport);
      const result = parser.parse(jsonString);
      expect(result.schema_version).toBe('1.0');
      expect(result.conversation_count).toBeGreaterThan(0);
    });

    it('should accept a parsed array as input', () => {
      const result = parser.parse(sampleExport);
      expect(result.schema_version).toBe('1.0');
    });

    it('should produce same results for string and object input of same data', () => {
      const jsonString = JSON.stringify(sampleExport);
      const resultFromString = parser.parse(jsonString);
      const resultFromObject = parser.parse(sampleExport);

      expect(resultFromString.conversation_count).toBe(resultFromObject.conversation_count);
      expect(resultFromString.message_count).toBe(resultFromObject.message_count);
      expect(resultFromString.stats.user_messages).toBe(resultFromObject.stats.user_messages);
    });

    it('should handle empty array input', () => {
      const result = parser.parse([]);
      expect(result.conversation_count).toBe(0);
      expect(result.message_count).toBe(0);
      expect(result.signals).toHaveLength(0);
      expect(result.extraction_errors).toHaveLength(0);
    });

    it('should handle empty JSON string "[]"', () => {
      const result = parser.parse('[]');
      expect(result.conversation_count).toBe(0);
      expect(result.signals).toHaveLength(0);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Error Handling
  // ─────────────────────────────────────────────────────────────────────────────

  describe('error handling', () => {
    it('should never throw — errors captured in extraction_errors', () => {
      expect(() => parser.parse(malformedExport)).not.toThrow();
    });

    it('should return a valid ExtractionResult even for malformed input', () => {
      const result = parser.parse(malformedExport);
      expect(result.schema_version).toBe('1.0');
      expect(result.source_type).toBe('chatgpt_export');
      expect(Array.isArray(result.signals)).toBe(true);
      expect(Array.isArray(result.extraction_errors)).toBe(true);
    });

    it('should capture parse errors in extraction_errors for invalid JSON string', () => {
      const result = parser.parse('{ invalid json {{{{');
      expect(result.extraction_errors.length).toBeGreaterThan(0);
      expect(result.extraction_errors[0].error_type).toBe('parse_error');
    });

    it('should capture errors for non-array JSON input', () => {
      const result = parser.parse('{"not": "an array"}');
      expect(result.extraction_errors.length).toBeGreaterThan(0);
    });

    it('should handle null input gracefully', () => {
      expect(() => parser.parse(null)).not.toThrow();
      const result = parser.parse(null);
      expect(result.extraction_errors.length).toBeGreaterThan(0);
    });

    it('should handle undefined input gracefully', () => {
      expect(() => parser.parse(undefined)).not.toThrow();
      const result = parser.parse(undefined);
      expect(result.extraction_errors.length).toBeGreaterThan(0);
    });

    it('should handle a conversation with empty mapping gracefully', () => {
      const input = [
        {
          title: 'Empty mapping',
          create_time: 1700000000,
          update_time: 1700000000,
          conversation_id: 'conv-empty-001',
          current_node: '',
          mapping: {},
        },
      ];
      expect(() => parser.parse(input)).not.toThrow();
      const result = parser.parse(input);
      expect(result.conversation_count).toBe(1);
    });

    it('should handle messages with null content gracefully', () => {
      const input = [
        {
          title: 'Null content test',
          create_time: 1700000000,
          update_time: 1700000000,
          conversation_id: 'conv-null-001',
          current_node: 'node-2',
          mapping: {
            'node-1': {
              id: 'node-1',
              message: null,
              parent: null,
              children: ['node-2'],
            },
            'node-2': {
              id: 'node-2',
              message: {
                id: 'msg-1',
                author: { role: 'user' },
                create_time: 1700000001,
                content: null,
                metadata: {},
              },
              parent: 'node-1',
              children: [],
            },
          },
        },
      ];
      expect(() => parser.parse(input)).not.toThrow();
    });

    it('should handle messages with empty parts array gracefully', () => {
      const input = [
        {
          title: 'Empty parts test',
          create_time: 1700000000,
          update_time: 1700000000,
          conversation_id: 'conv-emptyparts-001',
          current_node: 'node-2',
          mapping: {
            'node-1': {
              id: 'node-1',
              message: null,
              parent: null,
              children: ['node-2'],
            },
            'node-2': {
              id: 'node-2',
              message: {
                id: 'msg-1',
                author: { role: 'user' },
                create_time: 1700000001,
                content: {
                  content_type: 'text',
                  parts: [],
                },
                metadata: {},
              },
              parent: 'node-1',
              children: [],
            },
          },
        },
      ];
      expect(() => parser.parse(input)).not.toThrow();
    });

    it('should handle messages with non-string parts gracefully', () => {
      const input = [
        {
          title: 'Object parts test',
          create_time: 1700000000,
          update_time: 1700000000,
          conversation_id: 'conv-objparts-001',
          current_node: 'node-2',
          mapping: {
            'node-1': {
              id: 'node-1',
              message: null,
              parent: null,
              children: ['node-2'],
            },
            'node-2': {
              id: 'node-2',
              message: {
                id: 'msg-1',
                author: { role: 'user' },
                create_time: 1700000001,
                content: {
                  content_type: 'multimodal_text',
                  parts: [{ type: 'image_asset_pointer', asset_pointer: 'some-pointer' }, 'text'],
                },
                metadata: {},
              },
              parent: 'node-1',
              children: [],
            },
          },
        },
      ];
      expect(() => parser.parse(input)).not.toThrow();
    });

    it('should handle conversation with missing conversation_id gracefully', () => {
      const input = [
        {
          title: 'Missing ID test',
          create_time: 1700000000,
          update_time: 1700000000,
          // conversation_id missing intentionally
          current_node: 'node-1',
          mapping: {
            'node-1': {
              id: 'node-1',
              message: {
                id: 'msg-1',
                author: { role: 'user' },
                create_time: 1700000001,
                content: {
                  content_type: 'text',
                  parts: ['Hello there.'],
                },
                metadata: {},
              },
              parent: null,
              children: [],
            },
          },
        },
      ];
      expect(() => parser.parse(input)).not.toThrow();
    });

    it('should handle malformed fixture without throwing', () => {
      expect(() => parser.parse(malformedExport)).not.toThrow();
      const result = parser.parse(malformedExport);
      expect(result.schema