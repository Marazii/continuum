import { Injectable } from '@nestjs/common';
import { IExportParser } from '../../../shared/interfaces/export-parser.interface';
import { RawConversationSignals } from '../../../shared/types/lmef.types';

// ─── Perplexity-specific internal types ───────────────────────────────────────

export interface PerplexitySource {
  title: string;
  url: string;
  snippet: string;
}

export interface PerplexityMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
  sources?: PerplexitySource[];
}

export interface PerplexityConversation {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  messages: PerplexityMessage[];
}

export interface PerplexityExport {
  conversations: PerplexityConversation[];
}

// ─── Error type ───────────────────────────────────────────────────────────────

export class InvalidExportFormatError extends Error {
  constructor(message: string) {
    super(`InvalidExportFormatError: ${message}`);
    this.name = 'InvalidExportFormatError';
  }
}

// ─── Supporting output types ──────────────────────────────────────────────────

export interface SourceReference {
  title: string;
  url: string;
  domain: string;
  snippet: string;
}

export interface ConversationMetadata {
  totalConversations: number;
  totalMessages: number;
  dateRange: {
    earliest: string;
    latest: string;
  };
}

// ─── Parser implementation ────────────────────────────────────────────────────

@Injectable()
export class PerplexityExportParser implements IExportParser {
  readonly sourceModel: string = 'perplexity';

  async parse(rawData: unknown): Promise<RawConversationSignals> {
    const exportData = this.validateExportFormat(rawData);
    const { conversations } = exportData;

    const conversationTexts = this.extractConversationText(conversations);
    const sourceReferences = this.extractSourceReferences(conversations);
    const metadata = this.buildMetadata(conversations);

    const rawMessages = conversations.flatMap((conv) =>
      conv.messages.map((msg) => ({
        id: msg.id,
        role: msg.role,
        content: msg.content,
        timestamp: msg.created_at,
        conversationId: conv.id,
        conversationTitle: conv.title,
        sources: msg.sources ?? [],
      })),
    );

    return {
      sourceModel: this.sourceModel,
      conversationTexts,
      metadata,
      rawMessages,
      sourceReferences,
    } as RawConversationSignals;
  }

  // ─── Private helpers ─────────────────────────────────────────────────────────

  private validateExportFormat(data: unknown): PerplexityExport {
    if (data === null || typeof data !== 'object') {
      throw new InvalidExportFormatError('Export data must be a non-null object');
    }

    const obj = data as Record<string, unknown>;

    if (!Object.prototype.hasOwnProperty.call(obj, 'conversations')) {
      throw new InvalidExportFormatError('Missing required field: conversations');
    }

    if (!Array.isArray(obj['conversations'])) {
      throw new InvalidExportFormatError('Field "conversations" must be an array');
    }

    const conversations = obj['conversations'] as unknown[];

    for (let i = 0; i < conversations.length; i++) {
      const conv = conversations[i];
      if (conv === null || typeof conv !== 'object') {
        throw new InvalidExportFormatError(`conversations[${i}] must be a non-null object`);
      }

      const convObj = conv as Record<string, unknown>;

      if (typeof convObj['id'] !== 'string') {
        throw new InvalidExportFormatError(`conversations[${i}].id must be a string`);
      }
      if (typeof convObj['title'] !== 'string') {
        throw new InvalidExportFormatError(`conversations[${i}].title must be a string`);
      }
      if (typeof convObj['created_at'] !== 'string') {
        throw new InvalidExportFormatError(`conversations[${i}].created_at must be a string`);
      }
      if (typeof convObj['updated_at'] !== 'string') {
        throw new InvalidExportFormatError(`conversations[${i}].updated_at must be a string`);
      }
      if (!Array.isArray(convObj['messages'])) {
        throw new InvalidExportFormatError(`conversations[${i}].messages must be an array`);
      }

      const messages = convObj['messages'] as unknown[];
      for (let j = 0; j < messages.length; j++) {
        const msg = messages[j];
        if (msg === null || typeof msg !== 'object') {
          throw new InvalidExportFormatError(
            `conversations[${i}].messages[${j}] must be a non-null object`,
          );
        }

        const msgObj = msg as Record<string, unknown>;

        if (typeof msgObj['id'] !== 'string') {
          throw new InvalidExportFormatError(
            `conversations[${i}].messages[${j}].id must be a string`,
          );
        }
        if (msgObj['role'] !== 'user' && msgObj['role'] !== 'assistant') {
          throw new InvalidExportFormatError(
            `conversations[${i}].messages[${j}].role must be "user" or "assistant"`,
          );
        }
        if (typeof msgObj['content'] !== 'string') {
          throw new InvalidExportFormatError(
            `conversations[${i}].messages[${j}].content must be a string`,
          );
        }
        if (typeof msgObj['created_at'] !== 'string') {
          throw new InvalidExportFormatError(
            `conversations[${i}].messages[${j}].created_at must be a string`,
          );
        }

        if (msgObj['sources'] !== undefined) {
          if (!Array.isArray(msgObj['sources'])) {
            throw new InvalidExportFormatError(
              `conversations[${i}].messages[${j}].sources must be an array if present`,
            );
          }

          const sources = msgObj['sources'] as unknown[];
          for (let k = 0; k < sources.length; k++) {
            const src = sources[k];
            if (src === null || typeof src !== 'object') {
              throw new InvalidExportFormatError(
                `conversations[${i}].messages[${j}].sources[${k}] must be a non-null object`,
              );
            }
            const srcObj = src as Record<string, unknown>;
            if (typeof srcObj['title'] !== 'string') {
              throw new InvalidExportFormatError(
                `conversations[${i}].messages[${j}].sources[${k}].title must be a string`,
              );
            }
            if (typeof srcObj['url'] !== 'string') {
              throw new InvalidExportFormatError(
                `conversations[${i}].messages[${j}].sources[${k}].url must be a string`,
              );
            }
            if (typeof srcObj['snippet'] !== 'string') {
              throw new InvalidExportFormatError(
                `conversations[${i}].messages[${j}].sources[${k}].snippet must be a string`,
              );
            }
          }
        }
      }
    }

    return obj as unknown as PerplexityExport;
  }

