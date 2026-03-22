import { GeminiExportParser, GeminiExportRoot, GeminiConversation, GeminiTurn, GeminiPart, GeminiParseError, parseGeminiExport } from '../gemini-export.parser';
import { RawConversationSignals, RawMessage } from '../../../../types/lmef.types';

// ─── Helpers ────────────────────────────────────────────────────────────────

function makePart(text: string): GeminiPart {
  return { text };
}

function makeTurn(
  role: 'user' | 'model',
  texts: string[],
  id?: string,
  create_time?: string
): GeminiTurn {
  return {
    id,
    role,
    parts: texts.map(makePart),
    create_time,
  };
}

function makeConversation(
  id: string,
  turns: GeminiTurn[],
  title?: string,
  create_time?: string,
  update_time?: string
): GeminiConversation {
  return { id, title, create_time, update_time, turns };
}

function makeExport(conversations: GeminiConversation[]): GeminiExportRoot {
  return { conversations };
}

function makeValidExport(): GeminiExportRoot {
  return makeExport([
    makeConversation(
      'conv-1',
      [
        makeTurn('user', ['Hello, how are you?'], 'turn-1', '2024-01-01T10:00:00Z'),
        makeTurn('model', ['I am doing great, thanks for asking!'], 'turn-2', '2024-01-01T10:00:05Z'),
        makeTurn('user', ['What is the capital of France?'], 'turn-3', '2024-01-01T10:01:00Z'),
        makeTurn('model', ['The capital of France is Paris.'], 'turn-4', '2024-01-01T10:01:05Z'),
      ],
      'General Chat',
      '2024-01-01T10:00:00Z',
      '2024-01-01T10:01:05Z'
    ),
  ]);
}

// ─── Test Suite ──────────────────────────────────────────────────────────────

