import { RawConversationSignals, RawMessage } from '../../../types/lmef.types';

// ---------------------------------------------------------------------------
// Gemini Takeout export format types
// ---------------------------------------------------------------------------

export interface GeminiExportRoot {
  conversations: GeminiConversation[];
}

export interface GeminiConversation {
  id: string;
  title?: string;
  create_time?: string;
  update_time?: string;
  turns: GeminiTurn[];
}

export interface GeminiTurn {
  id?: string;
  role: 'user' | 'model'; // Gemini uses "model" not "assistant"
  parts: GeminiPart[];
  create_time?: string;
}

export interface GeminiPart {
  text?: string;
  inline_data?: { mime_type: string; data: string };
  file_data?: { mime_type: string; file_uri: string };
  executable_code?: { language: string; code: string };
  code_execution_result?: { outcome: string; output: string };
}

// ---------------------------------------------------------------------------
// Error class
// ---------------------------------------------------------------------------

export class GeminiParseError extends Error {
  constructor(
    message: string,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'GeminiParseError';

    // Maintain proper prototype chain for instanceof checks
    Object.setPrototypeOf(this, GeminiParseError.prototype);
  }
}

// ---------------------------------------------------------------------------
// Parser implementation
// ---------------------------------------------------------------------------

export class GeminiExportParser {
  /**
   * Parse a Gemini Takeout JSON export buffer/string into RawConversationSignals.
   * @param rawJson - string or Buffer content of the Gemini export file
   * @returns RawConversationSignals normalized for NLP extraction engine
   * @throws GeminiParseError on malformed input
   */
  parse(rawJson: string | Buffer): RawConversationSignals {
    // Normalise Buffer → string
    const jsonString =
      Buffer.isBuffer(rawJson) ? rawJson.toString('utf-8') : rawJson;

    // Parse JSON, wrapping any syntax errors
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonString);
    } catch (err) {
      throw new GeminiParseError(
        `Failed to parse Gemini export JSON: ${(err as Error).message}`,
        err,
      );
    }

    // Validate top-level structure
    this.validateExport(parsed);

    const { conversations } = parsed;

    if (conversations.length === 0) {
      throw new GeminiParseError(
        'Gemini export contains no conversations.',
      );
    }

    // Count total raw turns before flattening (for metadata)
    const totalTurnCount = conversations.reduce(
      (sum, conv) => sum + (Array.isArray(conv.turns) ? conv.turns.length : 0),
      0,
    );

    const messages = this.flattenTurns(conversations);

    return {
      source: 'gemini',
      messages,
      metadata: {
        conversation_count: conversations.length,
        total_turns: totalTurnCount,
        export_parsed_at: new Date().toISOString(),
      },
    };
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  /**
   * Validate that the parsed object conforms to GeminiExportRoot shape.
   * @throws GeminiParseError if required fields are missing
   */
  private validateExport(data: unknown): asserts data is GeminiExportRoot {
    if (data === null || typeof data !== 'object') {
      throw new GeminiParseError(
        'Gemini export must be a JSON object at the top level.',
      );
    }

    const obj = data as Record<string, unknown>;

    if (!Object.prototype.hasOwnProperty.call(obj, 'conversations')) {
      throw new GeminiParseError(
        'Gemini export is missing required field: "conversations".',
      );
    }

    if (!Array.isArray(obj.conversations)) {
      throw new GeminiParseError(
        'Gemini export field "conversations" must be an array.',
      );
    }

    // Validate each conversation has required fields
    (obj.conversations as unknown[]).forEach((conv, idx) => {
      if (conv === null || typeof conv !== 'object') {
        throw new GeminiParseError(
          `Conversation at index ${idx} must be an object.`,
        );
      }

      const c = conv as Record<string, unknown>;

      if (typeof c.id !== 'string') {
        throw new GeminiParseError(
          `Conversation at index ${idx} is missing required string field: "id".`,
        );
      }

      if (!Array.isArray(c.turns)) {
        throw new GeminiParseError(
          `Conversation "${c.id}" (index ${idx}) is missing required array field: "turns".`,
        );
      }

      // Validate each turn within the conversation
      (c.turns as unknown[]).forEach((turn, tIdx) => {
        if (turn === null || typeof turn !== 'object') {
          throw new GeminiParseError(
            `Turn at index ${tIdx} in conversation "${c.id}" must be an object.`,
          );
        }

        const t = turn as Record<string, unknown>;

        if (t.role !== 'user' && t.role !== 'model') {
          throw new GeminiParseError(
            `Turn at index ${tIdx} in conversation "${c.id}" has invalid role: "${String(t.role)}". Expected "user" or "model".`,
          );
        }

        if (!Array.isArray(t.parts)) {
          throw new GeminiParseError(
            `Turn at index ${tIdx} in conversation "${c.id}" is missing required array field: "parts".`,
          );
        }
      });
    });
  }

  /**
   * Flatten all turns across all conversations into a sequential RawMessage array.
   */
  private flattenTurns(conversations: GeminiConversation[]): RawMessage[] {
    const messages: RawMessage[] = [];

    for (const conversation of conversations) {
      if (!Array.isArray(conversation.turns)) {
        continue;
      }

      for (const turn of conversation.turns) {
        const message = this.mapTurnToMessage(turn);
        if (message !== null) {
          messages.push(message);
        }
      }
    }

    return messages;
  }

  /**
   * Map a GeminiTurn to a RawMessage, extracting text from parts.
   * Joins multiple text parts with '\n'. Maps role "model" → "assistant".
   * Returns null if the turn produces no usable text content.
   */
  private mapTurnToMessage(turn: GeminiTurn): RawMessage | null {
    const content = this.extractTextFromParts(turn.parts);

    // Skip turns that yield no text (e.g., pure inline_data turns)
    if (content.trim().length === 0) {
      return null;
    }

    // Map Gemini role names to LMEF-normalised roles
    const role: RawMessage['role'] =
      turn.role === 'model' ? 'assistant' : 'user';

    const message: RawMessage = {
      role,
      content,
    };

    if (turn.id !== undefined) {
      message.id = turn.id;
    }

    if (turn.create_time !== undefined) {
      message.timestamp = turn.create_time;
    }

    return message;
  }

  /**
   * Extract plain text from an array of GeminiPart objects.
   * Skips non-text parts (inline_data, file_data, etc.).
   * Multiple text parts are joined with a newline character.
   */
  private extractTextFromParts(parts: GeminiPart[]): string {
    if (!Array.isArray(parts) || parts.length === 0) {
      return '';
    }

    const textSegments: string[] = [];

    for (const part of parts) {
      if (part === null || typeof part !== 'object') {
        continue;
      }

      if (typeof part.text === 'string' && part.text.length > 0) {
        textSegments.push(part.text);
      }

      // executable_code and code_execution_result can carry meaningful text;
      // include them so the NLP engine sees code-related signals.
      if (
        part.executable_code !== undefined &&
        typeof part.executable_code.code === 'string' &&
        part.executable_code.code.length > 0
      ) {
        textSegments.push(part.executable_code.code);
      }

      if (
        part.code_execution_result !== undefined &&
        typeof part.code_execution_result.output === 'string' &&
        part.code_execution_result.output.length > 0
      ) {
        textSegments.push(part.code_execution_result.output);
      }

      // Intentionally skip inline_data (binary blobs) and file_data (URIs)
      // as they carry no textual signal useful for NLP extraction.
    }

    return textSegments.join('\n');
  }
}

// ---------------------------------------------------------------------------
// Convenience factory function — mirrors chatgpt-export.parser.ts pattern
// ---------------------------------------------------------------------------

/**
 * Convenience factory function — mirrors chatgpt-export.parser.ts pattern.
 * Instantiates a GeminiExportParser and immediately calls parse().
 */
export function parseGeminiExport(
  rawJson: string | Buffer,
): RawConversationSignals {
  const parser = new GeminiExportParser();
  return parser.parse(rawJson);
}