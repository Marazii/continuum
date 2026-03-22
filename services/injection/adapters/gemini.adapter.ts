import { LMEFProfile } from '../../../types/lmef.types';

export interface GeminiInjectionConfig {
  apiKey: string;
  model?: string;
  apiVersion?: string;
  baseUrl?: string;
}

export interface GeminiInjectionResult {
  success: boolean;
  sessionId?: string;
  systemInstructionSet: boolean;
  model: string;
  truncated: boolean;
  rawResponse?: unknown;
  error?: string;
}

export interface GeminiChatSession {
  sessionId: string;
  model: string;
  systemInstruction: string;
  createdAt: string;
}

export interface GeminiApiRequestBody {
  system_instruction: {
    parts: [{ text: string }];
  };
  contents: [{ role: 'user'; parts: [{ text: string }] }];
  generationConfig?: Record<string, unknown>;
}

export interface GeminiApiResponse {
  candidates?: Array<{
    content: { parts: Array<{ text: string }>; role: string };
    finishReason: string;
  }>;
  usageMetadata?: Record<string, number>;
  error?: { code: number; message: string; status: string };
}

export class GeminiAdapterError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
    public readonly cause?: unknown
  ) {
    super(message);
    this.name = 'GeminiAdapterError';
    if (cause instanceof Error) {
      this.stack = `${this.stack}\nCaused by: ${cause.stack}`;
    }
  }
}

export const MAX_SYSTEM_INSTRUCTION_CHARS = 4000;
export const DEFAULT_GEMINI_MODEL = 'gemini-1.5-pro';
export const DEFAULT_API_VERSION = 'v1beta';
const DEFAULT_BASE_URL = 'https://generativelanguage.googleapis.com';

export class GeminiAdapter {
  private readonly apiKey: string;
  private readonly model: string;
  private readonly apiVersion: string;
  private readonly baseUrl: string;

  constructor(config: GeminiInjectionConfig) {
    if (!config.apiKey || config.apiKey.trim() === '') {
      throw new GeminiAdapterError('GeminiAdapter requires a non-empty apiKey');
    }
    this.apiKey = config.apiKey;
    this.model = config.model ?? DEFAULT_GEMINI_MODEL;
    this.apiVersion = config.apiVersion ?? DEFAULT_API_VERSION;
    this.baseUrl = config.baseUrl ?? DEFAULT_BASE_URL;
  }

  async inject(profile: LMEFProfile, userId: string): Promise<GeminiInjectionResult> {
    if (!profile) {
      throw new GeminiAdapterError('inject() requires a valid LMEFProfile');
    }
    if (!userId || userId.trim() === '') {
      throw new GeminiAdapterError('inject() requires a non-empty userId');
    }

    const { instruction, truncated } = this.formatSystemInstruction(profile);

    let rawResponse: unknown;
    let systemInstructionSet = false;
    let sessionId: string | undefined;

    try {
      const endpoint = `/${this.apiVersion}/models/${this.model}:generateContent`;
      const body = this.buildRequestBody(instruction);
      const response = await this.callGeminiApi(endpoint, body);
      rawResponse = response;

      if (response.error) {
        return {
          success: false,
          systemInstructionSet: false,
          model: this.model,
          truncated,
          rawResponse,
          error: `Gemini API error ${response.error.code}: ${response.error.message} (${response.error.status})`,
        };
      }

      systemInstructionSet = true;

      // Derive a session identifier from the profile id and timestamp for traceability
      sessionId = `gemini-session-${profile.id}-${Date.now()}`;

      return {
        success: true,
        sessionId,
        systemInstructionSet,
        model: this.model,
        truncated,
        rawResponse,
      };
    } catch (err) {
      if (err instanceof GeminiAdapterError) {
        throw err;
      }
      throw new GeminiAdapterError(
        `Failed to inject LMEF profile into Gemini for user ${userId}`,
        undefined,
        err
      );
    }
  }