  private extractConversationText(conversations: PerplexityConversation[]): string[] {
    return conversations.map((conv) => {
      const turns = conv.messages
        .map((msg) => {
          const roleLabel = msg.role === 'user' ? 'User' : 'Assistant';
          return `${roleLabel}: ${msg.content}`;
        })
        .join('\n');

      return `[Conversation: ${conv.title}]\n${turns}`;
    });
  }

  private extractSourceReferences(conversations: PerplexityConversation[]): SourceReference[] {
    const seenUrls = new Set<string>();
    const references: SourceReference[] = [];

    for (const conv of conversations) {
      for (const msg of conv.messages) {
        if (!msg.sources || msg.sources.length === 0) {
          continue;
        }

        for (const source of msg.sources) {
          if (seenUrls.has(source.url)) {
            continue;
          }

          seenUrls.add(source.url);

          const domain = this.extractDomain(source.url);

          references.push({
            title: source.title,
            url: source.url,
            domain,
            snippet: source.snippet,
          });
        }
      }
    }

    return references;
  }

  private extractDomain(url: string): string {
    try {
      const parsed = new URL(url);
      return parsed.hostname;
    } catch {
      // Fallback: attempt simple string extraction
      const match = url.match(/^(?:https?:\/\/)?([^/]+)/);
      return match ? match[1] : url;
    }
  }

  private buildMetadata(conversations: PerplexityConversation[]): ConversationMetadata {
    const totalConversations = conversations.length;
    const totalMessages = conversations.reduce((sum, conv) => sum + conv.messages.length, 0);

    if (totalConversations === 0) {
      return {
        totalConversations: 0,
        totalMessages: 0,
        dateRange: {
          earliest: '',
          latest: '',
        },
      };
    }

    const allTimestamps: string[] = [];

    for (const conv of conversations) {
      if (conv.created_at) {
        allTimestamps.push(conv.created_at);
      }
      if (conv.updated_at) {
        allTimestamps.push(conv.updated_at);
      }
      for (const msg of conv.messages) {
        if (msg.created_at) {
          allTimestamps.push(msg.created_at);
        }
      }
    }

    const sortedTimestamps = allTimestamps
      .filter((ts) => ts.length > 0)
      .sort((a, b) => new Date(a).getTime() - new Date(b).getTime());

    const earliest = sortedTimestamps.length > 0 ? sortedTimestamps[0] : '';
    const latest =
      sortedTimestamps.length > 0 ? sortedTimestamps[sortedTimestamps.length - 1] : '';

    return {
      totalConversations,
      totalMessages,
      dateRange: {
        earliest,
        latest,
      },
    };
  }
}