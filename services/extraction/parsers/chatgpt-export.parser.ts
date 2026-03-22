import { v4 as uuidv4 } from 'uuid';
import {
  ChatGPTExport,
  ChatGPTConversation,
  ChatGPTMessage,
  ChatGPTContent,
  ExtractedSignal,
  ExtractionResult,
  ExtractionError,
  ExtractionStats,
  LMEFDimension,
  SourceReference,
} from './chatgpt-export.types';
import { ExtractionResultSchema } from '../schemas/extraction-intermediate.schema';

// ---------------------------------------------------------------------------
// Internal flat message structure used throughout the pipeline
// ---------------------------------------------------------------------------

interface FlatMessage {
  message: ChatGPTMessage;
  conversationId: string;
  conversationTitle: string;
}

// ---------------------------------------------------------------------------
// Occupation keywords
// ---------------------------------------------------------------------------

const OCCUPATION_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bi(?:'m| am) a(?:n)?\s+([\w\s]{2,30}?)(?:\s+at\b|\s+who\b|[,.]|$)/i, label: 'occupation' },
  { pattern: /\bmy (?:job|profession|career|work) is\s+([\w\s]{2,30})(?:[,.]|$)/i, label: 'occupation' },
  { pattern: /\bi work as a(?:n)?\s+([\w\s]{2,30})(?:[,.]|$)/i, label: 'occupation' },
  { pattern: /\bi(?:'m| am) (?:currently )?working as a(?:n)?\s+([\w\s]{2,30})(?:[,.]|$)/i, label: 'occupation' },
];

const LOCATION_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bi(?:'m| am) (?:from|in|based in|located in)\s+([A-Z][a-zA-Z\s]{2,40})(?:[,.]|$)/i, label: 'location' },
  { pattern: /\bi live in\s+([A-Z][a-zA-Z\s]{2,40})(?:[,.]|$)/i, label: 'location' },
  { pattern: /\bmy (?:city|country|town|state|location) is\s+([A-Z][a-zA-Z\s]{2,40})(?:[,.]|$)/i, label: 'location' },
];

const NAME_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bmy name is\s+([A-Z][a-z]{1,30})(?:\s+[A-Z][a-z]{1,30})?/i, label: 'name' },
  { pattern: /\byou can call me\s+([A-Z][a-z]{1,30})/i, label: 'name' },
  { pattern: /\bi(?:'m| am)\s+([A-Z][a-z]{1,30})(?:,|\s+and\b)/i, label: 'name' },
];

const AGE_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bi(?:'m| am)\s+(\d{1,3})\s+years? old/i, label: 'age_range' },
  { pattern: /\bmy age is\s+(\d{1,3})/i, label: 'age_range' },
  { pattern: /\b(\d{1,3})[-\s]year[-\s]old\b/i, label: 'age_range' },
];

const FAMILY_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bmy (wife|husband|partner|son|daughter|child(?:ren)?|mother|father|mom|dad|sister|brother|baby|infant|toddler)\b/i, label: 'family_context' },
  { pattern: /\bi have (?:a |[0-9]+ )?(kid|child(?:ren)?|son|daughter|baby|toddler)/i, label: 'family_context' },
  { pattern: /\bwe(?:'re| are) (?:expecting|pregnant|having a baby)/i, label: 'family_context' },
];

const HOBBY_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bi (?:love|enjoy|like|am into|am passionate about|hobby is|hobbies are)\s+([\w\s]{2,40})(?:[,.]|$)/i, label: 'hobby' },
  { pattern: /\bin my (?:free|spare) time,?\s+i\s+([\w\s]{2,40})(?:[,.]|$)/i, label: 'hobby' },
];

// ---------------------------------------------------------------------------
// Reasoning / communication keywords
// ---------------------------------------------------------------------------

const STEP_BY_STEP_PATTERNS = [
  /step[\s-]by[\s-]step/i,
  /walk me through/i,
  /break(?:ing)? (?:it|this|that|down)/i,
  /one (?:step|thing) at a time/i,
  /in (?:order|sequence)/i,
];

const ANALOGY_PATTERNS = [
  /(?:it['']s |this is )?like\s+(?:a |an |the )?[\w\s]{2,30}(?:[,.]|$)/i,
  /similar to\b/i,
  /analogy/i,
  /think of (?:it|this) as/i,
  /imagine (?:it |a |an )?(?:as |like )?/i,
];

const EXAMPLE_REQUEST_PATTERNS = [
  /(?:can you |please |could you )?(?:give|show|provide) me (?:an? |some )?examples?/i,
  /for (?:instance|example)/i,
  /like what\b/i,
  /such as\?/i,
];