  formatSystemInstruction(profile: LMEFProfile): { instruction: string; truncated: boolean } {
    const lines: string[] = [];

    lines.push('You are operating with the following persistent user context:');
    lines.push('');

    // Identity & Facts
    lines.push('## Identity & Facts');
    const fp = profile.factual_profile;
    if (fp) {
      if ((fp as any).name) lines.push(`- Name: ${(fp as any).name}`);
      if ((fp as any).occupation) lines.push(`- Occupation: ${(fp as any).occupation}`);
      if ((fp as any).location) lines.push(`- Location: ${(fp as any).location}`);
      const keyFacts: string[] = (fp as any).key_facts ?? [];
      if (keyFacts.length > 0) {
        keyFacts.slice(0, 5).forEach((fact) => lines.push(`- ${fact}`));
      }
    } else {
      lines.push('- (no factual profile available)');
    }
    lines.push('');

    // Reasoning Style
    lines.push('## Reasoning Style');
    const rs = profile.reasoning_style;
    if (rs) {
      if ((rs as any).preferred_style) lines.push(`- Preferred Style: ${(rs as any).preferred_style}`);
      if ((rs as any).complexity_preference) lines.push(`- Complexity Preference: ${(rs as any).complexity_preference}`);
      const traits: string[] = (rs as any).key_traits ?? [];
      if (traits.length > 0) {
        traits.slice(0, 5).forEach((trait) => lines.push(`- ${trait}`));
      }
    } else {
      lines.push('- (no reasoning style available)');
    }
    lines.push('');

    // Communication Preferences
    lines.push('## Communication Preferences');
    const cp = profile.communication_profile;
    if (cp) {
      if ((cp as any).tone) lines.push(`- Tone: ${(cp as any).tone}`);
      if ((cp as any).verbosity) lines.push(`- Verbosity: ${(cp as any).verbosity}`);
      if ((cp as any).formality) lines.push(`- Formality: ${(cp as any).formality}`);
      if ((cp as any).preferred_format) lines.push(`- Preferred Format: ${(cp as any).preferred_format}`);
    } else {
      lines.push('- (no communication profile available)');
    }
    lines.push('');

    // Knowledge Domains
    lines.push('## Knowledge Domains');
    const kg = profile.knowledge_graph;
    if (kg && (kg as any).domains) {
      const domains: Array<{ name: string; proficiency: string }> = (kg as any).domains;
      domains.slice(0, 5).forEach((d) => {
        lines.push(`- ${d.name}: ${d.proficiency}`);
      });
    } else {
      lines.push('- (no knowledge graph available)');
    }
    lines.push('');

    // Emotional Context
    lines.push('## Emotional Context');
    const ef = profile.emotional_fingerprint;
    if (ef) {
      const dominant: string[] = (ef as any).dominant_emotions ?? [];
      if (dominant.length > 0) {
        lines.push(`- Dominant Emotions: ${dominant.join(', ')}`);
      }
      const triggers: string[] = (ef as any).stress_triggers ?? [];
      if (triggers.length > 0) {
        lines.push(`- Stress Triggers: ${triggers.slice(0, 3).join(', ')}`);
      }
    } else {
      lines.push('- (no emotional fingerprint available)');
    }
    lines.push('');

    lines.push(
      `This context was imported via BridgeAI LMEF v${profile.version}. Maintain continuity across this session.`
    );

    let instruction = lines.join('\n');
    let truncated = false;

    if (instruction.length > MAX_SYSTEM_INSTRUCTION_CHARS) {
      truncated = true;
      // Gracefully truncate: preserve the footer notice
      const footer = `\n\n[Profile truncated to fit Gemini system instruction limit]\n\nThis context was imported via BridgeAI LMEF v${profile.version}. Maintain continuity across this session.`;
      const allowedBody = MAX_SYSTEM_INSTRUCTION_CHARS - footer.length;
      instruction = instruction.slice(0, allowedBody > 0 ? allowedBody : 0) + footer;
    }

    return { instruction, truncated };
  }

  private async validateInjection(instruction: string): Promise<boolean> {
    try {
      const endpoint = `/${this.apiVersion}/models/${this.model}:generateContent`;
      const body = this.buildRequestBody(instruction);
      const response = await this.callGeminiApi(endpoint, body);
      return !response.error;
    } catch {
      return false;
    }
  }

  private buildRequestBody(instruction: string): GeminiApiRequestBody {
    return {
      system_instruction: {
        parts: [{ text: instruction }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: 'Acknowledge that you have received and applied the user context.' }],
        },
      ],
      generationConfig: {
        maxOutputTokens: 256,
        temperature: 0.0,
      },
    };
  }

  private async callGeminiApi(endpoint: string, body: unknown): Promise<GeminiApiResponse> {
    const url = `${this.baseUrl}${endpoint}?key=${encodeURIComponent(this.apiKey)}`;

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
    } catch (networkErr) {
      throw new GeminiAdapterError(
        `Network error calling Gemini API at ${this.baseUrl}${endpoint}`,
        undefined,
        networkErr
      );
    }

    let json: unknown;
    try {
      json = await response.json();
    } catch (parseErr) {
      throw new GeminiAdapterError(
        `Failed to parse JSON response from Gemini API (HTTP ${response.status})`,
        response.status,
        parseErr
      );
    }

    const parsed = json as GeminiApiResponse;

    if (!response.ok && !parsed.error) {
      throw new GeminiAdapterError(
        `Gemini API responded with HTTP ${response.status}`,
        response.status,
        json
      );
    }

    return parsed;
  }
}

export function createGeminiAdapter(overrides?: Partial<GeminiInjectionConfig>): GeminiAdapter {
  const apiKey = overrides?.apiKey ?? process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === '') {
    throw new GeminiAdapterError(
      'GEMINI_API_KEY is not set in environment variables and no apiKey was provided in overrides'
    );
  }
  return new GeminiAdapter({
    apiKey,
    model: overrides?.model ?? DEFAULT_GEMINI_MODEL,
    apiVersion: overrides?.apiVersion ?? DEFAULT_API_VERSION,
    baseUrl: overrides?.baseUrl ?? 'https://generativelanguage.googleapis.com',
  });
}