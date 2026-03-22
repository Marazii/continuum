import { v4 as uuidv4 } from 'uuid';
import type {
  ExtractedSignal,
  ExtractionResult,
  ExtractionError,
  ExtractionStats,
  LMEFDimension,
  SourceReference,
} from './chatgpt-export.types';

// ---------------------------------------------------------------------------
// Claude export file shapes
// ---------------------------------------------------------------------------

interface ClaudeConversation {
  uuid: string;
  name: string;
  created_at: string;
  updated_at: string;
  chat_messages: ClaudeChatMessage[];
  project?: { uuid: string; name: string } | null;
}

interface ClaudeChatMessage {
  uuid: string;
  text: string;
  sender: 'human' | 'assistant';
  created_at: string;
  updated_at: string;
  attachments?: unknown[];
  files?: unknown[];
}

interface ClaudeMemory {
  uuid?: string;
  title?: string;
  content?: string;
  summary?: string;
  text?: string;
  created_at?: string;
  type?: string;
}

interface ClaudeProject {
  uuid: string;
  name: string;
  description?: string;
  created_at: string;
  updated_at?: string;
}

interface ClaudeUser {
  uuid?: string;
  email?: string;
  full_name?: string;
  name?: string;
  created_at?: string;
}

// ---------------------------------------------------------------------------
// Regex patterns (reused from ChatGPT parser logic)
// ---------------------------------------------------------------------------