const DEEP_DIVE_PATTERNS = [
  /why does\b/i,
  /why (?:is|are|do|does|would|should|can|could)\b/i,
  /how does\b/i,
  /how (?:is|are|do|does|would)\b/i,
  /what(?:'s| is) the (?:reason|cause|explanation|mechanism)/i,
  /explain\b/i,
  /tell me (?:more|about)\b/i,
  /elaborate\b/i,
];

const DECISION_PATTERN_KEYWORDS = [
  /should i\b/i,
  /(?:which|what) (?:is|would be) (?:better|best|worse|worst|the right)\b/i,
  /help me (?:decide|choose|pick|select)\b/i,
  /pros? and cons?\b/i,
  /trade[\s-]?off/i,
  /weigh(?:ing)? (?:the |my )?options?/i,
];

// ---------------------------------------------------------------------------
// Communication profile keywords
// ---------------------------------------------------------------------------

const FORMALITY_FORMAL_MARKERS = [
  /\b(?:therefore|thus|hence|consequently|furthermore|moreover|albeit|notwithstanding|pursuant|herein)\b/i,
  /\b(?:I would like to|could you please|I am writing to|kindly|respectfully)\b/i,
];

const FORMALITY_INFORMAL_MARKERS = [
  /\b(?:gonna|wanna|gotta|kinda|sorta|lol|lmao|haha|btw|idk|tbh|ngl|omg|wtf|bc|cuz|tho|yo|sup)\b/i,
  /[!]{2,}/,
];

const FRUSTRATION_PATTERNS = [
  /\b(?:frustrated|annoyed|upset|angry|disappointed|this is (?:wrong|broken|terrible|awful|useless))\b/i,
  /(?:not (?:working|helpful)|doesn't (?:work|make sense)|this is wrong|you're wrong|that's wrong)\b/i,
  /(?:stop|quit|give up|useless)/i,
];

const ENTHUSIASM_PATTERNS = [
  /\b(?:amazing|awesome|incredible|fantastic|love this|love it|this is great|this is perfect|thank you so much)\b/i,
  /[!]{2,}/,
  /😊|😃|🎉|❤️|👍/,
];

const UNCERTAINTY_PATTERNS = [
  /\b(?:i(?:'m| am) not sure|i don't know|not certain|uncertain|maybe|perhaps|might be|could be|i think|i believe|i guess)\b/i,
  /\?{2,}/,
];

// ---------------------------------------------------------------------------
// Topic / domain keywords for knowledge_graph
// ---------------------------------------------------------------------------

const DOMAIN_KEYWORD_MAP: Record<string, string[]> = {
  programming: [
    'code', 'coding', 'programming', 'software', 'developer', 'debug', 'function',
    'variable', 'algorithm', 'javascript', 'typescript', 'python', 'java', 'rust',
    'react', 'node', 'api', 'database', 'sql', 'git', 'github', 'deploy', 'backend',
    'frontend', 'fullstack', 'devops', 'docker', 'kubernetes', 'aws', 'gcp', 'azure',
  ],
  data_science: [
    'machine learning', 'deep learning', 'neural network', 'model', 'training',
    'dataset', 'feature', 'regression', 'classification', 'clustering', 'pandas',
    'numpy', 'tensorflow', 'pytorch', 'sklearn', 'data science', 'statistics',
    'probability', 'bayesian', 'nlp', 'computer vision',
  ],
  finance: [
    'investment', 'stock', 'portfolio', 'dividend', 'bond', 'equity', 'fund',
    'etf', 'crypto', 'bitcoin', 'budget', 'saving', 'tax', 'retirement', '401k',
    'ira', 'mortgage', 'loan', 'interest rate', 'inflation', 'economy', 'market',
  ],
  health: [
    'health', 'fitness', 'workout', 'exercise', 'diet', 'nutrition', 'sleep',
    'mental health', 'anxiety', 'depression', 'therapy', 'doctor', 'medication',
    'symptom', 'diagnosis', 'supplement', 'protein', 'calories', 'weight',
  ],
  writing: [
    'write', 'writing', 'essay', 'story', 'novel', 'blog', 'content', 'email',
    'draft', 'edit', 'proofread', 'grammar', 'style', 'tone', 'narrative', 'plot',
    'character', 'poem', 'poetry', 'article', 'copywriting',
  ],
  science: [
    'physics', 'chemistry', 'biology', 'astronomy', 'quantum', 'relativity',
    'evolution', 'genetics', 'dna', 'molecule', 'atom', 'experiment', 'hypothesis',
    'research', 'study', 'theory', 'scientific',
  ],
  philosophy: [
    'philosophy', 'ethics', 'moral', 'consciousness', 'existence', 'meaning',
    'free will', 'epistemology', 'metaphysics', 'stoicism', 'nihilism', 'virtue',
    'justice', 'truth', 'knowledge',
  ],
  productivity: [
    'productivity', 'habit', 'goal', 'routine', 'schedule', 'time management',
    'focus', 'distraction', 'pomodoro', 'todo', 'task', 'project management',
    'planning', 'workflow', 'systems',
  ],
  language: [
    'language', 'spanish', 'french', 'german', 'japanese', 'chinese', 'mandarin',
    'portuguese', 'italian', 'arabic', 'grammar', 'vocabulary', 'fluency',
    'translation', 'linguistics',
  ],
  legal: [
    'law', 'legal', 'contract', 'lawyer', 'attorney', 'litigation', 'court',
    'regulation', 'compliance', 'intellectual property', 'patent', 'trademark',
    'copyright', 'terms', 'liability',
  ],
};

// ---------------------------------------------------------------------------
// Emotional fingerprint helpers
// ---------------------------------------------------------------------------

const EMOTIONAL_TONE_PATTERNS: Record<string, RegExp[]> = {
  curious: [
    /\bwhy\b/i, /\bhow\b/i, /\bwhat if\b/i, /\bi wonder\b/i, /\bcurious\b/i, /\binteresting\b/i,
  ],
  anxious: [
    /\bworri(?:ed|es)\b/i, /\bnervous\b/i, /\bstressed\b/i, /\boverwhelmed\b/i,
    /\bscared\b/i, /\bafraid\b/i, /\bpanic\b/i,
  ],
  frustrated: FRUSTRATION_PATTERNS,
  enthusiastic: ENTHUSIASM_PATTERNS,
  uncertain: UNCERTAINTY_PATTERNS,
  grateful: [
    /\bthank(?:s| you)\b/i, /\bgrateful\b/i, /\bappreciate\b/i, /\bawesome help\b/i,
  ],
};

// ---------------------------------------------------------------------------
// Utility functions
// ---------------------------------------------------------------------------

function ageToRange(age: number): string {
  if (age < 18) return 'under_18';
  if (age < 25) return '18-24';
  if (age < 35) return '25-34';
  if (age < 45) return '35-44';
  if (age < 55) return '45-54';
  if (age < 65) return '55-64';
  return '65+';
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function countSentences(text: string): number {
  const sentences = text.split(/[.!?]+/).filter((s) => s.trim().length > 0);
  return Math.max(1, sentences.length);
}

function avgWordsPerSentence(text: string): number {
  return countWords(text) / countSentences(text);
}

function truncate(text: string, maxLen = 300): string {
  return text.length <= maxLen ? text : text.slice(0, maxLen - 3) + '...';
}

function makeSourceRef(
  message: ChatGPTMessage,
  conversationId: string,
  excerpt: string,
): SourceReference {
  return {
    conversation_id: conversationId,
    message_id: message.id,
    author_role: message.author.role,
    timestamp: message.create_time,
    excerpt: truncate(excerpt),
  };
}

// ---------------------------------------------------------------------------
// Main Parser Class
// ---------------------------------------------------------------------------

export class ChatGPTExportParser {
  private readonly errors: ExtractionError[] = [];

  constructor(private readonly userId: string) {}

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------

  /**
   * Main entry point. Accepts raw JSON string or already-parsed value.
   * Returns a validated ExtractionResult. Never throws — all errors are captured.
   */
  public parse(input: string | unknown): ExtractionResult {
    const conversations = this.parseRawInput(input);

    const allFlatMessages: FlatMessage[] = [];
    let skippedNodes = 0;
    let conversationsProcessed = 0;

    for (const conversation of conversations) {
      try {
        const msgs = this.getOrderedMessages(conversation);
        conversationsProcessed++;
        for (const msg of msgs) {
          allFlatMessages.push({
            message: msg,
            conversationId: conversation.conversation_id,
            conversationTitle: conversation.title,
          });
        }
      } catch (err) {
        this.errors.push({
          conversation_id: conversation.conversation_id,
          error_type: 'parse_error',
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }

    // Count message roles
    let userMessages = 0;
    let assistantMessages = 0;
    let messagesProcessed = 0;

    for (const fm of allFlatMessages) {
      messagesProcessed++;
      const role = fm.message.author.role;
      if (role === 'user') userMessages++;
      else if (role === 'assistant') assistantMessages++;
    }

    // Extract ChatGPT memories (user_context_message_data from metadata)
    const memorySignals = this.extractChatGPTMemories(conversations);

    // Extract conversation topics as knowledge signals
    const topicSignals = this.extractConversationTopics(conversations);

    // Run all signal extractors
    const signals: ExtractedSignal[] = [
      ...this.extractFactualProfile(allFlatMessages),
      ...this.extractReasoningStyle(allFlatMessages),
      ...this.extractCommunicationProfile(allFlatMessages),
      ...this.extractKnowledgeGraph(allFlatMessages),
      ...this.extractEmotionalFingerprint(allFlatMessages),
      ...memorySignals,
      ...topicSignals,
    ];

    // Build stats
    const signalsByDimension: Record<LMEFDimension, number> = {
      factual_profile: 0,
      reasoning_style: 0,
      communication_profile: 0,
      knowledge_graph: 0,
      emotional_fingerprint: 0,
    };
    for (const sig of signals) {
      signalsByDimension[sig.dimension]++;
    }

    const stats: ExtractionStats = {
      signals_by_dimension: signalsByDimension,
      conversations_processed: conversationsProcessed,
      messages_processed: messagesProcessed,
      user_messages: userMessages,
      assistant_messages: assistantMessages,
      skipped_nodes: skippedNodes,
    };

    const result: ExtractionResult = {
      schema_version: '1.0',
      source_type: 'chatgpt_export',
      user_id: this.userId,
      extracted_at: new Date().toISOString(),
      conversation_count: conversations.length,
      message_count: messagesProcessed,
      signals,
      extraction_errors: this.errors,
      stats,
    };

    // Validate with Zod — capture schema violations rather than throwing
    const parsed = ExtractionResultSchema.safeParse(result);
    if (!parsed.success) {
      this.errors.push({
        error_type: 'schema_violation',
        message: parsed.error.message,
      });
      // Return the result even if schema validation failed so callers get data
      result.extraction_errors = this.errors;
    }

    return result;
  }

  // -------------------------------------------------------------------------
  // Private Parsing Pipeline
  // -------------------------------------------------------------------------

  private parseRawInput(input: string | unknown): ChatGPTExport {
    let data: unknown;

    if (typeof input === 'string') {
      try {
        data = JSON.parse(input);
      } catch (err) {
        this.errors.push({
          error_type: 'parse_error',
          message: `Failed to parse JSON input: ${err instanceof Error ? err.message : String(err)}`,
        });
        return [];
      }
    } else {
      data = input;
    }

    if (!Array.isArray(data)) {
      this.errors.push({
        error_type: 'invalid_content',
        message: `Expected top-level array, got ${typeof data}`,
      });
      return [];
    }

    const conversations: ChatGPTExport = [];
    for (let i = 0; i < data.length; i++) {
      const item = data[i];
      if (!this.isValidConversation(item)) {
        this.errors.push({
          conversation_id: (item as Record<string, unknown>)?.conversation_id as string | undefined,
          error_type: 'missing_field',
          message: `Conversation at index ${i} is missing required fields or malformed`,
        });
        continue;
      }
      conversations.push(item as ChatGPTConversation);
    }

    return conversations;
  }

  private isValidConversation(item: unknown): boolean {
    if (!item || typeof item !== 'object') return false;
    const c = item as Record<string, unknown>;
    return (
      typeof c.conversation_id === 'string' &&
      typeof c.mapping === 'object' &&
      c.mapping !== null
    );
  }

  /**
   * Walk mapping nodes in BFS order from the root node.
   * Skips null messages, system messages, and tool messages unless relevant.
   */
  private getOrderedMessages(conversation: ChatGPTConversation): ChatGPTMessage[] {
    const mapping = conversation.mapping;
    if (!mapping) return [];

    // Find root node (node with no parent or parent not in mapping)
    let rootId: string | null = null;
    for (const [nodeId, node] of Object.entries(mapping)) {
      if (!node.parent || !mapping[node.parent]) {
        rootId = nodeId;
        break;
      }
    }

    if (!rootId) {
      // Fallback: find node with null parent
      for (const [nodeId, node] of Object.entries(mapping)) {
        if (node.parent === null) {
          rootId = nodeId;
          break;
        }
      }
    }

    if (!rootId) return [];

    // BFS traversal following current conversation thread via current_node
    // We do a simple linear walk: follow the path from root to current_node
    const pathToCurrentNode = this.getPathToNode(
      mapping,
      rootId,
      conversation.current_node,
    );

    const messages: ChatGPTMessage[] = [];
    for (const nodeId of pathToCurrentNode) {
      const node = mapping[nodeId];
      if (!node) continue;
      if (!node.message) continue;
      if (!node.message.content) continue;
      const role = node.message.author?.role;
      if (!role || role === 'system') continue;
      messages.push(node.message);
    }

    return messages;
  }

  /**
   * Trace path from startId to targetId through parent links.
   * Returns ordered array of node IDs from root → target.
   */
  private getPathToNode(
    mapping: Record<string, import('./chatgpt-export.types').ChatGPTNode>,
    _startId: string,
    targetId: string,
  ): string[] {
    const path: string[] = [];
    let current: string | null = targetId;

    while (current && mapping[current]) {
      path.unshift(current);
      const node = mapping[current];
      if (!node.parent || !mapping[node.parent]) break;
      current = node.parent;
    }

    return path;
  }

  private extractTextFromContent(content: ChatGPTContent | null): string {
    if (!content) return '';
    if (!content.parts || !Array.isArray(content.parts)) return '';

    const textParts: string[] = [];
    for (const part of content.parts) {
      if (typeof part === 'string') {
        textParts.push(part);
      } else if (part && typeof part === 'object') {
        // Handle multimodal parts — extract text field if available
        const p = part as Record<string, unknown>;
        if (typeof p.text === 'string') textParts.push(p.text);
        else if (typeof p.content === 'string') textParts.push(p.content);
      }
    }

    return textParts.join(' ').trim();
  }

  // -------------------------------------------------------------------------
  // Signal Extractor: factual_profile
  // -------------------------------------------------------------------------

  private extractFactualProfile(messages: FlatMessage[]): ExtractedSignal[] {
    const signals: ExtractedSignal[] = [];

    // Accumulators: sub_dimension → best match per type
    const occupation: Array<{ value: string; source: SourceReference; evidence: string }> = [];
    const location: Array<{ value: string; source: SourceReference; evidence: string }> = [];
    const names: Array<{ value: string; source: SourceReference; evidence: string }> = [];
    const ages: Array<{ value: string; source: SourceReference; evidence: string }> = [];
    const familyContexts: Array<{ value: string; source: SourceReference; evidence: string }> = [];
    const hobbies: Array<{ value: string; source: SourceReference; evidence: string }> = [];

    for (const fm of messages) {
      if (fm.message.author.role !== 'user') continue;
      const text = this.extractTextFromContent(fm.message.content);
      if (!text) continue;

      // Occupation
      for (const { pattern } of OCCUPATION_PATTERNS) {
        const match = pattern.exec(text);
        if (match && match[1]) {
          occupation.push({
            value: match[1].trim().toLowerCase(),
            source: makeSourceRef(fm.message, fm.conversationId, text),
            evidence: match[0].trim(),
          });
          break;
        }
      }

      // Location
      for (const { pattern } of LOCATION_PATTERNS) {
        const match = pattern.exec(text);
        if (match && match[1]) {
          location.push({
            value: match[1].trim(),
            source: makeSourceRef(fm.message, fm.conversationId, text),
            evidence: match[0].trim(),
          });
          break;
        }
      }

      // Name
      for (const { pattern } of NAME_PATTERNS) {
        const match = pattern.exec(text);
        if (match && match[1]) {
          names.push({
            value: match[1].trim(),
            source: makeSourceRef(fm.message, fm.conversationId, text),
            evidence: match[0].trim(),
          });
          break;
        }
      }

      // Age
      for (const { pattern } of AGE_PATTERNS) {
        const match = pattern.exec(text);
        if (match && match[1]) {
          const age = parseInt(match[1], 10);
          if (!isNaN(age) && age > 0 && age < 130) {
            ages.push({
              value: ageToRange(age),
              source: makeSourceRef(fm.message, fm.conversationId, text),
              evidence: match[0].trim(),
            });
          }
          break;
        }
      }

      // Family context
      for (const { pattern } of FAMILY_PATTERNS) {
        const match = pattern.exec(text);
        if (match && match[1]) {
          familyContexts.push({
            value: match[1].trim().toLowerCase(),
            source: makeSourceRef(fm.message, fm.conversationId, text),
            evidence: match[0].trim(),
          });
          break;
        }
      }

      // Hobby
      for (const { pattern } of HOBBY_PATTERNS) {
        const match = pattern.exec(text);
        if (match && match[1]) {
          hobbies.push({
            value: match[1].trim().toLowerCase(),
            source: makeSourceRef(fm.message, fm.conversationId, text),
            evidence: match[0].trim(),
          });
          break;
        }
      }
    }

    // Build signals from accumulators (deduplicate by value)
    if (occupation.length > 0) {
      const best = this.mostFrequentValue(occupation);
      signals.push(
        this.buildSignal('factual_profile', 'occupation', best.value, 0.75, best.sources, 'pattern_match', best.evidence),
      );
    }

    if (location.length > 0) {
      const best = this.mostFrequentValue(location);
      signals.push(
        this.buildSignal('factual_profile', 'location', best.value, 0.7, best.sources, 'pattern_match', best.evidence),
      );
    }

    if (names.length > 0) {
      const best = this.mostFrequentValue(names);
      signals.push(
        this.buildSignal('factual_profile', 'name', best.value, 0.8, best.sources, 'pattern_match', best.evidence),
      );
    }

    if (ages.length > 0) {
      const best = this.mostFrequentValue(ages);
      signals.push(
        this.buildSignal('factual_profile', 'age_range', best.value, 0.85, best.sources, 'pattern_match', best.evidence),
      );
    }

    if (familyContexts.length > 0) {
      const allValues = familyContexts.map((f) => f.value);
      const uniqueFamilyValues = [...new Set(allValues)];
      const allSources = familyContexts.map((f) => f.source);
      const allEvidence = familyContexts.map((f) => f.evidence);
      signals.push(
        this.buildSignal('factual_profile', 'family_context', uniqueFamilyValues, 0.7, allSources, 'pattern_match', allEvidence),
      );
    }

    if (hobbies.length > 0) {
      const allValues = hobbies.map((h) => h.value);
      const uniqueHobbies = [...new Set(allValues)];
      const allSources = hobbies.map((h) => h.source);
      const allEvidence = hobbies.map((h) => h.evidence);
      signals.push(
        this.buildSignal('factual_profile', 'hobby', uniqueHobbies, 0.65, allSources, 'keyword_detection', allEvidence),
      );
    }

    return signals;
  }

  // -------------------------------------------------------------------------
  // Signal Extractor: reasoning_style
  // -------------------------------------------------------------------------

  private extractReasoningStyle(messages: FlatMessage[]): ExtractedSignal[] {
    const signals: ExtractedSignal[] = [];

    const userMessages = messages.filter((fm) => fm.message.author.role === 'user');
    if (userMessages.length === 0) return signals;

    let stepByStepCount = 0;
    let analogyCount = 0;
    let exampleRequestCount = 0;
    let deepDiveCount = 0;
    let decisionCount = 0;
    let totalWords = 0;
    let questionCount = 0;

    const stepByStepSources: SourceReference[] = [];
    const stepByStepEvidence: string[] = [];
    const analogySources: SourceReference[] = [];
    const analogyEvidence: string[] = [];
    const exampleSources: SourceReference[] = [];
    const exampleEvidence: string[] = [];
    const deepDiveSources: SourceReference[] = [];
    const deepDiveEvidence: string[] = [];
    const decisionSources: SourceReference[] = [];
    const decisionEvidence: string[] = [];

    for (const fm of userMessages) {
      const text = this.extractTextFromContent(fm.message.content);
      if (!text) continue;

      const words = countWords(text);
      totalWords += words;

      if (text.includes('?')) questionCount++;

      // Step by step
      for (const pattern of STEP_BY_STEP_PATTERNS) {
        const match = pattern.exec(text);
        if (match) {
          stepByStepCount++;
          stepByStepSources.push(makeSourceRef(fm.message, fm.conversationId, text));
          stepByStepEvidence.push(match[0]);
          break;
        }
      }

      // Analogy
      for (const pattern of ANALOGY_PATTERNS) {
        const match = pattern.exec(text);
        if (match) {
          analogyCount++;
          analogySources.push(makeSourceRef(fm.message, fm.conversationId, text));
          analogyEvidence.push(match[0]);
          break;
        }
      }

      // Example requests
      for (const pattern of EXAMPLE_REQUEST_PATTERNS) {
        const match = pattern.exec(text);
        if (match) {
          exampleRequestCount++;
          exampleSources.push(makeSourceRef(fm.message, fm.conversationId, text));
          exampleEvidence.push(match[0]);
          break;
        }
      }

      // Deep dive
      for (const pattern of DEEP_DIVE_PATTERNS) {
        const match = pattern.exec(text);
        if (match) {
          deepDiveCount++;
          deepDiveSources.push(makeSourceRef(fm.message, fm.conversationId, text));
          deepDiveEvidence.push(match[0]);
          break;
        }
      }

      // Decision seeking
      for (const pattern of DECISION_PATTERN_KEYWORDS) {
        const match = pattern.exec(text);
        if (match) {
          decisionCount++;
          decisionSources.push(makeSourceRef(fm.message, fm.conversationId, text));
          decisionEvidence.push(match[0]);
          break;
        }
      }
    }

    const total = userMessages.length;
    const avgWords = totalWords / total;
    const questionRatio = questionCount / total;

    // Step-by-step preference
    const stepRatio = stepByStepCount / total;
    if (stepRatio > 0 || total >= 3) {
      const dummySource: SourceReference = stepByStepSources[0] ?? this.makeSyntheticSource(userMessages[0], 'prefers_step_by_step');
      signals.push(
        this.buildSignal(
          'reasoning_style',
          'prefers_step_by_step',
          stepRatio > 0.1,
          Math.min(0.9, 0.4 + stepRatio * 3),
          stepByStepSources.length > 0 ? stepByStepSources : [dummySource],
          'keyword_detection',
          stepByStepEvidence,
        ),
      );
    }

    // Uses analogies
    if (analogyCount > 0) {
      signals.push(
        this.buildSignal(
          'reasoning_style',
          'uses_analogies',
          analogyCount / total > 0.1,
          Math.min(0.85, 0.4 + (analogyCount / total) * 3),
          analogySources,
          'keyword_detection',
          analogyEvidence,
        ),
      );
    }

    // Asks for examples
    if (exampleRequestCount > 0) {
      signals.push(
        this.buildSignal(
          'reasoning_style',
          'asks_for_examples',
          exampleRequestCount / total > 0.1,
          Math.min(0.85, 0.4 + (exampleRequestCount / total) * 3),
          exampleSources,
          'keyword_detection',
          exampleEvidence,
        ),
      );
    }

    // Question complexity: based on avg words per message and deep-dive ratio
    const deepDiveRatio = deepDiveCount / total;
    let complexityLevel: string;
    if (avgWords > 80 && deepDiveRatio > 0.3) complexityLevel = 'high';
    else if (avgWords > 40 || deepDiveRatio > 0.15) complexityLevel = 'medium';
    else complexityLevel = 'low';

    const dummyComplexitySource: SourceReference = deepDiveSources[0] ?? this.makeSyntheticSource(userMessages[0], 'question_complexity');
    signals.push(
      this.buildSignal(
        'reasoning_style',
        'question_complexity',
        complexityLevel,
        0.6,
        deepDiveSources.length > 0 ? deepDiveSources : [dummyComplexitySource],
        'heuristic',
        deepDiveEvidence.length > 0 ? deepDiveEvidence : [`avg_words_per_message:${avgWords.toFixed(1)}`],
      ),
    );

    // Decision pattern
    if (decisionCount > 0) {
      signals.push(
        this.buildSignal(
          'reasoning_style',
          'decision_pattern',
          'seeks_comparison',
          Math.min(0.85, 0.5 + (decisionCount / total) * 2),
          decisionSources,
          'keyword_detection',
          decisionEvidence,
        ),
      );
    }

    // Question ratio signal
    signals.push(
      this.buildSignal(
        'reasoning_style',
        'question_ratio',
        parseFloat(questionRatio.toFixed(3)),
        0.75,
        [this.makeSyntheticSource(userMessages[0], 'question_ratio')],
        'frequency_analysis',
        [`${questionCount} question messages out of ${total}`],
      ),
    );

    // Avg message length
    signals.push(
      this.buildSignal(
        'reasoning_style',
        'avg_message_length_words',
        parseFloat(avgWords.toFixed(1)),
        0.8,
        [this.makeSyntheticSource(userMessages[0], 'avg_message_length_words')],
        'heuristic',
        [`total_words:${totalWords} over ${total} messages`],
      ),
    );

    return signals;
  }

  // -------------------------------------------------------------------------
  // Signal Extractor: communication_profile
  // -------------------------------------------------------------------------

  private extractCommunicationProfile(messages: FlatMessage[]): ExtractedSignal[] {
    const signals: ExtractedSignal[] = [];

    const userMessages = messages.filter((fm) => fm.message.author.role === 'user');
    if (userMessages.length === 0) return signals;

    let formalScore = 0;
    let informalScore = 0;
    let totalSentences = 0;
    let totalWords = 0;

    const allTexts: string[] = [];

    for (const fm of userMessages) {
      const text = this.extractTextFromContent(fm.message.content);
      if (!text) continue;
      allTexts.push(text);

      totalWords += countWords(text);
      totalSentences += countSentences(text);

      for (const pattern of FORMALITY_FORMAL_MARKERS) {
        if (pattern.test(text)) { formalScore++; break; }
      }
      for (const pattern of FORMALITY_INFORMAL_MARKERS) {
        if (pattern.test(text)) { informalScore++; break; }
      }
    }

    const total = userMessages.length;
    const combinedText = allTexts.join(' ');

    // Formality
    const formalityRatio = formalScore / total;
    const informalityRatio = informalScore / total;
    let formalityLevel: string;
    if (formalityRatio > 0.2 && formalityRatio > informalityRatio) formalityLevel = 'formal';
    else if (informalityRatio > 0.2) formalityLevel = 'informal';
    else formalityLevel = 'neutral';

    const dummyFormalSource = this.makeSyntheticSource(userMessages[0], 'formality_level');
    signals.push(
      this.buildSignal(
        'communication_profile',
        'formality_level',
        formalityLevel,
        0.65,
        [dummyFormalSource],
        'heuristic',
        [`formal_messages:${formalScore}, informal_messages:${informalScore}, total:${total}`],
      ),
    );

    // Vocabulary richness (type-token ratio approximation)
    const allWords = combinedText.toLowerCase().split(/\s+/).filter(Boolean);
    const uniqueWords = new Set(allWords);
    const ttr = allWords.length > 0 ? uniqueWords.size / allWords.length : 0;
    let vocabRichness: string;
    if (ttr > 0.7) vocabRichness = 'high';
    else if (ttr > 0.4) vocabRichness = 'medium';
    else vocabRichness = 'low';

    signals.push(
      this.buildSignal(
        'communication_profile',
        'vocabulary_richness',
        vocabRichness,
        0.6,
        [this.makeSyntheticSource(userMessages[0], 'vocabulary_richness')],
        'heuristic',
        [`type_token_ratio:${ttr.toFixed(3)}, unique_words:${uniqueWords.size}, total_words:${allWords.length}`],
      ),
    );

    // Avg sentence length
    const avgSentLen = totalSentences > 0 ? totalWords / totalSentences : 0;
    signals.push(
      this.buildSignal(
        'communication_profile',
        'avg_sentence_length',
        parseFloat(avgSentLen.toFixed(1)),
        0.7,
        [this.makeSyntheticSource(userMessages[0], 'avg_sentence_length')],
        'heuristic',
        [`avg_words_per_sentence:${avgSentLen.toFixed(1)}`],
      ),
    );

    // Punctuation / sentence ending style
    const exclamationCount = (combinedText.match(/!/g) || []).length;
    const questionCount = (combinedText.match(/\?/g) || []).length;
    const totalPunct = exclamationCount + questionCount;
    signals.push(
      this.buildSignal(
        'communication_profile',
        'punctuation_expressiveness',
        parseFloat((totalPunct / Math.max(1, total)).toFixed(2)),
        0.55,
        [this.makeSyntheticSource(userMessages[0], 'punctuation_expressiveness')],
        'frequency_analysis',
        [`exclamation_marks:${exclamationCount}, question_marks:${questionCount}`],
      ),
    );

    // Message length consistency (std dev approximation via range)
    const msgWordCounts = userMessages.map((fm) => countWords(this.extractTextFromContent(fm.message.content)));
    const minW = Math.min(...msgWordCounts);
    const maxW = Math.max(...msgWordCounts);
    const rangeW = maxW - minW;
    const consistencyLabel = rangeW < 20 ? 'consistent' : rangeW < 80 ? 'variable' : 'highly_variable';

    signals.push(
      this.buildSignal(
        'communication_profile',
        'message_length_consistency',
        consistencyLabel,
        0.6,
        [this.makeSyntheticSource(userMessages[0], 'message_length_consistency')],
        'heuristic',
        [`min_words:${minW}, max_words:${maxW}, range:${rangeW}`],
      ),
    );

    return signals;
  }

  // -------------------------------------------------------------------------
  // Signal Extractor: knowledge_graph
  // -------------------------------------------------------------------------

  private extractKnowledgeGraph(messages: FlatMessage[]): ExtractedSignal[] {
    const signals: ExtractedSignal[] = [];

    const userMessages = messages.filter((fm) => fm.message.author.role === 'user');
    if (userMessages.length === 0) return signals;

    // Accumulate domain hit counts
    const domainHits: Record<string, { count: number; sources: SourceReference[]; evidence: string[] }> = {};

    for (const [domain, keywords] of Object.entries(DOMAIN_KEYWORD_MAP)) {
      domainHits[domain] = { count: 0, sources: [], evidence: [] };
    }

    for (const fm of userMessages) {
      const text = this.extractTextFromContent(fm.message.content);
      if (!text) continue;
      const lowerText = text.toLowerCase();

      for (const [domain, keywords] of Object.entries(DOMAIN_KEYWORD_MAP)) {
        for (const kw of keywords) {
          if (lowerText.includes(kw.toLowerCase())) {
            domainHits[domain].count++;
            if (domainHits[domain].sources.length < 5) {
              domainHits[domain].sources.push(makeSourceRef(fm.message, fm.conversationId, text));
              domainHits[domain].evidence.push(kw);
            }
            break; // One hit per message per domain
          }
        }
      }
    }

    const total = userMessages.length;

    // Build signals for domains with meaningful hits
    const domainAffinities: Array<{ domain: string; ratio: number }> = [];
    for (const [domain, data] of Object.entries(domainHits)) {
      if (data.count === 0) continue;
      const ratio = data.count / total;
      domainAffinities.push({ domain, ratio });

      const confidence = Math.min(0.9, 0.3 + ratio * 2);
      signals.push(
        this.buildSignal(
          'knowledge_graph',
          `topic_affinity:${domain}`,
          parseFloat(ratio.toFixed(3)),
          confidence,
          data.sources,
          'frequency_analysis',
          data.evidence,
        ),
      );
    }

    // Primary domain (highest affinity)
    if (domainAffinities.length > 0) {
      domainAffinities.sort((a, b) => b.ratio - a.ratio);
      const topDomains = domainAffinities.slice(0, 3).map((d) => d.domain);

      const topDomainData = domainHits[topDomains[0]];
      signals.push(
        this.buildSignal(
          'knowledge_graph',
          'primary_domains',
          topDomains,
          0.7,
          topDomainData.sources.length > 0
            ? topDomainData.sources
            : [this.makeSyntheticSource(userMessages[0], 'primary_domains')],
          'frequency_analysis',
          topDomains,
        ),
      );
    }

    // Breadth of domains engaged
    const engagedDomainCount = domainAffinities.length;
    let breadth: string;
    if (engagedDomainCount >= 6) breadth = 'generalist';
    else if (engagedDomainCount >= 3) breadth = 'multi_disciplinary';
    else if (engagedDomainCount >= 1) breadth = 'specialist';
    else breadth = 'unknown';

    signals.push(
      this.buildSignal(
        'knowledge_graph',
        'breadth',
        breadth,
        0.65,
        domainAffinities.length > 0 && domainHits[domainAffinities[0].domain]
          ? domainHits[domainAffinities[0].domain].sources
          : [],
        'frequency_analysis',
        [breadth],
      ),
    );

    // Emit per-domain signals
    for (const da of domainAffinities) {
      const domainData = domainHits[da.domain];
      signals.push(
        this.buildSignal(
          'knowledge_graph',
          `topic_affinity_${da.domain}`,
          da.ratio,
          0.6,
          domainData.sources.length > 0
            ? domainData.sources
            : [this.makeSyntheticSource(userMessages[0], `topic_affinity_${da.domain}`)],
          'frequency_analysis',
          domainData.sources.map((s: SourceReference) => s.excerpt),
        ),
      );
    }

    return signals;
  }

  // -------------------------------------------------------------------------
  // Signal Extractor: emotional_fingerprint
  // -------------------------------------------------------------------------

  private extractEmotionalFingerprint(messages: FlatMessage[]): ExtractedSignal[] {
    const signals: ExtractedSignal[] = [];

    const userMessages = messages.filter((m) => m.message.author.role === 'user');
    if (userMessages.length === 0) return signals;

    const emotionPatterns: Record<string, RegExp[]> = {
      curious: [/\bi(?:'m| am) curious\b/i, /\bi wonder\b/i, /\bhow does\b/i, /\bwhy does\b/i, /\bcan you explain\b/i, /\btell me more\b/i],
      anxious: [/\bi(?:'m| am) worried\b/i, /\bi(?:'m| am) anxious\b/i, /\bi(?:'m| am) stressed\b/i, /\bwhat if\b/i, /\bi(?:'m| am) afraid\b/i],
      frustrated: [/\bi(?:'m| am) frustrated\b/i, /\bthis is frustrating\b/i, /\bi(?:'m| am) stuck\b/i, /\bdoesn'?t work\b/i, /\bi can'?t\b/i],
      enthusiastic: [/\bthis is (great|awesome|amazing|exciting)\b/i, /\bi love\b/i, /\bso cool\b/i, /\bfantastic\b/i, /\bbrilliant\b/i, /!/],
      uncertain: [/\bi(?:'m| am) not sure\b/i, /\bmaybe\b/i, /\bperhaps\b/i, /\bi think\b/i, /\bnot certain\b/i],
      grateful: [/\bthank(?:s| you)\b/i, /\bappreciate\b/i, /\bhelpful\b/i, /\bthat(?:'s| is) great\b/i],
    };

    const emotionCounts: Record<string, { count: number; sources: SourceReference[]; evidence: string[] }> = {};
    for (const emotion of Object.keys(emotionPatterns)) {
      emotionCounts[emotion] = { count: 0, sources: [], evidence: [] };
    }

    for (const fm of userMessages) {
      const text = this.extractTextFromContent(fm.message.content);
      if (!text) continue;

      for (const [emotion, patterns] of Object.entries(emotionPatterns)) {
        for (const pattern of patterns) {
          if (pattern.test(text)) {
            emotionCounts[emotion].count++;
            if (emotionCounts[emotion].sources.length < 5) {
              emotionCounts[emotion].sources.push({
                conversation_id: fm.conversationId,
                message_id: fm.message.id,
                author_role: fm.message.author.role,
                timestamp: fm.message.create_time,
                excerpt: text.slice(0, 300),
              });
              emotionCounts[emotion].evidence.push(text.slice(0, 200));
            }
            break;
          }
        }
      }
    }

    const totalMessages = userMessages.length;

    for (const [emotion, data] of Object.entries(emotionCounts)) {
      if (data.count === 0) continue;

      const ratio = data.count / totalMessages;
      signals.push(
        this.buildSignal(
          'emotional_fingerprint',
          emotion,
          ratio,
          Math.min(0.7 + ratio * 0.3, 1.0),
          data.sources.length > 0
            ? data.sources
            : [this.makeSyntheticSource(userMessages[0], emotion)],
          'keyword_detection',
          data.evidence,
        ),
      );
    }

    return signals;
  }

  // -------------------------------------------------------------------------
  // Utility methods
  // -------------------------------------------------------------------------

  private buildSignal(
    dimension: LMEFDimension,
    sub_dimension: string,
    value: string | number | boolean | string[],
    confidence: number,
    sources: SourceReference[],
    extraction_method: ExtractedSignal['extraction_method'],
    raw_evidence: string[],
  ): ExtractedSignal {
    return {
      signal_id: uuidv4(),
      dimension,
      sub_dimension,
      value,
      confidence,
      sources,
      extraction_method,
      raw_evidence,
    };
  }

  private makeSyntheticSource(fm: FlatMessage, label: string): SourceReference {
    return {
      conversation_id: fm?.conversationId ?? 'unknown',
      message_id: fm?.message.id ?? 'unknown',
      author_role: fm?.message.author.role ?? 'user',
      timestamp: fm?.message.create_time ?? null,
      excerpt: `[Synthetic source for ${label}]`,
    };
  }

  private mostFrequentValue(
    items: Array<{ value: string; source: SourceReference; evidence: string }>,
  ): { value: string; sources: SourceReference[]; evidence: string[] } {
    const freq = new Map<string, { count: number; sources: SourceReference[]; evidence: string[] }>();

    for (const item of items) {
      const lower = item.value.toLowerCase().trim();
      const existing = freq.get(lower) ?? { count: 0, sources: [], evidence: [] };
      existing.count++;
      if (existing.sources.length < 5) existing.sources.push(item.source);
      if (existing.evidence.length < 5) existing.evidence.push(item.evidence);
      freq.set(lower, existing);
    }

    let best = { value: items[0].value, sources: [items[0].source], evidence: [items[0].evidence] };
    let bestCount = 0;

    for (const [val, data] of freq.entries()) {
      if (data.count > bestCount) {
        bestCount = data.count;
        best = { value: val, sources: data.sources, evidence: data.evidence };
      }
    }

    return best;
  }

  // -------------------------------------------------------------------------
  // Signal Extractor: ChatGPT Memories (user_context_message_data)
  // -------------------------------------------------------------------------

  private extractChatGPTMemories(conversations: ChatGPTExport): ExtractedSignal[] {
    const signals: ExtractedSignal[] = [];
    let aboutUser: string | null = null;
    let aboutModel: string | null = null;

    // Find the first conversation with user_context_message_data
    for (const conv of conversations) {
      if (aboutUser && aboutModel) break;
      for (const [, node] of Object.entries(conv.mapping)) {
        const meta = (node.message as any)?.metadata;
        if (!meta?.user_context_message_data) continue;

        const ucmd = meta.user_context_message_data;
        if (ucmd.about_user_message && !aboutUser) {
          aboutUser = ucmd.about_user_message;
        }
        if (ucmd.about_model_message && !aboutModel) {
          aboutModel = ucmd.about_model_message;
        }
        if (aboutUser && aboutModel) break;
      }
    }

    // Parse "about_user_message" — these are ChatGPT's stored memories about the user
    if (aboutUser) {
      const lines = aboutUser.split('\n').map((l: string) => l.trim()).filter((l: string) => l.length > 0);
      for (const line of lines) {
        // Parse "Key: Value" format
        const colonMatch = line.match(/^(.+?):\s*(.+)$/);
        if (colonMatch) {
          const key = colonMatch[1].toLowerCase().trim();
          const val = colonMatch[2].trim();

          if (key.includes('name') || key.includes('preferred name')) {
            signals.push(this.buildSignal(
              'factual_profile', 'preferred_name', val, 0.95,
              [{ conversation_id: 'chatgpt_memory', message_id: 'user_context', author_role: 'system', timestamp: null, excerpt: line }],
              'direct_export', [line],
            ));
          } else if (key.includes('role') || key.includes('job') || key.includes('occupation') || key.includes('work')) {
            signals.push(this.buildSignal(
              'factual_profile', 'role', val, 0.9,
              [{ conversation_id: 'chatgpt_memory', message_id: 'user_context', author_role: 'system', timestamp: null, excerpt: line }],
              'direct_export', [line],
            ));
          } else {
            // Generic memory entry
            signals.push(this.buildSignal(
              'factual_profile', key.replace(/\s+/g, '_'), val, 0.85,
              [{ conversation_id: 'chatgpt_memory', message_id: 'user_context', author_role: 'system', timestamp: null, excerpt: line }],
              'direct_export', [line],
            ));
          }
        } else if (line.length > 3) {
          // Non key:value — store as a generic memory
          signals.push(this.buildSignal(
            'factual_profile', 'memory', line, 0.8,
            [{ conversation_id: 'chatgpt_memory', message_id: 'user_context', author_role: 'system', timestamp: null, excerpt: line }],
            'direct_export', [line],
          ));
        }
      }
    }

    // Parse "about_model_message" — the user's preferred AI communication style
    if (aboutModel) {
      signals.push(this.buildSignal(
        'communication_profile', 'preferred_ai_style', aboutModel, 0.95,
        [{ conversation_id: 'chatgpt_memory', message_id: 'model_context', author_role: 'system', timestamp: null, excerpt: aboutModel.slice(0, 300) }],
        'direct_export', [aboutModel],
      ));

      // Extract individual style preferences
      const styleFragments = aboutModel.split(/[.;]/).map((s: string) => s.trim()).filter((s: string) => s.length > 5);
      for (const fragment of styleFragments) {
        const lf = fragment.toLowerCase();
        if (lf.includes('tone') || lf.includes('formal') || lf.includes('casual') || lf.includes('professional')) {
          signals.push(this.buildSignal(
            'communication_profile', 'tone_preference', fragment, 0.9,
            [{ conversation_id: 'chatgpt_memory', message_id: 'model_context', author_role: 'system', timestamp: null, excerpt: fragment }],
            'direct_export', [fragment],
          ));
        }
        if (lf.includes('humor') || lf.includes('funny') || lf.includes('joke') || lf.includes('witty') || lf.includes('clever')) {
          signals.push(this.buildSignal(
            'communication_profile', 'humor_preference', fragment, 0.9,
            [{ conversation_id: 'chatgpt_memory', message_id: 'model_context', author_role: 'system', timestamp: null, excerpt: fragment }],
            'direct_export', [fragment],
          ));
        }
        if (lf.includes('point') || lf.includes('concise') || lf.includes('brief') || lf.includes('detail')) {
          signals.push(this.buildSignal(
            'communication_profile', 'verbosity_preference', fragment, 0.9,
            [{ conversation_id: 'chatgpt_memory', message_id: 'model_context', author_role: 'system', timestamp: null, excerpt: fragment }],
            'direct_export', [fragment],
          ));
        }
      }
    }

    return signals;
  }

  // -------------------------------------------------------------------------
  // Signal Extractor: Conversation Topics → Knowledge Graph
  // -------------------------------------------------------------------------

  private extractConversationTopics(conversations: ChatGPTExport): ExtractedSignal[] {
    const signals: ExtractedSignal[] = [];

    // Collect all conversation titles
    const titles = conversations
      .map(c => c.title)
      .filter(t => t && t !== 'New chat' && t.length > 2);

    if (titles.length === 0) return signals;

    // Categorize topics by keyword patterns
    const topicCategories: Record<string, { pattern: RegExp; titles: string[] }> = {
      programming: { pattern: /\b(code|coding|python|javascript|typescript|react|node|api|git|debug|deploy|sql|html|css|docker|aws|backend|frontend|database|algorithm|function|variable|bug)\b/i, titles: [] },
      ai_ml: { pattern: /\b(ai|artificial intelligence|machine learning|ml|llm|gpt|chatgpt|claude|neural|deep learning|nlp|model|prompt|training|fine.?tun|embedding|transformer)\b/i, titles: [] },
      product_management: { pattern: /\b(product|feature|roadmap|sprint|agile|scrum|okr|kpi|stakeholder|user.?story|backlog|priorit|requirement|spec)\b/i, titles: [] },
      cybersecurity: { pattern: /\b(security|cyber|hack|vulnerability|exploit|firewall|encryption|malware|phishing|breach|authentication|sentinel|threat)\b/i, titles: [] },
      data_analysis: { pattern: /\b(data|analytics|dashboard|metric|visualization|chart|graph|report|insight|statistics|analysis|bi|tableau|excel)\b/i, titles: [] },
      writing: { pattern: /\b(writ|essay|article|blog|content|copy|email|draft|document|letter|proposal|summary)\b/i, titles: [] },
      research: { pattern: /\b(research|study|paper|academic|thesis|literature|methodology|hypothesis|experiment|survey)\b/i, titles: [] },
      creative: { pattern: /\b(creative|design|art|music|story|poem|game|draw|paint|photo|video|film)\b/i, titles: [] },
      business: { pattern: /\b(business|startup|entrepreneur|market|strategy|revenue|sales|customer|growth|brand|invest|financ)\b/i, titles: [] },
      personal: { pattern: /\b(health|fitness|recipe|cook|travel|hobby|book|movie|relationship|advice|life|family)\b/i, titles: [] },
    };

    for (const title of titles) {
      for (const [category, data] of Object.entries(topicCategories)) {
        if (data.pattern.test(title)) {
          data.titles.push(title);
        }
      }
    }

    // Generate signals for categories with enough conversations
    for (const [category, data] of Object.entries(topicCategories)) {
      if (data.titles.length < 2) continue; // Need at least 2 conversations in a topic

      const confidence = Math.min(0.5 + (data.titles.length / titles.length) * 2, 0.95);
      const topExamples = data.titles.slice(0, 10);

      signals.push(this.buildSignal(
        'knowledge_graph',
        `interest_${category}`,
        `${data.titles.length} conversations (${topExamples.join(', ')})`,
        confidence,
        [{ conversation_id: 'topics_analysis', message_id: 'aggregate', author_role: 'user', timestamp: null, excerpt: topExamples.join('; ') }],
        'topic_modeling',
        topExamples,
      ));
    }

    // Also add top-level stats
    signals.push(this.buildSignal(
      'knowledge_graph',
      'total_topics',
      `${titles.length} unique conversation topics`,
      0.99,
      [{ conversation_id: 'topics_analysis', message_id: 'aggregate', author_role: 'user', timestamp: null, excerpt: `${titles.length} conversations analyzed` }],
      'topic_modeling',
      titles.slice(0, 20),
    ));

    return signals;
  }
}

// EOF