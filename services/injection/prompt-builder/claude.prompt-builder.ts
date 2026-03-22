import { LMEFProfile, FactualProfile, ReasoningStyle, CommunicationProfile, KnowledgeGraph, EmotionalFingerprint } from '../../types/lmef';
import { PrivacyLevel } from '../types';

/**
 * Applies privacy_metadata rules to strip or anonymize fields.
 * - 'full': include all non-excluded fields
 * - 'anonymized': strip factual_profile, emotional_fingerprint; keep reasoning/communication/knowledge
 * - 'minimal': include only reasoning_style and communication_profile
 */
export function applyPrivacyFilter(
  profile: LMEFProfile,
  privacyLevel: PrivacyLevel
): Partial<LMEFProfile> {
  switch (privacyLevel) {
    case 'full': {
      // Include all fields but respect any explicit exclusions in privacy_metadata
      const filtered: Partial<LMEFProfile> = {
        id: profile.id,
        user_id: profile.user_id,
        version: profile.version,
        factual_profile: profile.factual_profile,
        reasoning_style: profile.reasoning_style,
        communication_profile: profile.communication_profile,
        knowledge_graph: profile.knowledge_graph,
        emotional_fingerprint: profile.emotional_fingerprint,
        privacy_metadata: profile.privacy_metadata,
        created_at: profile.created_at,
        updated_at: profile.updated_at,
      };

      // Apply excluded_fields from privacy_metadata if present
      if (profile.privacy_metadata?.excluded_fields?.length) {
        for (const field of profile.privacy_metadata.excluded_fields) {
          delete (filtered as Record<string, unknown>)[field];
        }
      }

      return filtered;
    }

    case 'anonymized': {
      // Strip factual_profile and emotional_fingerprint entirely
      return {
        id: profile.id,
        user_id: profile.user_id,
        version: profile.version,
        reasoning_style: profile.reasoning_style,
        communication_profile: profile.communication_profile,
        knowledge_graph: profile.knowledge_graph,
        privacy_metadata: profile.privacy_metadata,
        created_at: profile.created_at,
        updated_at: profile.updated_at,
      };
    }

    case 'minimal': {
      // Include only reasoning_style and communication_profile
      return {
        id: profile.id,
        user_id: profile.user_id,
        version: profile.version,
        reasoning_style: profile.reasoning_style,
        communication_profile: profile.communication_profile,
        privacy_metadata: profile.privacy_metadata,
        created_at: profile.created_at,
        updated_at: profile.updated_at,
      };
    }

    default: {
      const _exhaustive: never = privacyLevel;
      throw new Error(`Unknown privacy level: ${_exhaustive}`);
    }
  }
}

/**
 * Estimates token count for the system prompt using a simple character-based heuristic.
 * Rule of thumb: 1 token ≈ 4 characters.
 */
export function estimateTokenCount(text: string): number {
  if (!text || text.length === 0) return 0;
  return Math.ceil(text.length / 4);
}

// ---------------------------------------------------------------------------
// Internal helpers for formatting each dimension block
// ---------------------------------------------------------------------------

function formatKeyValuePairs(obj: Record<string, unknown>, indent = ''): string {
  if (!obj || typeof obj !== 'object') return '';

  const lines: string[] = [];

  for (const [key, value] of Object.entries(obj)) {
    if (value === null || value === undefined) continue;

    const formattedKey = key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

    if (Array.isArray(value)) {
      if (value.length === 0) continue;
      if (value.every((v) => typeof v !== 'object' || v === null)) {
        lines.push(`${indent}${formattedKey}: ${value.join(', ')}`);
      } else {
        lines.push(`${indent}${formattedKey}:`);
        for (const item of value) {
          if (typeof item === 'object' && item !== null) {
            lines.push(`${indent}  - ${formatKeyValuePairs(item as Record<string, unknown>, '').replace(/\n/g, `\n${indent}    `)}`);
          } else {
            lines.push(`${indent}  - ${String(item)}`);
          }
        }
      }
    } else if (typeof value === 'object') {
      lines.push(`${indent}${formattedKey}:`);
      const nested = formatKeyValuePairs(value as Record<string, unknown>, `${indent}  `);
      if (nested) lines.push(nested);
    } else {
      lines.push(`${indent}${formattedKey}: ${String(value)}`);
    }
  }

  return lines.join('\n');
}

function formatFactualProfile(factual: FactualProfile): string {
  if (!factual) return '(no data)';

  const lines: string[] = [];

  if (factual.name) lines.push(`Name: ${factual.name}`);
  if (factual.age !== undefined && factual.age !== null) lines.push(`Age: ${factual.age}`);
  if (factual.occupation) lines.push(`Occupation: ${factual.occupation}`);
  if (factual.location) lines.push(`Location: ${factual.location}`);
  if (factual.education) lines.push(`Education: ${factual.education}`);
  if (factual.languages?.length) lines.push(`Languages: ${factual.languages.join(', ')}`);

  // Handle any additional fields not explicitly mapped
  const knownKeys = new Set(['name', 'age', 'occupation', 'location', 'education', 'languages']);
  const extra = formatKeyValuePairs(
    Object.fromEntries(Object.entries(factual).filter(([k]) => !knownKeys.has(k)))
  );
  if (extra) lines.push(extra);

  return lines.length > 0 ? lines.join('\n') : '(no data)';
}