const OCCUPATION_PATTERNS = [
  /\bi(?:'m| am) a(?:n)?\s+([\w\s]{2,30}?)(?:\s+at\b|\s+who\b|[,.]|$)/i,
  /\bmy (?:job|profession|career|work) is\s+([\w\s]{2,30})(?:[,.]|$)/i,
  /\bi work as a(?:n)?\s+([\w\s]{2,30})(?:[,.]|$)/i,
];

const LOCATION_PATTERNS = [
  /\bi(?:'m| am) (?:from|in|based in|located in)\s+([A-Z][a-zA-Z\s]{2,40})(?:[,.]|$)/i,
  /\bi live in\s+([A-Z][a-zA-Z\s]{2,40})(?:[,.]|$)/i,
];

const NAME_PATTERNS = [
  /\bmy name is\s+([A-Z][a-z]{1,30})(?:\s+[A-Z][a-z]{1,30})?/i,
  /\byou can call me\s+([A-Z][a-z]{1,30})/i,
];

const AGE_PATTERNS = [
  /\bi(?:'m| am)\s+(\d{1,3})\s+years? old/i,
  /\bmy age is\s+(\d{1,3})/i,
];

const FAMILY_PATTERNS = [
  /\bmy (wife|husband|partner|son|daughter|child(?:ren)?|mother|father|mom|dad|sister|brother)\b/i,
  /\bi have (?:a |[0-9]+ )?(kid|child(?:ren)?|son|daughter)/i,
];

const HOBBY_PATTERNS = [
  /\bi (?:love|enjoy|like|am into|am passionate about)\s+([\w\s]{2,40})(?:[,.]|$)/i,
];

const STEP_BY_STEP_PATTERNS = [
  /step[\s-]by[\s-]step/i,
  /walk me through/i,
  /break(?:ing)? (?:it|this|that|down)/i,
];

const ANALOGY_PATTERNS = [
  /(?:it['']s |this is )?like\s+(?:a |an |the )?[\w\s]{2,30}(?:[,.]|$)/i,
  /similar to\b/i,
];

const EMOTIONAL_PATTERNS: Record<string, RegExp[]> = {
  curious: [/\bi(?:'m| am) curious/i, /\bi wonder/i, /\bhow does/i, /\bwhy does/i],
  frustrated: [/\bfrustrat/i, /\bannoy/i, /\buggh/i, /\bso confused/i],
  enthusiastic: [/\bi(?:'m| am) excited/i, /\bamazing/i, /\bawesome/i, /\blove this/i],
  grateful: [/\bthank/i, /\bappreciate/i, /\bhelpful/i],
  uncertain: [/\bi(?:'m| am) not sure/i, /\bmaybe/i, /\bi think\b/i],
  anxious: [/\bworried/i, /\banxious/i, /\bstress/i, /\bscared/i],
};

// ---------------------------------------------------------------------------
// Parser
// ---------------------------------------------------------------------------

export class ClaudeExportParser {
  private userId: string;
  private signals: ExtractedSignal[] = [];
  private errors: ExtractionError[] = [];
  private conversationCount = 0;
  private messageCount = 0;
  private userMessageCount = 0;
  private assistantMessageCount = 0;

  constructor(userId: string) {
    this.userId = userId;
  }

  /**
   * Parse multiple Claude export files at once.
   * Accepts a map of filename → raw JSON string.
   */
  parseMultiple(files: Record<string, string>): ExtractionResult {
    for (const [filename, content] of Object.entries(files)) {
      try {
        const parsed = JSON.parse(content);
        const lowerName = filename.toLowerCase();

        if (lowerName.includes('conversation') || lowerName.includes('chat')) {
          this.parseConversations(parsed);
        } else if (lowerName.includes('memor')) {
          this.parseMemories(parsed);
        } else if (lowerName.includes('project')) {
          this.parseProjects(parsed);
        } else if (lowerName.includes('user')) {
          this.parseUsers(parsed);
        } else {
          // Try to auto-detect by content shape
          this.autoDetectAndParse(parsed, filename);
        }
      } catch (err: any) {
        this.errors.push({
          error_type: 'parse_error',
          message: `Failed to parse ${filename}: ${err.message}`,
        });
      }
    }

    return this.buildResult();
  }

  /**
   * Parse a single file (for backward compat).
   */
  parse(rawContent: string): ExtractionResult {
    try {
      const parsed = JSON.parse(rawContent);
      this.autoDetectAndParse(parsed, 'unknown.json');
    } catch (err: any) {
      this.errors.push({
        error_type: 'parse_error',
        message: `Failed to parse JSON: ${err.message}`,
      });
    }
    return this.buildResult();
  }

  // -------------------------------------------------------------------------
  // Auto-detection
  // -------------------------------------------------------------------------

  private autoDetectAndParse(parsed: any, filename: string): void {
    if (Array.isArray(parsed) && parsed.length > 0) {
      const sample = parsed[0];

      // Claude conversations have chat_messages
      if (sample.chat_messages) {
        this.parseConversations(parsed);
        return;
      }

      // Memories have content/summary/text
      if (sample.content || sample.summary || (sample.title && sample.text)) {
        this.parseMemories(parsed);
        return;
      }

      // Projects have name + description
      if (sample.name && sample.description !== undefined && !sample.chat_messages) {
        this.parseProjects(parsed);
        return;
      }

      // Users have email
      if (sample.email || sample.full_name) {
        this.parseUsers(parsed);
        return;
      }

      // If it looks like ChatGPT format (has mapping field), skip
      if (sample.mapping && sample.conversation_id) {
        return; // ChatGPT format — not handled here
      }
    }

    // If it's an object with known keys
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      if (parsed.conversations) this.parseConversations(parsed.conversations);
      if (parsed.memories) this.parseMemories(parsed.memories);
      if (parsed.projects) this.parseProjects(parsed.projects);
      if (parsed.user || parsed.users) this.parseUsers(parsed.user || parsed.users);
    }
  }

  // -------------------------------------------------------------------------
  // Conversation parsing
  // -------------------------------------------------------------------------

  private parseConversations(data: any): void {
    const conversations: ClaudeConversation[] = Array.isArray(data) ? data : [];

    for (const conv of conversations) {
      if (!conv.chat_messages || !Array.isArray(conv.chat_messages)) continue;

      this.conversationCount++;
      const convId = conv.uuid || `conv-${this.conversationCount}`;
      const convTitle = conv.name || 'Untitled';

      for (const msg of conv.chat_messages) {
        this.messageCount++;
        if (msg.sender === 'human') {
          this.userMessageCount++;
          this.extractFromUserMessage(msg.text, convId, convTitle, msg.uuid, msg.created_at);
        } else {
          this.assistantMessageCount++;
        }
      }

      // Extract topic from conversation title
      if (convTitle && convTitle !== 'Untitled') {
        this.addSignal({
          dimension: 'knowledge_graph',
          sub_dimension: 'conversation_topic',
          value: convTitle,
          confidence: 0.5,
          sources: [this.makeSource(convId, convId, 'user', conv.created_at, convTitle)],
          extraction_method: 'heuristic',
          raw_evidence: [convTitle],
        });
      }

      // Extract project association
      if (conv.project?.name) {
        this.addSignal({
          dimension: 'knowledge_graph',
          sub_dimension: 'project_interest',
          value: conv.project.name,
          confidence: 0.6,
          sources: [this.makeSource(convId, convId, 'user', conv.created_at, `Project: ${conv.project.name}`)],
          extraction_method: 'heuristic',
          raw_evidence: [`Project: ${conv.project.name}`],
        });
      }
    }
  }

  // -------------------------------------------------------------------------
  // Memory parsing — these are high-signal, Claude remembers these explicitly
  // -------------------------------------------------------------------------

  private parseMemories(data: any): void {
    const memories: ClaudeMemory[] = Array.isArray(data) ? data : [data];

    for (const mem of memories) {
      const text = mem.content || mem.summary || mem.text || mem.title || '';
      if (!text || typeof text !== 'string' || text.length < 3) continue;

      const memId = mem.uuid || `mem-${uuidv4()}`;
      const source = this.makeSource(memId, memId, 'user', mem.created_at || null, text.slice(0, 300));

      // Memories are high-confidence factual data — Claude explicitly stored them
      this.addSignal({
        dimension: 'factual_profile',
        sub_dimension: 'memory',
        value: text.slice(0, 500),
        confidence: 0.9,
        sources: [source],
        extraction_method: 'heuristic',
        raw_evidence: [text.slice(0, 500)],
      });

      // Also run pattern extraction on memory text
      this.extractFactualFromText(text, memId, 'Memory', memId, mem.created_at || null);
    }
  }

  // -------------------------------------------------------------------------
  // Project parsing
  // -------------------------------------------------------------------------

  private parseProjects(data: any): void {
    const projects: ClaudeProject[] = Array.isArray(data) ? data : [data];

    for (const proj of projects) {
      if (!proj.name) continue;

      const source = this.makeSource(
        proj.uuid || `proj-${uuidv4()}`,
        proj.uuid || 'project',
        'user',
        proj.created_at || null,
        `Project: ${proj.name}`,
      );

      this.addSignal({
        dimension: 'knowledge_graph',
        sub_dimension: 'active_project',
        value: proj.name,
        confidence: 0.7,
        sources: [source],
        extraction_method: 'heuristic',
        raw_evidence: [proj.name + (proj.description ? `: ${proj.description}` : '')],
      });

      if (proj.description) {
        this.addSignal({
          dimension: 'knowledge_graph',
          sub_dimension: 'project_description',
          value: `${proj.name}: ${proj.description}`,
          confidence: 0.7,
          sources: [source],
          extraction_method: 'heuristic',
          raw_evidence: [proj.description],
        });
      }
    }
  }

  // -------------------------------------------------------------------------
  // User profile parsing
  // -------------------------------------------------------------------------

  private parseUsers(data: any): void {
    const users: ClaudeUser[] = Array.isArray(data) ? data : [data];

    for (const user of users) {
      const userId = user.uuid || 'user';
      const source = this.makeSource(userId, userId, 'user', user.created_at || null, 'User profile');

      if (user.full_name || user.name) {
        this.addSignal({
          dimension: 'factual_profile',
          sub_dimension: 'name',
          value: user.full_name || user.name || '',
          confidence: 0.95,
          sources: [source],
          extraction_method: 'heuristic',
          raw_evidence: [user.full_name || user.name || ''],
        });
      }

      if (user.email) {
        this.addSignal({
          dimension: 'factual_profile',
          sub_dimension: 'email',
          value: user.email,
          confidence: 0.95,
          sources: [source],
          extraction_method: 'heuristic',
          raw_evidence: [user.email],
        });
      }
    }
  }

  // -------------------------------------------------------------------------
  // Signal extraction from user messages
  // -------------------------------------------------------------------------

  private extractFromUserMessage(
    text: string,
    convId: string,
    convTitle: string,
    msgId: string,
    timestamp: string | null,
  ): void {
    if (!text || typeof text !== 'string' || text.length < 5) return;

    // Factual extraction
    this.extractFactualFromText(text, convId, convTitle, msgId, timestamp);

    // Reasoning style
    for (const pattern of STEP_BY_STEP_PATTERNS) {
      if (pattern.test(text)) {
        this.addSignal({
          dimension: 'reasoning_style',
          sub_dimension: 'prefers_step_by_step',
          value: true,
          confidence: 0.6,
          sources: [this.makeSource(convId, msgId, 'user', timestamp, text.slice(0, 300))],
          extraction_method: 'pattern_match',
          raw_evidence: [text.slice(0, 200)],
        });
        break;
      }
    }

    for (const pattern of ANALOGY_PATTERNS) {
      if (pattern.test(text)) {
        this.addSignal({
          dimension: 'reasoning_style',
          sub_dimension: 'uses_analogies',
          value: true,
          confidence: 0.5,
          sources: [this.makeSource(convId, msgId, 'user', timestamp, text.slice(0, 300))],
          extraction_method: 'pattern_match',
          raw_evidence: [text.slice(0, 200)],
        });
        break;
      }
    }

    // Communication style
    const wordCount = text.split(/\s+/).length;
    if (wordCount > 100) {
      this.addSignal({
        dimension: 'communication_profile',
        sub_dimension: 'message_length_preference',
        value: 'detailed',
        confidence: 0.5,
        sources: [this.makeSource(convId, msgId, 'user', timestamp, text.slice(0, 300))],
        extraction_method: 'heuristic',
        raw_evidence: [`Message with ${wordCount} words`],
      });
    } else if (wordCount < 15) {
      this.addSignal({
        dimension: 'communication_profile',
        sub_dimension: 'message_length_preference',
        value: 'concise',
        confidence: 0.4,
        sources: [this.makeSource(convId, msgId, 'user', timestamp, text.slice(0, 300))],
        extraction_method: 'heuristic',
        raw_evidence: [`Message with ${wordCount} words`],
      });
    }

    // Emotional fingerprint
    for (const [emotion, patterns] of Object.entries(EMOTIONAL_PATTERNS)) {
      for (const pattern of patterns) {
        if (pattern.test(text)) {
          this.addSignal({
            dimension: 'emotional_fingerprint',
            sub_dimension: emotion,
            value: emotion,
            confidence: 0.5,
            sources: [this.makeSource(convId, msgId, 'user', timestamp, text.slice(0, 300))],
            extraction_method: 'pattern_match',
            raw_evidence: [text.slice(0, 200)],
          });
          break;
        }
      }
    }
  }

  private extractFactualFromText(
    text: string,
    convId: string,
    convTitle: string,
    msgId: string,
    timestamp: string | null,
  ): void {
    const source = this.makeSource(convId, msgId, 'user', timestamp, text.slice(0, 300));

    for (const pat of OCCUPATION_PATTERNS) {
      const match = text.match(pat);
      if (match?.[1]) {
        this.addSignal({
          dimension: 'factual_profile',
          sub_dimension: 'occupation',
          value: match[1].trim(),
          confidence: 0.7,
          sources: [source],
          extraction_method: 'pattern_match',
          raw_evidence: [match[0]],
        });
      }
    }

    for (const pat of LOCATION_PATTERNS) {
      const match = text.match(pat);
      if (match?.[1]) {
        this.addSignal({
          dimension: 'factual_profile',
          sub_dimension: 'location',
          value: match[1].trim(),
          confidence: 0.7,
          sources: [source],
          extraction_method: 'pattern_match',
          raw_evidence: [match[0]],
        });
      }
    }

    for (const pat of NAME_PATTERNS) {
      const match = text.match(pat);
      if (match?.[1]) {
        this.addSignal({
          dimension: 'factual_profile',
          sub_dimension: 'name',
          value: match[1].trim(),
          confidence: 0.6,
          sources: [source],
          extraction_method: 'pattern_match',
          raw_evidence: [match[0]],
        });
      }
    }

    for (const pat of AGE_PATTERNS) {
      const match = text.match(pat);
      if (match?.[1]) {
        this.addSignal({
          dimension: 'factual_profile',
          sub_dimension: 'age',
          value: match[1],
          confidence: 0.7,
          sources: [source],
          extraction_method: 'pattern_match',
          raw_evidence: [match[0]],
        });
      }
    }

    for (const pat of FAMILY_PATTERNS) {
      const match = text.match(pat);
      if (match?.[1]) {
        this.addSignal({
          dimension: 'factual_profile',
          sub_dimension: 'family_context',
          value: match[1].trim(),
          confidence: 0.6,
          sources: [source],
          extraction_method: 'pattern_match',
          raw_evidence: [match[0]],
        });
      }
    }

    for (const pat of HOBBY_PATTERNS) {
      const match = text.match(pat);
      if (match?.[1]) {
        this.addSignal({
          dimension: 'factual_profile',
          sub_dimension: 'hobby',
          value: match[1].trim(),
          confidence: 0.5,
          sources: [source],
          extraction_method: 'pattern_match',
          raw_evidence: [match[0]],
        });
      }
    }
  }

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  private addSignal(signal: Omit<ExtractedSignal, 'signal_id'>): void {
    this.signals.push({ ...signal, signal_id: uuidv4() });
  }

  private makeSource(
    convId: string,
    msgId: string,
    role: 'user' | 'assistant',
    timestamp: string | number | null,
    excerpt: string,
  ): SourceReference {
    let ts: number | null = null;
    if (typeof timestamp === 'number') ts = timestamp;
    else if (typeof timestamp === 'string') ts = new Date(timestamp).getTime() / 1000;

    return {
      conversation_id: convId,
      message_id: msgId,
      author_role: role,
      timestamp: ts,
      excerpt: excerpt.slice(0, 300),
    };
  }

  private buildResult(): ExtractionResult {
    const signalsByDim: Record<LMEFDimension, number> = {
      factual_profile: 0,
      reasoning_style: 0,
      communication_profile: 0,
      knowledge_graph: 0,
      emotional_fingerprint: 0,
    };

    for (const s of this.signals) {
      signalsByDim[s.dimension]++;
    }

    return {
      schema_version: '1.0',
      source_type: 'chatgpt_export', // reusing the same type for compatibility
      user_id: this.userId,
      extracted_at: new Date().toISOString(),
      conversation_count: this.conversationCount,
      message_count: this.messageCount,
      signals: this.signals,
      extraction_errors: this.errors,
      stats: {
        signals_by_dimension: signalsByDim,
        conversations_processed: this.conversationCount,
        messages_processed: this.messageCount,
        user_messages: this.userMessageCount,
        assistant_messages: this.assistantMessageCount,
        skipped_nodes: 0,
      },
    };
  }
}
