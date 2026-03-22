import Anthropic from '@anthropic-ai/sdk';
import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';
import { LMEFProfile } from '../../types/lmef';
import { ClaudeInjectionRequest, ClaudeInjectionResult } from '../types';
import {
  buildClaudeSystemPrompt,
  estimateTokenCount,
} from '../prompt-builder/claude.prompt-builder';
import { getProfileById } from '../../profiles/profile.service';

const prisma = new PrismaClient();

export class ClaudeAdapter {
  private client: Anthropic;

  constructor(apiKey?: string) {
    const key = apiKey ?? process.env.ANTHROPIC_API_KEY;
    if (!key) {
      throw new Error(
        'Anthropic API key is required. Provide it via constructor or ANTHROPIC_API_KEY env var.'
      );
    }
    this.client = new Anthropic({ apiKey: key });
  }

  /**
   * Main injection entry point.
   * 1. Fetches and decrypts the LMEF profile via profileService.
   * 2. Applies privacy filtering.
   * 3. Builds the system prompt via buildClaudeSystemPrompt().
   * 4. If not dry_run: sends a probe message to Claude API to verify context awareness.
   * 5. Writes injection_log record to migration_history.
   * 6. Returns ClaudeInjectionResult.
   */
  async inject(
    request: ClaudeInjectionRequest,
    userId: string
  ): Promise<ClaudeInjectionResult> {
    const {
      profile_id,
      privacy_level = 'full',
      dry_run = false,
    } = request;

    // 1. Fetch and validate the profile
    let profile: LMEFProfile;
    try {
      profile = await getProfileById(profile_id, userId);
    } catch (err: any) {
      const errorMessage = err?.message ?? 'Failed to fetch profile';

      // If it's a known not-found or forbidden error, re-throw with context
      if (
        errorMessage.toLowerCase().includes('not found') ||
        errorMessage.toLowerCase().includes('forbidden') ||
        errorMessage.toLowerCase().includes('unauthorized')
      ) {
        throw err;
      }

      // Log failure if we at least have enough to do so
      try {
        await this.logInjection({
          userId,
          profileId: profile_id,
          systemPrompt: '',
          status: 'failure',
          errorMessage,
        });
      } catch (_logErr) {
        // best-effort logging; swallow secondary errors
      }

      return {
        success: false,
        system_prompt: '',
        token_count: 0,
        injection_log_id: '',
        error: errorMessage,
      };
    }

    // 2 & 3. Build system prompt (privacy filtering happens inside the builder)
    const systemPrompt = buildClaudeSystemPrompt(profile, privacy_level);
    const tokenCount = estimateTokenCount(systemPrompt);

    // 4. Dry run: return without probing or logging
    if (dry_run) {
      return {
        success: true,
        system_prompt: systemPrompt,
        token_count: tokenCount,
        injection_log_id: '',
      };
    }

    // 4. Probe Claude API
    let claudeSessionId: string | undefined;
    let probeError: string | undefined;

    try {
      const probeResult = await this.probeClaudeSession(systemPrompt);
      claudeSessionId = probeResult.messageId;
    } catch (err: any) {
      probeError = err?.message ?? 'Claude API probe failed';
    }

    // 5. Write injection log
    let injectionLogId = '';
    try {
      injectionLogId = await this.logInjection({
        userId,
        profileId: profile_id,
        systemPrompt,
        status: probeError ? 'failure' : 'success',
        errorMessage: probeError,
      });
    } catch (logErr: any) {
      // Log failure is non-fatal for the response, but we note it
      console.error('[ClaudeAdapter] Failed to write injection log:', logErr?.message);
    }

    if (probeError) {
      return {
        success: false,
        system_prompt: systemPrompt,
        token_count: tokenCount,
        injection_log_id: injectionLogId,
        error: probeError,
      };
    }

    return {
      success: true,
      system_prompt: systemPrompt,
      token_count: tokenCount,
      injection_log_id: injectionLogId,
      claude_session_id: claudeSessionId,
    };
  }

  /**
   * Sends a single-turn probe to the Claude API using the constructed system prompt.
   * Probe message: "Please briefly acknowledge that you have received and understood the user profile."
   * Returns the claude message ID from the response.
   */
  private async probeClaudeSession(
    systemPrompt: string
  ): Promise<{ messageId: string; responseText: string }> {
    const response = await this.client.messages.create({
      model: process.env.CLAUDE_MODEL ?? 'claude-3-5-sonnet-20241022',
      max_tokens: 256,
      system: systemPrompt,
      messages: [
        {
          role: 'user',
          content:
            'Please briefly acknowledge that you have received and understood the user profile.',
        },
      ],
    });

    const responseText =
      response.content
        .filter((block) => block.type === 'text')
        .map((block) => (block as { type: 'text'; text: string }).text)
        .join('\n') ?? '';

    return {
      messageId: response.id,
      responseText,
    };
  }

  /**
   * Writes a record to migration_history via Prisma.
   * Computes SHA-256 of the system prompt for payload_hash.
   */
  private async logInjection(params: {
    userId: string;
    profileId: string;
    systemPrompt: string;
    status: 'success' | 'failure';
    errorMessage?: string;
  }): Promise<string> {
    const { userId, profileId, systemPrompt, status, errorMessage } = params;

    const payloadHash = crypto
      .createHash('sha256')
      .update(systemPrompt, 'utf8')
      .digest('hex');

    const record = await prisma.migration_history.create({
      data: {
        user_id: userId,
        profile_id: profileId,
        source_model: 'lmef',
        target_model: 'claude',
        operation: 'inject',
        status,
        payload_hash: payloadHash,
        error_message: errorMessage ?? null,
      },
    });

    return record.id;
  }
}