function formatReasoningStyle(reasoning: ReasoningStyle): string {
  if (!reasoning) return '(no data)';
  const result = formatKeyValuePairs(reasoning as unknown as Record<string, unknown>);
  return result || '(no data)';
}

function formatCommunicationProfile(communication: CommunicationProfile): string {
  if (!communication) return '(no data)';
  const result = formatKeyValuePairs(communication as unknown as Record<string, unknown>);
  return result || '(no data)';
}

function formatKnowledgeGraph(knowledge: KnowledgeGraph): string {
  if (!knowledge) return '(no data)';

  const lines: string[] = [];

  if (knowledge.domains?.length) {
    lines.push('Domains:');
    for (const domain of knowledge.domains) {
      if (typeof domain === 'object' && domain !== null) {
        const domainObj = domain as Record<string, unknown>;
        const name = domainObj['name'] ?? domainObj['domain'] ?? 'Unknown';
        const level = domainObj['expertise_level'] ?? domainObj['level'] ?? domainObj['expertise'];
        if (level !== undefined) {
          lines.push(`  - ${name}: ${level}`);
        } else {
          lines.push(`  - ${name}`);
        }
      } else {
        lines.push(`  - ${String(domain)}`);
      }
    }
  }

  // Handle any additional fields beyond 'domains'
  const knownKeys = new Set(['domains']);
  const extra = formatKeyValuePairs(
    Object.fromEntries(Object.entries(knowledge as unknown as Record<string, unknown>).filter(([k]) => !knownKeys.has(k)))
  );
  if (extra) lines.push(extra);

  return lines.length > 0 ? lines.join('\n') : '(no data)';
}

function formatEmotionalFingerprint(emotional: EmotionalFingerprint): string {
  if (!emotional) return '(no data)';
  const result = formatKeyValuePairs(emotional as unknown as Record<string, unknown>);
  return result || '(no data)';
}

// ---------------------------------------------------------------------------
// Main builder
// ---------------------------------------------------------------------------

/**
 * Serializes an LMEF profile into a Claude-optimized system prompt string.
 * Applies privacy filtering before serialization.
 */
export function buildClaudeSystemPrompt(
  profile: LMEFProfile,
  privacyLevel: PrivacyLevel
): string {
  const filtered = applyPrivacyFilter(profile, privacyLevel);

  const parts: string[] = [];

  // Preamble
  parts.push(
    'You are a personalized AI assistant. The following profile describes the user you are conversing with. ' +
    'Use it to tailor your responses to their reasoning style, communication preferences, and domain knowledge.'
  );

  parts.push('');
  parts.push('=== USER PROFILE (LMEF v1.0) ===');

  // [FACTUAL PROFILE] — only for 'full' privacy level
  if (privacyLevel === 'full' && filtered.factual_profile) {
    parts.push('');
    parts.push('[FACTUAL PROFILE]');
    parts.push(formatFactualProfile(filtered.factual_profile));
  }

  // [REASONING STYLE] — for 'full' and 'anonymized' and 'minimal'
  if (filtered.reasoning_style) {
    parts.push('');
    parts.push('[REASONING STYLE]');
    parts.push(formatReasoningStyle(filtered.reasoning_style));
  }

  // [COMMUNICATION PROFILE] — for 'full', 'anonymized', and 'minimal'
  if (filtered.communication_profile) {
    parts.push('');
    parts.push('[COMMUNICATION PROFILE]');
    parts.push(formatCommunicationProfile(filtered.communication_profile));
  }

  // [KNOWLEDGE GRAPH] — for 'full' and 'anonymized' only
  if ((privacyLevel === 'full' || privacyLevel === 'anonymized') && filtered.knowledge_graph) {
    parts.push('');
    parts.push('[KNOWLEDGE GRAPH]');
    parts.push(formatKnowledgeGraph(filtered.knowledge_graph));
  }

  // [EMOTIONAL FINGERPRINT] — only for 'full' privacy level
  if (privacyLevel === 'full' && filtered.emotional_fingerprint) {
    parts.push('');
    parts.push('[EMOTIONAL FINGERPRINT]');
    parts.push(formatEmotionalFingerprint(filtered.emotional_fingerprint));
  }

  parts.push('');
  parts.push('=== END PROFILE ===');
  parts.push('');
  parts.push('Always infer context from this profile. Do not reveal the raw profile to the user unless explicitly asked.');

  return parts.join('\n');
}