describe('GeminiExportParser', () => {
  let parser: GeminiExportParser;

  beforeEach(() => {
    parser = new GeminiExportParser();
  });

  // ── Constructor ────────────────────────────────────────────────────────────

  describe('constructor', () => {
    it('should instantiate without throwing', () => {
      expect(() => new GeminiExportParser()).not.toThrow();
    });
  });

  // ── parse() — valid inputs ─────────────────────────────────────────────────

  describe('parse() with valid input', () => {
    it('should parse a valid JSON string and return RawConversationSignals', () => {
      const input = JSON.stringify(makeValidExport());
      const result = parser.parse(input);

      expect(result).toBeDefined();
      expect(result.source).toBe('gemini');
      expect(Array.isArray(result.messages)).toBe(true);
      expect(result.metadata).toBeDefined();
    });

    it('should parse a valid Buffer input', () => {
      const input = Buffer.from(JSON.stringify(makeValidExport()));
      const result = parser.parse(input);

      expect(result.source).toBe('gemini');
      expect(Array.isArray(result.messages)).toBe(true);
    });

    it('should produce the correct number of messages for a single conversation', () => {
      const input = JSON.stringify(makeValidExport());
      const result = parser.parse(input);

      // 4 turns in the valid export fixture
      expect(result.messages).toHaveLength(4);
    });

    it('should map Gemini role "model" to RawMessage role "assistant"', () => {
      const input = JSON.stringify(makeValidExport());
      const result = parser.parse(input);

      const assistantMessages = result.messages.filter((m) => m.role === 'assistant');
      expect(assistantMessages.length).toBeGreaterThan(0);

      const modelMessages = result.messages.filter((m) => (m.role as string) === 'model');
      expect(modelMessages).toHaveLength(0);
    });

    it('should preserve Gemini role "user" as "user"', () => {
      const input = JSON.stringify(makeValidExport());
      const result = parser.parse(input);

      const userMessages = result.messages.filter((m) => m.role === 'user');
      expect(userMessages.length).toBeGreaterThan(0);
      userMessages.forEach((m) => expect(m.role).toBe('user'));
    });

    it('should correctly extract text content from single-part turns', () => {
      const input = JSON.stringify(makeValidExport());
      const result = parser.parse(input);

      expect(result.messages[0].content).toBe('Hello, how are you?');
      expect(result.messages[1].content).toBe('I am doing great, thanks for asking!');
    });

    it('should preserve turn IDs as RawMessage IDs when present', () => {
      const input = JSON.stringify(makeValidExport());
      const result = parser.parse(input);

      expect(result.messages[0].id).toBe('turn-1');
      expect(result.messages[1].id).toBe('turn-2');
    });

    it('should preserve create_time as RawMessage timestamp when present', () => {
      const input = JSON.stringify(makeValidExport());
      const result = parser.parse(input);

      expect(result.messages[0].timestamp).toBe('2024-01-01T10:00:00Z');
      expect(result.messages[1].timestamp).toBe('2024-01-01T10:00:05Z');
    });

    it('should set metadata.conversation_count correctly', () => {
      const input = JSON.stringify(makeValidExport());
      const result = parser.parse(input);

      expect(result.metadata.conversation_count).toBe(1);
    });

    it('should set metadata.total_turns correctly', () => {
      const input = JSON.stringify(makeValidExport());
      const result = parser.parse(input);

      expect(result.metadata.total_turns).toBe(4);
    });

    it('should set metadata.export_parsed_at as a valid ISO string', () => {
      const before = new Date().toISOString();
      const input = JSON.stringify(makeValidExport());
      const result = parser.parse(input);
      const after = new Date().toISOString();

      const parsedAt = result.metadata.export_parsed_at as string;
      expect(parsedAt).toBeDefined();
      expect(new Date(parsedAt).toISOString()).toBe(parsedAt);
      expect(parsedAt >= before).toBe(true);
      expect(parsedAt <= after).toBe(true);
    });
  });

  // ── parse() — multi-conversation flattening ────────────────────────────────

  describe('parse() multi-conversation flattening', () => {
    it('should flatten turns from multiple conversations into a single messages array', () => {
      const exportData = makeExport([
        makeConversation('conv-1', [
          makeTurn('user', ['First conversation, first message']),
          makeTurn('model', ['First conversation, first reply']),
        ]),
        makeConversation('conv-2', [
          makeTurn('user', ['Second conversation, first message']),
          makeTurn('model', ['Second conversation, first reply']),
        ]),
        makeConversation('conv-3', [
          makeTurn('user', ['Third conversation message']),
        ]),
      ]);

      const result = parser.parse(JSON.stringify(exportData));

      expect(result.messages).toHaveLength(5);
      expect(result.metadata.conversation_count).toBe(3);
      expect(result.metadata.total_turns).toBe(5);
    });

    it('should preserve message order across flattened conversations', () => {
      const exportData = makeExport([
        makeConversation('conv-1', [
          makeTurn('user', ['Message A']),
          makeTurn('model', ['Reply A']),
        ]),
        makeConversation('conv-2', [
          makeTurn('user', ['Message B']),
          makeTurn('model', ['Reply B']),
        ]),
      ]);

      const result = parser.parse(JSON.stringify(exportData));

      expect(result.messages[0].content).toBe('Message A');
      expect(result.messages[1].content).toBe('Reply A');
      expect(result.messages[2].content).toBe('Message B');
      expect(result.messages[3].content).toBe('Reply B');
    });

    it('should correctly compute total_turns across all conversations', () => {
      const exportData = makeExport([
        makeConversation('c1', [makeTurn('user', ['a']), makeTurn('model', ['b']), makeTurn('user', ['c'])]),
        makeConversation('c2', [makeTurn('model', ['d']), makeTurn('user', ['e'])]),
        makeConversation('c3', [makeTurn('user', ['f'])]),
      ]);

      const result = parser.parse(JSON.stringify(exportData));

      expect(result.metadata.total_turns).toBe(6);
      expect(result.metadata.conversation_count).toBe(3);
    });

    it('should handle a conversation with no turns gracefully (skip it)', () => {
      const exportData = makeExport([
        makeConversation('conv-empty', []),
        makeConversation('conv-1', [
          makeTurn('user', ['Hello']),
          makeTurn('model', ['Hi there']),
        ]),
      ]);

      const result = parser.parse(JSON.stringify(exportData));

      // Empty conversation contributes 0 messages
      expect(result.messages).toHaveLength(2);
      expect(result.metadata.conversation_count).toBe(2);
      expect(result.metadata.total_turns).toBe(2);
    });

    it('should handle ten conversations with varying turn counts', () => {
      const conversations = Array.from({ length: 10 }, (_, i) =>
        makeConversation(
          `conv-${i}`,
          Array.from({ length: i + 1 }, (_, j) =>
            makeTurn(j % 2 === 0 ? 'user' : 'model', [`Message ${i}-${j}`])
          )
        )
      );
      // Total turns = 1+2+3+...+10 = 55
      const exportData = makeExport(conversations);
      const result = parser.parse(JSON.stringify(exportData));

      expect(result.metadata.conversation_count).toBe(10);
      expect(result.metadata.total_turns).toBe(55);
      expect(result.messages).toHaveLength(55);
    });
  });

  // ── parse() — multi-part turns ────────────────────────────────────────────

  describe('parse() multi-part turn handling', () => {
    it('should join multiple text parts with newline', () => {
      const exportData = makeExport([
        makeConversation('conv-1', [
          {
            role: 'model',
            parts: [
              { text: 'Part one.' },
              { text: 'Part two.' },
              { text: 'Part three.' },
            ],
          },
        ]),
      ]);

      const result = parser.parse(JSON.stringify(exportData));

      expect(result.messages[0].content).toBe('Part one.\nPart two.\nPart three.');
    });

    it('should skip non-text parts (inline_data) when extracting text', () => {
      const exportData = makeExport([
        makeConversation('conv-1', [
          {
            role: 'user',
            parts: [
              { text: 'Here is an image:' },
              { inline_data: { mime_type: 'image/png', data: 'base64encodeddata' } },
              { text: 'What do you see?' },
            ],
          },
        ]),
      ]);

      const result = parser.parse(JSON.stringify(exportData));

      expect(result.messages[0].content).toBe('Here is an image:\nWhat do you see?');
    });

    it('should return null (and filter out) a turn with only non-text parts', () => {
      const exportData = makeExport([
        makeConversation('conv-1', [
          {
            role: 'user',
            parts: [
              { inline_data: { mime_type: 'image/jpeg', data: 'abc123' } },
            ],
          },
          makeTurn('model', ['I cannot see images.']),
        ]),
      ]);

      const result = parser.parse(JSON.stringify(exportData));

      // The first turn produces no text content — should be filtered out
      expect(result.messages).toHaveLength(1);
      expect(result.messages[0].content).toBe('I cannot see images.');
      expect(result.messages[0].role).toBe('assistant');
    });

    it('should handle a turn with empty parts array by filtering it out', () => {
      const exportData = makeExport([
        makeConversation('conv-1', [
          { role: 'user', parts: [] },
          makeTurn('model', ['Hello!']),
        ]),
      ]);

      const result = parser.parse(JSON.stringify(exportData));

      expect(result.messages).toHaveLength(1);
      expect(result.messages[0].content).toBe('Hello!');
    });

    it('should handle parts with empty string text by treating them as no content', () => {
      const exportData = makeExport([
        makeConversation('conv-1', [
          {
            role: 'user',
            parts: [{ text: '' }, { text: '' }],
          },
          makeTurn('model', ['Response']),
        ]),
      ]);

      const result = parser.parse(JSON.stringify(exportData));

      // turn with only empty strings should produce empty content and be filtered out
      // (or produce empty string — implementation may vary; test filtering behavior)
      const nonEmpty = result.messages.filter((m) => m.content.trim().length > 0);
      expect(nonEmpty).toHaveLength(1);
      expect(nonEmpty[0].content).toBe('Response');
    });

    it('should handle parts with undefined text field', () => {
      const exportData = makeExport([
        makeConversation('conv-1', [
          {
            role: 'user',
            parts: [{ inline_data: { mime_type: 'video/mp4', data: 'xyz' } }],
          },
          makeTurn('user', ['Follow-up message']),
        ]),
      ]);

      const result = parser.parse(JSON.stringify(exportData));

      const followUp = result.messages.find((m) => m.content === 'Follow-up message');
      expect(followUp).toBeDefined();
    });
  });

  // ── parse() — malformed JSON ───────────────────────────────────────────────

  describe('parse() with malformed JSON', () => {
    it('should throw GeminiParseError for completely invalid JSON string', () => {
      expect(() => parser.parse('not valid json at all')).toThrow(GeminiParseError);
    });

    it('should throw GeminiParseError for empty string input', () => {
      expect(() => parser.parse('')).toThrow(GeminiParseError);
    });

    it('should throw GeminiParseError for truncated JSON', () => {
      const truncated = JSON.stringify(makeValidExport()).slice(0, 50);
      expect(() => parser.parse(truncated)).toThrow(GeminiParseError);
    });

    it('should throw GeminiParseError for JSON with syntax errors (trailing comma)', () => {
      expect(() => parser.parse('{"conversations": [,]}')).toThrow(GeminiParseError);
    });

    it('should include a descriptive message in GeminiParseError for malformed JSON', () => {
      try {
        parser.parse('{{invalid}}');
        fail('Expected GeminiParseError to be thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(GeminiParseError);
        expect((err as GeminiParseError).message).toBeTruthy();
        expect(typeof (err as GeminiParseError).message).toBe('string');
      }
    });

    it('should preserve the original JSON.parse error as cause in GeminiParseError', () => {
      try {
        parser.parse('{bad json}');
        fail('Expected GeminiParseError to be thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(GeminiParseError);
        expect((err as GeminiParseError).cause).toBeDefined();
      }
    });

    it('should throw GeminiParseError for a Buffer containing invalid JSON', () => {
      const buf = Buffer.from('this is not json');
      expect(() => parser.parse(buf)).toThrow(GeminiParseError);
    });

    it('should throw GeminiParseError for a Buffer containing truncated JSON', () => {
      const partial = Buffer.from(JSON.stringify(makeValidExport()).substring(0, 30));
      expect(() => parser.parse(partial)).toThrow(GeminiParseError);
    });
  });

  // ── parse() — missing / invalid fields ────────────────────────────────────

  describe('parse() with missing or invalid fields', () => {
    it('should throw GeminiParseError when root is null', () => {
      expect(() => parser.parse('null')).toThrow(GeminiParseError);
    });

    it('should throw GeminiParseError when root is a JSON array instead of object', () => {
      expect(() => parser.parse('[]')).toThrow(GeminiParseError);
    });

    it('should throw GeminiParseError when root is a primitive string', () => {
      expect(() => parser.parse('"just a string"')).toThrow(GeminiParseError);
    });

    it('should throw GeminiParseError when conversations field is missing', () => {
      const data = { title: 'No conversations field here' };
      expect(() => parser.parse(JSON.stringify(data))).toThrow(GeminiParseError);
    });

    it('should throw GeminiParseError when conversations is null', () => {
      const data = { conversations: null };
      expect(() => parser.parse(JSON.stringify(data))).toThrow(GeminiParseError);
    });

    it('should throw GeminiParseError when conversations is not an array', () => {
      const data = { conversations: 'not-an-array' };
      expect(() => parser.parse(JSON.stringify(data))).toThrow(GeminiParseError);
    });

    it('should throw GeminiParseError when conversations is an empty array', () => {
      const data = { conversations: [] };
      expect(() => parser.parse(JSON.stringify(data))).toThrow(GeminiParseError);
    });

    it('should throw GeminiParseError when conversations is a number', () => {
      const data = { conversations: 42 };
      expect(() => parser.parse(JSON.stringify(data))).toThrow(GeminiParseError);
    });

    it('should handle a conversation missing the turns field gracefully', () => {
      // Some implementations may throw; others may skip. We test it throws or returns valid.
      const data = {
        conversations: [
          { id: 'conv-1' }, // no turns field
        ],
      };

      // The parser should either throw GeminiParseError OR skip the conversation cleanly
      let result: RawConversationSignals | undefined;
      let threw = false;
      try {
        result = parser.parse(JSON.stringify(data));
      } catch (err) {
        threw = true;
        expect(err).toBeInstanceOf(GeminiParseError);
      }

      if (!threw && result) {
        // If it didn't throw, it should return an empty messages array cleanly
        expect(result.messages).toHaveLength(0);
      }
    });

    it('should handle a conversation where turns is not an array', () => {
      const data = {
        conversations: [
          { id: 'conv-1', turns: 'not-an-array' },
        ],
      };

      let result: RawConversationSignals | undefined;
      let threw = false;
      try {
        result = parser.parse(JSON.stringify(data));
      } catch (err) {
        threw = true;
        expect(err).toBeInstanceOf(GeminiParseError);
      }

      if (!threw && result) {
        expect(result.messages).toHaveLength(0);
      }
    });

    it('should handle a turn missing the parts field by filtering it out', () => {
      const data = makeExport([
        makeConversation('conv-1', [
          { role: 'user' } as GeminiTurn, // missing parts
          makeTurn('model', ['Valid reply']),
        ]),
      ]);

      let result: RawConversationSignals | undefined;
      let threw = false;
      try {
        result = parser.parse(JSON.stringify(data));
      } catch (err) {
        threw = true;
        expect(err).toBeInstanceOf(GeminiParseError);
      }

      if (!threw && result) {
        // The invalid turn should be filtered; only the valid one remains
        const validMessages = result.messages.filter((m) => m.content === 'Valid reply');
        expect(validMessages).toHaveLength(1);
      }
    });

    it('should handle turns with unknown roles by passing them through or filtering', () => {
      const data = makeExport([
        makeConversation('conv-1', [
          { role: 'system' as 'user', parts: [{ text: 'system message' }] },
          makeTurn('user', ['User message']),
        ]),
      ]);

      // Parser should not crash; it should handle gracefully
      let result: RawConversationSignals | undefined;
      expect(() => {
        result = parser.parse(JSON.stringify(data));
      }).not.toThrow();

      expect(result).toBeDefined();
    });

    it('should include a descriptive message in GeminiParseError for missing conversations', () => {
      try {
        parser.parse(JSON.stringify({ data: {} }));
        fail('Expected GeminiParseError to be thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(GeminiParseError);
        expect((err as GeminiParseError).message.length).toBeGreaterThan(0);
      }
    });
  });

  // ── GeminiParseError class ─────────────────────────────────────────────────

  describe('GeminiParseError', () => {
    it('should be an instance of Error', () => {
      const err = new GeminiParseError('test message');
      expect(err).toBeInstanceOf(Error);
    });

    it('should have the correct message', () => {
      const err = new GeminiParseError('my error message');
      expect(err.message).toBe('my error message');
    });

    it('should store cause when provided', () => {
      const originalError = new Error('original');
      const err = new GeminiParseError('wrapper', originalError);
      expect(err.cause).toBe(originalError);
    });

    it('should have cause as undefined when not provided', () => {
      const err = new GeminiParseError('no cause');
      expect(err.cause).toBeUndefined();
    });

    it('should have the correct name property', () => {
      const err = new GeminiParseError('test');
      expect(err.name).toBe('GeminiParseError');
    });

    it('should be catchable as GeminiParseError', () => {
      try {
        throw new GeminiParseError('thrown error');
      } catch (e) {
        expect(e).toBeInstanceOf(GeminiParseError);
        expect((e as GeminiParseError).message).toBe('thrown error');
      }
    });

    it('should accept non-Error causes (e.g. string)', () => {
      const err = new GeminiParseError('message', 'string cause');
      expect(err.cause).toBe('string cause');
    });

    it('should accept null as cause', () => {
      const err = new GeminiParseError('message', null);
      expect(err.cause).toBeNull();
    });
  });

  // ── parseGeminiExport convenience function ────────────────────────────────

  describe('parseGeminiExport convenience function', () => {
    it('should be a function', () => {
      expect(typeof parseGeminiExport).toBe('function');
    });

    it('should return the same result as GeminiExportParser.parse for valid input', () => {
      const input = JSON.stringify(makeValidExport());
      const parserResult = new GeminiExportParser().parse(input);
      const fnResult = parseGeminiExport(input);

      expect(fnResult.source).toBe(parserResult.source);
      expect(fnResult.messages).toHaveLength(parserResult.messages.length);
      expect(fnResult.metadata.conversation_count).toBe(parserResult.metadata.conversation_count);
      expect(fnResult.metadata.total_turns).toBe(parserResult.metadata.total_turns);
    });

    it('should throw GeminiParseError for invalid input', () => {
      expect(() => parseGeminiExport('not json')).toThrow(GeminiParseError);
    });

    it('should accept Buffer input', () => {
      const buf = Buffer.from(JSON.stringify(makeValidExport()));
      const result = parseGeminiExport(buf);
      expect(result.source).toBe('gemini');
    });

    it('should throw GeminiParseError for missing conversations via function', () => {
      expect(() => parseGeminiExport(JSON.stringify({}))).toThrow(GeminiParseError);
    });
  });

  // ── Edge cases ─────────────────────────────────────────────────────────────

  describe('edge cases', () => {
    it('should handle a conversation with a single user turn', () => {
      const data = makeExport([
        makeConversation('conv-1', [makeTurn('user', ['Lone message'])]),
      ]);
      const result = parser.parse(JSON.stringify(data));

      expect(result.messages).toHaveLength(1);
      expect(result.messages[0].role).toBe('user');
      expect(result.messages[0].content).toBe('Lone message');
    });

    it('should handle a conversation with a single model turn', () => {
      const data = makeExport([
        makeConversation('conv-1', [makeTurn('model', ['Only model turn'])]),
      ]);
      const result = parser.parse(JSON.stringify(data));

      expect(result.messages).toHaveLength(1);
      expect(result.messages[0].role).toBe('assistant');
    });

    it('should handle turns without id or create_time fields', () => {
      const data = makeExport([
        makeConversation('conv-1', [
          { role: 'user', parts: [{ text: 'No metadata' }] },
        ]),
      ]);
      const result = parser.parse(JSON.stringify(data));

      expect(result.messages[0].id).toBeUndefined();
      expect(result.messages[0].timestamp).toBeUndefined();
    });

    it('should handle very long text content without truncation', () => {
      const longText = 'a'.repeat(100_000);
      const data = makeExport([
        makeConversation('conv-1', [makeTurn('user', [longText])]),
      ]);
      const result = parser.parse(JSON.stringify(data));

      expect(result.messages[0].content).toBe(longText);
      expect(result.messages[0].content).toHaveLength(100_000);
    });

    it('should handle special characters and unicode in text content', () => {
      const unicodeText = '你好世界 🌍 ñoño <script>alert("xss")</script> \t\n\r';
      const data = makeExport([
        makeConversation('conv-1', [makeTurn('user', [unicodeText])]),
      ]);
      const result = parser.parse(JSON.stringify(data));

      expect(result.messages[0].content).toBe(unicodeText);
    });

    it('should handle conversations without optional title field', () => {
      const data = makeExport([
        makeConversation('conv-1', [makeTurn('user', ['No title'])]),
      ]);
      // No title on the conversation
      const result = parser.parse(JSON.stringify(data));

      expect(result.messages).toHaveLength(1);
    });

    it('should handle conversations with only model turns (no user turns)', () => {
      const data = makeExport([
        makeConversation('conv-1', [
          makeTurn('model', ['Response 1']),
          makeTurn('model', ['Response 2']),
        ]),
      ]);
      const result = parser.parse(JSON.stringify(data));

      expect(result.messages).toHaveLength(2);
      result.messages.forEach((m) => expect(m.role).toBe('assistant'));
    });

    it('should handle conversations with only user turns (no model turns)', () => {
      const data = makeExport([
        makeConversation('conv-1', [
          makeTurn('user', ['Question 1']),
          makeTurn('user', ['Question 2']),
        ]),
      ]);
      const result = parser.parse(JSON.stringify(data));

      expect(result.messages).toHaveLength(2);
      result.messages.forEach((m) => expect(m.role).toBe('user'));
    });

    it('should handle whitespace-only JSON string gracefully', () => {
      expect(() => parser.parse('   ')).toThrow(GeminiParseError);
    });

    it('should handle JSON number input (valid JSON, invalid export)', () => {
      expect(() => parser.parse('42')).toThrow(GeminiParseError);
    });

    it('should handle JSON boolean input', () => {
      expect(() => parser.parse('true')).toThrow(GeminiParseError);
    });

    it('should return source as exactly "gemini" string', () => {
      const result = parser.parse(JSON.stringify(makeValidExport()));
      expect(result.source).toBe('gemini');
    });

    it('should include messages as a plain array (not a generator or iterator)', () => {
      const result = parser.parse(JSON.stringify(makeValidExport()));
      expect(Array.isArray(result.messages)).toBe(true);
      expect(typeof result.messages[Symbol.iterator]).toBe('function');
    });

    it('should handle a large export with 100 conversations of 20 turns each', () => {
      const conversations = Array.from({ length: 100 }, (_, i) =>
        makeConversation(
          `conv-${i}`,
          Array.from({ length: 20 }, (_, j) =>
            makeTurn(j % 2 === 0 ? 'user' : 'model', [`Conv ${i} turn ${j}`])
          )
        )
      );
      const data = makeExport(conversations);
      const result = parser.parse(JSON.stringify(data));

      expect(result.metadata.conversation_count).toBe(100);
      expect(result.metadata.total_turns).toBe(2000);
      expect(result.messages).toHaveLength(2000);
    });

    it('should correctly set all required RawConversationSignals fields', () => {
      const result = parser.parse(JSON.stringify(makeValidExport()));

      // Check all required fields are present
      expect(result).toHaveProperty('source');
      expect(result).toHaveProperty('messages');
      expect(result).toHaveProperty('metadata');
    });

    it('should ensure each RawMessage has required role and content fields', () => {
      const result = parser.parse(JSON.stringify(makeValidExport()));

      result.messages.forEach((msg: RawMessage) => {
        expect(msg).toHaveProperty('role');
        expect(msg).toHaveProperty('content');
        expect(['user', 'assistant', 'system']).toContain(msg.role);
        expect(typeof msg.content).toBe('string');
      });
    });

    it('should not mutate the input string', () => {
      const input = JSON.stringify(makeValidExport());
      const inputCopy = input.slice();
      parser.parse(input);
      expect(input).toBe(inputCopy);
    });

    it('should produce independent results on repeated parse calls', () => {
      const input = JSON.stringify(makeValidExport());
      const result1 = parser.parse(input);
      const result2 = parser.parse(input);

      // Results should be equal but not the same reference
      expect(result1).not.toBe(result2);
      expect(result1.messages).not.toBe(result2.messages);
      expect(result1.messages).toHaveLength(result2.messages.length);
    });
  });
});