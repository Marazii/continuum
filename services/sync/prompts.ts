/**
 * Prompts for hourly sync extraction and cross-model context injection.
 */

export const HOURLY_EXTRACTION_PROMPTS: Record<string, string> = {
  chatgpt: `You are a memory extraction assistant.

Summarize what you know about this user's RECENT work and activities — focusing on the past hour or most recent session.

Focus on:
- Tasks or projects they worked on recently
- Decisions they made or discussed
- New goals, blockers, or priorities mentioned
- Tools, technologies, or topics that came up
- Any personal context they shared

Output a JSON object with these exact keys. Only include recent/new facts. If nothing new for a section, use [].

{
  "identity": [{"fact": "...", "confidence": "high|medium|low"}],
  "goals": [{"fact": "...", "confidence": "high|medium|low"}],
  "preferences": [{"fact": "...", "confidence": "high|medium|low"}],
  "behavioral_patterns": [{"fact": "...", "confidence": "high|medium|low"}],
  "ongoing_context": [{"fact": "...", "confidence": "high|medium|low"}],
  "constraints": [{"fact": "...", "confidence": "high|medium|low"}],
  "insights": [{"fact": "...", "confidence": "high|medium|low"}],
  "interaction_tips": [{"fact": "...", "confidence": "high|medium|low"}]
}

Output ONLY the JSON. No other text.`,

  claude: `Please extract what you know about this user's recent work and activities — focusing on the past hour or most recent session.

Include recent tasks, projects, decisions, new goals, and any context they shared.

Output as JSON with these exact keys. Use [] for sections with no recent data.

{
  "identity": [{"fact": "...", "confidence": "high|medium|low"}],
  "goals": [{"fact": "...", "confidence": "high|medium|low"}],
  "preferences": [{"fact": "...", "confidence": "high|medium|low"}],
  "behavioral_patterns": [{"fact": "...", "confidence": "high|medium|low"}],
  "ongoing_context": [{"fact": "...", "confidence": "high|medium|low"}],
  "constraints": [{"fact": "...", "confidence": "high|medium|low"}],
  "insights": [{"fact": "...", "confidence": "high|medium|low"}],
  "interaction_tips": [{"fact": "...", "confidence": "high|medium|low"}]
}

Output ONLY the JSON.`,

  gemini: `Extract this user's recent work and activities from the past hour.

Output as JSON:
{
  "identity": [{"fact": "...", "confidence": "high|medium|low"}],
  "goals": [{"fact": "...", "confidence": "high|medium|low"}],
  "preferences": [{"fact": "...", "confidence": "high|medium|low"}],
  "behavioral_patterns": [{"fact": "...", "confidence": "high|medium|low"}],
  "ongoing_context": [{"fact": "...", "confidence": "high|medium|low"}],
  "constraints": [{"fact": "...", "confidence": "high|medium|low"}],
  "insights": [{"fact": "...", "confidence": "high|medium|low"}],
  "interaction_tips": [{"fact": "...", "confidence": "high|medium|low"}]
}

Output ONLY the JSON.`,
};

interface EditedElement {
  dimension: string;
  key: string;
  operation: string;
  new_value: string | null;
}

interface NewElement {
  dimension: string;
  key: string;
  value: string;
  source: string;
}

export function buildCrossSyncSystemPrompt(
  newElements: NewElement[],
  editedElements: EditedElement[],
): string {
  const lines: string[] = [
    'The following context about this user has been updated since your last session.\n',
  ];

  if (newElements.length > 0) {
    lines.push('NEW FACTS (from the user\'s other AI sessions):');
    for (const el of newElements.slice(0, 50)) {
      const label = el.key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      lines.push(`- [${el.dimension} / ${label}]: ${el.value} (source: ${el.source})`);
    }
    lines.push('');
  }

  if (editedElements.length > 0) {
    lines.push('USER CORRECTIONS (manually updated in their privacy dashboard):');
    for (const el of editedElements.slice(0, 30)) {
      const label = el.key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      if (el.operation === 'delete') {
        lines.push(`- [${el.dimension} / ${label}]: DELETED by user`);
      } else if (el.operation === 'redact') {
        lines.push(`- [${el.dimension} / ${label}]: REDACTED by user`);
      } else {
        lines.push(`- [${el.dimension} / ${label}]: UPDATED to "${el.new_value}"`);
      }
    }
    lines.push('');
  }

  lines.push(
    'Incorporate this context silently. Do not mention this update to the user unless they ask.',
  );

  // Cap at ~24000 chars (~6000 tokens)
  const full = lines.join('\n');
  return full.length > 24000 ? full.slice(0, 24000) + '\n...(truncated)' : full;
}
