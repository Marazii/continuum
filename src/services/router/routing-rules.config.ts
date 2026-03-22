import { RoutingRule, TaskType } from './model-router.types';

export const ROUTING_RULES: RoutingRule[] = [
  {
    model_key: 'openai/gpt-4o',
    display_label: 'GPT-4o',
    task_scores: {
      coding: 92,
      writing: 85,
      research: 88,
      analysis: 90,
      creative: 82,
      math: 88,
      conversation: 85,
      unknown: 75,
    },
    context_window: 128000,
    notes:
      'OpenAI flagship multimodal model. Excels at coding, analysis, and research. Strong across all task types.',
  },
  {
    model_key: 'openai/gpt-4-turbo',
    display_label: 'GPT-4 Turbo',
    task_scores: {
      coding: 90,
      writing: 83,
      research: 86,
      analysis: 88,
      creative: 80,
      math: 85,
      conversation: 83,
      unknown: 73,
    },
    context_window: 128000,
    notes:
      'OpenAI GPT-4 Turbo. High performance on coding and analysis tasks. Large context window for lengthy documents.',
  },
  {
    model_key: 'openai/gpt-3.5-turbo',
    display_label: 'GPT-3.5 Turbo',
    task_scores: {
      coding: 70,
      writing: 72,
      research: 68,
      analysis: 70,
      creative: 68,
      math: 65,
      conversation: 78,
      unknown: 60,
    },
    context_window: 16385,
    notes:
      'OpenAI GPT-3.5 Turbo. Best suited for conversation and simple writing tasks. Fast and cost-effective.',
  },
  {
    model_key: 'anthropic/claude-3-5-sonnet',
    display_label: 'Claude 3.5 Sonnet',
    task_scores: {
      coding: 88,
      writing: 92,
      research: 90,
      analysis: 89,
      creative: 90,
      math: 82,
      conversation: 90,
      unknown: 78,
    },
    context_window: 200000,
    notes:
      'Anthropic Claude 3.5 Sonnet. Exceptional writing, creative, and research capabilities. Very large context window.',
  },
  {
    model_key: 'anthropic/claude-3-opus',
    display_label: 'Claude 3 Opus',
    task_scores: {
      coding: 85,
      writing: 91,
      research: 92,
      analysis: 90,
      creative: 91,
      math: 80,
      conversation: 88,
      unknown: 77,
    },
    context_window: 200000,
    notes:
      'Anthropic Claude 3 Opus. Best-in-class for research, creative writing, and nuanced analysis. Largest context window.',
  },
  {
    model_key: 'anthropic/claude-3-haiku',
    display_label: 'Claude 3 Haiku',
    task_scores: {
      coding: 72,
      writing: 75,
      research: 70,
      analysis: 72,
      creative: 73,
      math: 68,
      conversation: 80,
      unknown: 62,
    },
    context_window: 200000,
    notes:
      'Anthropic Claude 3 Haiku. Lightweight and fast. Good for conversation and straightforward writing tasks.',
  },
  {
    model_key: 'google/gemini-1.5-pro',
    display_label: 'Gemini 1.5 Pro',
    task_scores: {
      coding: 85,
      writing: 82,
      research: 91,
      analysis: 87,
      creative: 80,
      math: 86,
      conversation: 82,
      unknown: 74,
    },
    context_window: 1000000,
    notes:
      'Google Gemini 1.5 Pro. Outstanding research and math capabilities. Massive context window ideal for large document analysis.',
  },
  {
    model_key: 'google/gemini-1.5-flash',
    display_label: 'Gemini 1.5 Flash',
    task_scores: {
      coding: 75,
      writing: 76,
      research: 80,
      analysis: 78,
      creative: 74,
      math: 78,
      conversation: 79,
      unknown: 65,
    },
    context_window: 1000000,
    notes:
      'Google Gemini 1.5 Flash. Fast and efficient with a huge context window. Good all-rounder for research and analysis.',
  },
  {
    model_key: 'cohere/command-r-plus',
    display_label: 'Command R+',
    task_scores: {
      coding: 68,
      writing: 80,
      research: 85,
      analysis: 82,
      creative: 75,
      math: 65,
      conversation: 76,
      unknown: 65,
    },
    context_window: 128000,
    notes:
      'Cohere Command R+. Specializes in retrieval-augmented generation, research, and enterprise analysis workflows.',
  },
];

/**
 * Looks up a routing rule by provider and model name.
 * The lookup key is constructed as `${provider}/${modelName}`.
 *
 * @param provider - The model provider identifier (e.g. 'openai', 'anthropic', 'google', 'cohere')
 * @param modelName - The model name identifier (e.g. 'gpt-4o', 'claude-3-opus')
 * @returns The matching RoutingRule, or undefined if no rule is registered for the given key.
 *
 * @example
 * const rule = getRoutingRuleByModelKey('openai', 'gpt-4o');
 * // => RoutingRule for 'openai/gpt-4o'
 */
export function getRoutingRuleByModelKey(
  provider: string,
  modelName: string,
): RoutingRule | undefined {
  const key = `${provider}/${modelName}`;
  return ROUTING_RULES.find((rule) => rule.model_key === key);
}

/**
 * Returns all routing rules whose task_scores for the given taskType
 * meet or exceed the specified minimum score threshold.
 *
 * @param taskType - The task type to filter by
 * @param minScore - Minimum score threshold (0–100, default 70)
 * @returns Filtered and sorted (descending by score) RoutingRule array
 */
export function getRoutingRulesByTaskType(
  taskType: TaskType,
  minScore: number = 70,
): RoutingRule[] {
  return ROUTING_RULES.filter((rule) => rule.task_scores[taskType] >= minScore).sort(
    (a, b) => b.task_scores[taskType] - a.task_scores[taskType],
  );
}

/**
 * Returns all unique model keys registered in the routing rules.
 */
export function getAllModelKeys(): string[] {
  return ROUTING_RULES.map((rule) => rule.model_key);
}