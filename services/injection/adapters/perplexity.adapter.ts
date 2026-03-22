import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosError } from 'axios';

import { IInjectionAdapter } from '../../../shared/interfaces/injection-adapter.interface';
import { LMEFProfile } from '../../../shared/types/lmef.types';
import { SessionConfig, InjectionResult } from '../../../shared/types/lmef.types';

// ─── Extended Types ───────────────────────────────────────────────────────────

export interface PerplexitySessionConfig extends SessionConfig {
  apiKey: string;
  model?: string;
  initialUserMessage?: string;
  temperature?: number;
  max_tokens?: number;
}

interface PerplexityApiPayload {
  model: string;
  messages: Array<{ role: string; content: string }>;
  system?: string;
  temperature?: number;
  max_tokens?: number;
}

interface PerplexityApiResponse {
  id: string;
  choices: Array<{
    message: { role: string; content: string };
    finish_reason: string;
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

// ─── Constants ────────────────────────────────────────────────────────────────

const PERPLEXITY_API_BASE_URL = 'https://api.perplexity.ai';
const PERPLEXITY_CHAT_COMPLETIONS_ENDPOINT = `${PERPLEXITY_API_BASE_URL}/chat/completions`;
const DEFAULT_PERPLEXITY_MODEL = 'llama-3.1-sonar-large-128k-online';
const DEFAULT_INITIAL_USER_MESSAGE = 'Hello. Please acknowledge that you have received my profile context.';

// ─── Adapter ─────────────────────────────────────────────────────────────────

@Injectable()
export class PerplexityAdapter implements IInjectionAdapter {
  readonly targetModel: string = 'perplexity';

  constructor(
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
  ) {}

  // ── Public API ─────────────────────────────────────────────────────────────

  async inject(
    profile: LMEFProfile,
    sessionConfig: PerplexitySessionConfig,
  ): Promise<InjectionResult> {
    try {
      const systemPrompt = this.buildSystemPrompt(profile);
      const payload = this.buildApiPayload(systemPrompt, sessionConfig);

      const response = await firstValueFrom(
        this.httpService.post<PerplexityApiResponse>(
          PERPLEXITY_CHAT_COMPLETIONS_ENDPOINT,
          payload,
          {
            headers: {
              Authorization: `Bearer ${sessionConfig.apiKey}`,
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
          },
        ),
      );

      return this.mapApiResponse(response.data);
    } catch (error) {
      return this.handleInjectionError(error);
    }
  }

  async validateConnection(apiKey: string): Promise<boolean> {
    try {
      const payload: PerplexityApiPayload = {
        model: DEFAULT_PERPLEXITY_MODEL,
        messages: [{ role: 'user', content: 'hi' }],
        max_tokens: 1,
      };

      const response = await firstValueFrom(
        this.httpService.post<PerplexityApiResponse>(
          PERPLEXITY_CHAT_COMPLETIONS_ENDPOINT,
          payload,
          {
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
          },
        ),
      );

      return response.status === 200;
    } catch {
      return false;
    }
  }

  formatProfileAsSystemPrompt(profile: LMEFProfile): string {
    return this.buildSystemPrompt(profile);
  }

  // ── Private Helpers ────────────────────────────────────────────────────────

  private buildSystemPrompt(profile: LMEFProfile): string {
    const sections: string[] = [];

    sections.push(
      'You are a personalized AI assistant. The following profile describes your user\'s background, preferences, and context. Use this to provide tailored, relevant responses.',
    );

    sections.push('\n## User Profile');

    // Facts & Background
    sections.push('\n### Facts & Background');
    const factualEntries = this.extractFactualProfileEntries(profile);
    if (factualEntries.length > 0) {
      sections.push(factualEntries.map((entry) => `- ${entry}`).join('\n'));
    } else {
      sections.push('- No specific facts recorded.');
    }

    // Reasoning & Communication Style
    sections.push('\n### Reasoning & Communication Style');
    const reasoningApproach = this.safeGet(
      profile,
      'reasoning_style.approach',
      'Not specified',
    );
    const reasoningDepth = this.safeGet(
      profile,
      'reasoning_style.depth',
      'Not specified',
    );
    const commTone = this.safeGet(
      profile,
      'communication_profile.tone',
      'Not specified',
    );
    const commFormat = this.safeGet(
      profile,
      'communication_profile.preferred_format',
      'Not specified',
    );

    sections.push(
      [
        `- Reasoning approach: ${reasoningApproach}`,
        `- Preferred explanation depth: ${reasoningDepth}`,
        `- Communication tone: ${commTone}`,
        `- Preferred format: ${commFormat}`,
      ].join('\n'),
    );

    // Knowledge Domains
    sections.push('\n### Knowledge Domains');
    const domains = this.extractKnowledgeDomains(profile);
    if (domains.length > 0) {
      sections.push(domains.map((d) => `- ${d}`).join('\n'));
    } else {
      sections.push('- No specific domains recorded.');
    }

    // Interaction Preferences
    sections.push('\n### Interaction Preferences');
    const preferences = this.extractInteractionPreferences(profile);
    if (preferences.length > 0) {
      sections.push(preferences.map((p) => `- ${p}`).join('\n'));
    } else {
      sections.push('- No specific preferences recorded.');
    }

    // Footer
    sections.push('\n---');
    const version = (profile as any).version ?? '1.0';
    sections.push(
      `Profile generated by Continuum BridgeAI | Version: ${version}`,
    );

    return sections.join('\n');
  }

  private buildApiPayload(
    systemPrompt: string,
    sessionConfig: PerplexitySessionConfig,
  ): PerplexityApiPayload {
    const model = sessionConfig.model ?? DEFAULT_PERPLEXITY_MODEL;
    const userMessage =
      sessionConfig.initialUserMessage ?? DEFAULT_INITIAL_USER_MESSAGE;

    const payload: PerplexityApiPayload = {
      model,
      messages: [{ role: 'user', content: userMessage }],
      system: systemPrompt,
    };

    if (sessionConfig.temperature !== undefined) {
      payload.temperature = sessionConfig.temperature;
    }

    if (sessionConfig.max_tokens !== undefined) {
      payload.max_tokens = sessionConfig.max_tokens;
    }

    return payload;
  }

  private mapApiResponse(response: PerplexityApiResponse): InjectionResult {
    return {
      success: true,
      targetModel: this.targetModel,
      sessionId: response.id,
      injectedAt: new Date().toISOString(),
      tokensUsed: response.usage?.total_tokens ?? 0,
    };
  }

  private handleInjectionError(error: unknown): InjectionResult {
    if (this.isAxiosError(error)) {
      const status = error.response?.status ?? 0;
      const message =
        error.response?.data?.error?.message ??
        error.response?.data?.message ??
        error.message ??
        'Unknown API error';

      return {
        success: false,
        targetModel: this.targetModel,
        error: message,
        errorCode: status,
      };
    }

    const message =
      error instanceof Error ? error.message : 'Unknown error occurred';

    return {
      success: false,
      targetModel: this.targetModel,
      error: message,
      errorCode: 0,
    };
  }

  // ── Utility Helpers ────────────────────────────────────────────────────────

  private extractFactualProfileEntries(profile: LMEFProfile): string[] {
    const entries: string[] = [];
    const factual = (profile as any)?.factual_profile;

    if (!factual) return entries;

    if (typeof factual === 'object' && !Array.isArray(factual)) {
      for (const [key, value] of Object.entries(factual)) {
        if (value !== null && value !== undefined && value !== '') {
          entries.push(`${this.humanizeKey(key)}: ${String(value)}`);
        }
      }
    } else if (Array.isArray(factual)) {
      for (const item of factual) {
        if (typeof item === 'string' && item.trim()) {
          entries.push(item.trim());
        } else if (typeof item === 'object' && item !== null) {
          const label = item.label ?? item.key ?? item.name ?? '';
          const val = item.value ?? item.content ?? '';
          if (label || val) {
            entries.push(label ? `${label}: ${val}` : String(val));
          }
        }
      }
    }

    return entries;
  }

  private extractKnowledgeDomains(profile: LMEFProfile): string[] {
    const domains: string[] = [];
    const graph = (profile as any)?.knowledge_graph;

    if (!graph) return domains;

    const domainList =
      graph.domains ?? graph.topics ?? graph.areas ?? [];

    if (Array.isArray(domainList)) {
      for (const domain of domainList) {
        if (typeof domain === 'string') {
          domains.push(domain);
        } else if (typeof domain === 'object' && domain !== null) {
          const name = domain.name ?? domain.topic ?? domain.domain ?? '';
          const proficiency =
            domain.proficiency ?? domain.level ?? domain.expertise ?? '';
          if (name) {
            domains.push(proficiency ? `${name} (${proficiency})` : name);
          }
        }
      }
    }

    return domains;
  }

  private extractInteractionPreferences(profile: LMEFProfile): string[] {
    const prefs: string[] = [];
    const commProfile = (profile as any)?.communication_profile;

    if (!commProfile) return prefs;

    const preferenceList =
      commProfile.preferences ?? commProfile.interaction_preferences ?? [];

    if (Array.isArray(preferenceList)) {
      for (const pref of preferenceList) {
        if (typeof pref === 'string' && pref.trim()) {
          prefs.push(pref.trim());
        } else if (typeof pref === 'object' && pref !== null) {
          const label = pref.label ?? pref.name ?? pref.key ?? '';
          const value = pref.value ?? pref.content ?? '';
          if (label || value) {
            prefs.push(label ? `${label}: ${value}` : String(value));
          }
        }
      }
    }

    return prefs;
  }

  private safeGet(obj: unknown, path: string, fallback: string): string {
    const keys = path.split('.');
    let current: unknown = obj;

    for (const key of keys) {
      if (current === null || current === undefined) return fallback;
      if (typeof current !== 'object') return fallback;
      current = (current as Record<string, unknown>)[key];
    }

    if (current === null || current === undefined || current === '') {
      return fallback;
    }

    return String(current);
  }

  private humanizeKey(key: string): string {
    return key
      .replace(/_/g, ' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/\b\w/g, (char) => char.toUpperCase());
  }

  private isAxiosError(error: unknown): error is AxiosError {
    return (
      typeof error === 'object' &&
      error !== null &&
      (error as AxiosError).isAxiosError === true
    );
  }
}