import {
  RouterSuggestRequest,
  RouterSuggestResponse,
  ConnectedModelRecord,
  ModelScore,
  TaskType,
  RoutingRule,
} from './model-router.types';
import {
  ROUTING_RULES,
  getRoutingRuleByModelKey,
} from './routing-rules.config';

// ---------------------------------------------------------------------------
// Minimal local LmefProfile interface — replace with import from src/types/lmef.ts
// or src/services/lmef/lmef.types.ts when that module is available.
// ---------------------------------------------------------------------------
interface ReasoningStyle {
  primary_mode?: string; // 'analytical' | 'systematic' | 'intuitive' | 'creative' | ...
  [key: string]: unknown;
}

interface CommunicationProfile {
  preferred_style?: string; // 'narrative' | 'expressive' | 'technical' | 'concise' | ...
  [key: string]: unknown;
}

interface KnowledgeGraph {
  primary_domains?: string[];
  [key: string]: unknown;
}

interface LmefProfile {
  reasoning_style?: ReasoningStyle;
  communication_profile?: CommunicationProfile;
  knowledge_graph?: KnowledgeGraph;
  factual_profile?: Record<string, unknown>;
  emotional_fingerprint?: Record<string, unknown>;
  privacy?: Record<string, unknown>;
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// Minimal DatabaseClient interface — should be replaced with the project's
// actual Knex/TypeORM/pg-pool wrapper once that module is known.
// ---------------------------------------------------------------------------
export interface DatabaseClient {
  query<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ): Promise<{ rows: T[] }>;
}

// ---------------------------------------------------------------------------
// Task-type keyword registry
// ---------------------------------------------------------------------------
const TASK_KEYWORDS: Record<TaskType, string[]> = {
  coding: [
    'code',
    'coding',
    'debug',
    'debugging',
    'function',
    'class',
    'implement',
    'implementation',
    'api',
    'script',
    'bug',
    'test',
    'testing',
    'deploy',
    'deployment',
    'refactor',
    'refactoring',
    'typescript',
    'javascript',
    'python',
    'java',
    'golang',
    'rust',
    'c++',
    'sql',
    'database',
    'algorithm',
    'programming',
    'compiler',
    'runtime',
    'library',
    'framework',
    'module',
    'package',
    'repository',
    'git',
    'pull request',
    'pr',
    'dockerfile',
    'kubernetes',
    'endpoint',
    'middleware',
    'schema',
    'migration',
    'unit test',
    'integration test',
    'linting',
    'webpack',
    'vite',
    'nextjs',
    'react',
    'angular',
    'vue',
    'node',
    'express',
    'fastapi',
    'django',
    'flask',
    'regex',
    'regular expression',
    'cli',
    'bash',
    'shell',
    'devops',
    'ci/cd',
    'pipeline',
  ],
  writing: [
    'write',
    'writing',
    'draft',
    'drafting',
    'essay',
    'article',
    'blog',
    'blog post',
    'email',
    'letter',
    'proofread',
    'proofreading',
    'grammar',
    'tone',
    'paragraph',
    'copywrite',
    'copywriting',
    'content',
    'newsletter',
    'press release',
    'cover letter',
    'resume',
    'cv',
    'report',
    'summary',
    'abstract',
    'caption',
    'headline',
    'tagline',
    'slogan',
    'documentation',
    'doc',
    'technical writing',
    'user guide',
    'manual',
    'spec',
    'specification',
    'proposal',
    'memo',
    'transcript',
    'paraphrase',
    'rephrase',
    'rewrite',
    'edit',
    'editing',
    'revise',
    'revision',
  ],
  research: [
    'research',
    'summarize',
    'summarization',
    'explain',
    'explanation',
    'compare',
    'comparison',
    'find',
    'literature',
    'review',
    'what is',
    'how does',
    'overview',
    'background',
    'history',
    'survey',
    'discover',
    'investigate',
    'exploration',
    'explore',
    'source',
    'citation',
    'evidence',
    'fact',
    'information',
    'knowledge',
    'learn about',
    'study',
    'lookup',
    'look up',
    'search for',
  ],
  analysis: [
    'analyze',
    'analysis',
    'data',
    'chart',
    'pattern',
    'trend',
    'statistics',
    'metric',
    'evaluate',
    'benchmark',
    'performance',
    'insight',
    'interpret',
    'interpretation',
    'correlation',
    'regression',
    'dataset',
    'table',
    'graph',
    'visualization',
    'dashboard',
    'kpi',
    'forecast',
    'prediction',
    'modeling',
    'model',
    'segmentation',
    'classification',
    'clustering',
    'anomaly',
    'outlier',
    'report on',
    'measure',
    'quantify',
    'audit',
  ],
  creative: [
    'story',
    'poem',
    'poetry',
    'creative',
    'imagine',
    'imagination',
    'fiction',
    'brainstorm',
    'brainstorming',
    'idea',
    'concept',
    'design',
    'invent',
    'invention',
    'fantasy',
    'sci-fi',
    'narrative',
    'character',
    'worldbuilding',
    'plot',
    'screenplay',
    'script',
    'lyrics',
    'song',
    'art',
    'artistic',
    'illustration',
    'metaphor',
    'analogy',
    'satirical',
    'humor',
    'joke',
    'satire',
    'parody',
    'playful',
    'whimsical',
    'novel',
    'short story',
  ],
  math: [
    'calculate',
    'calculation',
    'equation',
    'math',
    'mathematics',
    'formula',
    'solve',
    'integral',
    'derivative',
    'probability',
    'linear algebra',
    'matrix',
    'vector',
    'calculus',
    'geometry',
    'algebra',
    'arithmetic',
    'theorem',
    'proof',
    'number theory',
    'combinatorics',
    'permutation',
    'combination',
    'limit',
    'series',
    'summation',
    'differential',
    'polynomial',
    'trigonometry',
    'logarithm',
    'exponent',
    'fraction',
    'ratio',
    'proportion',
    'percentage',
    'optimize',
    'optimization',
    'maximize',
    'minimize',
    'constraint',
    'variable',
    'function',
    'graph',
  ],
  conversation: [
    'chat',
    'discuss',
    'discussion',
    'opinion',
    'tell me',
    'help me think',
    'advice',
    'recommend',
    'recommendation',
    'suggest',
    'suggestion',
    'talk',
    'conversation',
    'question',
    'ask',
    'wonder',
    'curious',
    'what do you think',
    'your thoughts',
    'perspective',
    'view',
    'feeling',
    'experience',
    'share',
    'reflec',
    'mentor',
    'coach',
    'feedback',
    'thoughts on',
    'weigh in',
  ],
  unknown: [],
};

// Domain-to-task-type alignment for LMEF knowledge_graph bonus
const DOMAIN_TASK_ALIGNMENT: Partial<Record<TaskType, string[]>> = {
  coding: [
    'software',
    'programming',
    'engineering',
    'technology',
    'computing',
    'computer science',
    'it',
    'data engineering',
    'devops',
    'security',
    'networking',
  ],
  writing: [
    'writing',
    'journalism',
    'literature',
    'communications',
    'marketing',
    'content',
    'media',
    'publishing',
    'english',
    'linguistics',
  ],
  research: [
    'research',
    'academia',
    'science',
    'social science',
    'history',
    'philosophy',
    'education',
    'law',
    'policy',
    'medicine',
    'biology',
    'chemistry',
    'physics',
  ],
  analysis: [
    'data science',
    'analytics',
    'business intelligence',
    'finance',
    'economics',
    'statistics',
    'quantitative',
    'operations',
    'strategy',
  ],
  creative: [
    'art',
    'design',
    'creative writing',
    'music',
    'film',
    'storytelling',
    'game design',
    'ux',
    'product design',
  ],
  math: [
    'mathematics',
    'physics',
    'engineering',
    'quantitative finance',
    'actuarial',
    'statistics',
    'applied math',
  ],
  conversation: [
    'psychology',
    'coaching',
    'therapy',
    'hr',
    'management',
    'leadership',
    'communication',
  ],
};

// ---------------------------------------------------------------------------
// ModelRouterService
// ---------------------------------------------------------------------------
export class ModelRouterService {
  constructor(private db: DatabaseClient) {}

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------

  /**
   * Main entry point — validates user owns connected models, classifies task,
   * scores models, and returns a ranked recommendation list.
   */
  async suggestModels(
    userId: string,
    request: RouterSuggestRequest
  ): Promise<RouterSuggestResponse> {
    const topK = Math.min(request.top_k ?? 3, 10);

    // 1. Classify task type synchronously
    const detectedTaskType = this.classifyTaskType(request.task_description);

    // 2. Fetch active connected models for user (optionally scoped to persona)
    const connectedModels = await this.getActiveConnectedModels(
      userId,
      request.persona_id
    );

    // 3. Fetch LMEF profile (gracefully undefined if not available)
    const lmefProfile = await this.getLmefProfile(userId, request.persona_id);

    // 4. Score and rank models
    const allScores = this.scoreModels(
      connectedModels,
      detectedTaskType,
      lmefProfile
    );

    // Sort descending by score, then alphabetically by display_name for stability
    allScores.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.display_name.localeCompare(b.display_name);
    });

    const ranked = allScores.slice(0, topK);

    // 5. Build summary (first 120 chars of description, trimmed)
    const summary = request.task_description.trim().slice(0, 120);

    return {
      detected_task_type: detectedTaskType,
      task_description_summary: summary,
      ranked_models: ranked,
      total_connected_models: connectedModels.length,
      persona_id: request.persona_id ?? null,
      evaluated_at: new Date().toISOString(),
    };
  }

  // -------------------------------------------------------------------------
  // Public for testing
  // -------------------------------------------------------------------------

  /**
   * Classifies free-text task description into a TaskType using keyword/pattern
   * heuristics.  Pure synchronous — no external calls.
   */
  classifyTaskType(taskDescription: string): TaskType {
    const lower = taskDescription.toLowerCase();

    // Count keyword hits per task type (excluding 'unknown')
    const orderedTypes: TaskType[] = [
      'coding',
      'math',
      'analysis',
      'writing',
      'research',
      'creative',
      'conversation',
    ];

    const scores: Partial<Record<TaskType, number>> = {};

    for (const taskType of orderedTypes) {
      const keywords = TASK_KEYWORDS[taskType];
      let hits = 0;
      for (const kw of keywords) {
        if (lower.includes(kw)) {
          hits += 1;
        }
      }
      scores[taskType] = hits;
    }

    // Find the type with the highest hit count
    let bestType: TaskType = 'unknown';
    let bestCount = 0;

    for (const taskType of orderedTypes) {
      const count = scores[taskType] ?? 0;
      if (count > bestCount) {
        bestCount = count;
        bestType = taskType;
      }
    }

    return bestType;
  }

  // -------------------------------------------------------------------------
  // Private helpers
  // -------------------------------------------------------------------------

  /**
   * Fetches active connected models for the user, optionally verifying persona
   * ownership when persona_id is supplied.
   */
  private async getActiveConnectedModels(
    userId: string,
    personaId?: string
  ): Promise<ConnectedModelRecord[]> {
    // If persona_id is provided, verify it belongs to the user first
    if (personaId) {
      const personaResult = await this.db.query<{ id: string }>(
        `SELECT id FROM personas WHERE id = $1 AND user_id = $2 LIMIT 1`,
        [personaId, userId]
      );
      if (personaResult.rows.length === 0) {
        throw new Error(
          `Persona ${personaId} not found or does not belong to user ${userId}`
        );
      }
    }

    const result = await this.db.query<ConnectedModelRecord>(
      `SELECT
         id,
         user_id,
         model_provider,
         model_name,
         display_name,
         is_active,
         COALESCE(metadata, '{}') AS metadata
       FROM connected_models
       WHERE user_id = $1
         AND is_active = TRUE
       ORDER BY connected_at ASC`,
      [userId]
    );

    return result.rows;
  }

  /**
   * For each connected model, look up its RoutingRule and compute a composite
   * score.
   *
   * Score = task_type_score * 0.70  +  lmef_affinity_bonus (0–30 pts)
   *
   * If no RoutingRule found for a model, assigns a base score of 50.
   */
  private scoreModels(
    connectedModels: ConnectedModelRecord[],
    taskType: TaskType,
    lmefProfile?: LmefProfile
  ): ModelScore[] {
    return connectedModels.map((model) => {
      const rule = getRoutingRuleByModelKey(
        model.model_provider,
        model.model_name
      );

      let baseScore: number;
      let strengthScores: Partial<Record<TaskType, number>> = {};

      if (rule) {
        baseScore = rule.task_scores[taskType] ?? 50;
        strengthScores = { ...rule.task_scores };
      } else {
        baseScore = 50;
      }

      const affinityBonus = this.computeLmefAffinityBonus(
        taskType,
        lmefProfile
      );

      // Weighted composite: 70% base, 30% affinity (bonus already on 0-30 scale)
      const compositeScore = Math.min(
        100,
        Math.round(baseScore * 0.7 + affinityBonus)
      );

      const rationale = this.buildRationale(
        model,
        rule,
        taskType,
        baseScore,
        affinityBonus
      );

      return {
        connected_model_id: model.id,
        model_provider: model.model_provider,
        model_name: model.model_name,
        display_name: model.display_name,
        score: compositeScore,
        rationale,
        task_type_match: taskType,
        strength_scores: strengthScores,
      };
    });
  }

  /**
   * Computes an LMEF affinity bonus (0–30 pts) based on the user's LMEF profile
   * and the detected task type.
   *
   * - Reasoning style match     (up to 10 pts)
   * - Communication style match (up to 10 pts)
   * - Knowledge domain match    (up to 10 pts)
   */
  private computeLmefAffinityBonus(
    taskType: TaskType,
    lmefProfile?: LmefProfile
  ): number {
    if (!lmefProfile) return 0;

    let bonus = 0;

    // --- Reasoning style match (up to 10 pts) ---
    const analyticalTaskTypes: TaskType[] = ['coding', 'math', 'analysis'];
    const analyticalModes = ['analytical', 'systematic'];
    const primaryMode =
      lmefProfile.reasoning_style?.primary_mode?.toLowerCase() ?? '';

    if (
      analyticalTaskTypes.includes(taskType) &&
      analyticalModes.some((m) => primaryMode.includes(m))
    ) {
      bonus += 10;
    }

    // --- Communication profile match (up to 10 pts) ---
    const expressiveTaskTypes: TaskType[] = ['writing', 'creative'];
    const expressiveStyles = ['narrative', 'expressive'];
    const preferredStyle =
      lmefProfile.communication_profile?.preferred_style?.toLowerCase() ?? '';

    if (
      expressiveTaskTypes.includes(taskType) &&
      expressiveStyles.some((s) => preferredStyle.includes(s))
    ) {
      bonus += 10;
    }

    // --- Knowledge graph domain match (up to 10 pts) ---
    const primaryDomains: string[] =
      (lmefProfile.knowledge_graph?.primary_domains as string[] | undefined) ??
      [];

    const alignedDomains = DOMAIN_TASK_ALIGNMENT[taskType] ?? [];

    const hasAlignedDomain = primaryDomains.some((domain) => {
      const dl = domain.toLowerCase();
      return alignedDomains.some(
        (aligned) => dl.includes(aligned) || aligned.includes(dl)
      );
    });

    if (hasAlignedDomain) {
      bonus += 10;
    }

    return bonus;
  }

  /**
   * Generates a human-readable rationale string for a model score.
   */
  private buildRationale(
    model: ConnectedModelRecord,
    rule: RoutingRule | undefined,
    taskType: TaskType,
    baseScore: number,
    affinityBonus: number
  ): string {
    const displayName = model.display_name || model.model_name;
    const compositeScore = Math.min(
      100,
      Math.round(baseScore * 0.7 + affinityBonus)
    );

    if (!rule) {
      return (
        `${displayName} does not have a known routing profile; ` +
        `a default base score of 50 was used. Composite score: ${compositeScore}/100.`
      );
    }

    const taskLabel = taskType.charAt(0).toUpperCase() + taskType.slice(1);
    const parts: string[] = [];

    parts.push(
      `${displayName} scores ${baseScore}/100 for ${taskLabel.toLowerCase()} tasks.`
    );

    // Add model-specific context from routing rules
    if (rule.notes) {
      parts.push(rule.notes);
    }

    // Describe affinity bonus
    if (affinityBonus > 0) {
      const bonusBreakdown: string[] = [];

      const analyticalTaskTypes: TaskType[] = ['coding', 'math', 'analysis'];
      const expressiveTaskTypes: TaskType[] = ['writing', 'creative'];

      if (analyticalTaskTypes.includes(taskType) && affinityBonus >= 10) {
        bonusBreakdown.push('analytical/systematic reasoning style detected');
      }
      if (expressiveTaskTypes.includes(taskType) && affinityBonus >= 10) {
        bonusBreakdown.push('narrative/expressive communication style detected');
      }
      if (affinityBonus % 10 === 0 && affinityBonus / 10 > bonusBreakdown.length) {
        bonusBreakdown.push('knowledge domain alignment detected');
      } else if (
        bonusBreakdown.length === 0 ||
        (affinityBonus === 10 && bonusBreakdown.length === 0)
      ) {
        bonusBreakdown.push('LMEF profile alignment detected');
      }

      parts.push(
        `LMEF affinity: +${affinityBonus} pts (${bonusBreakdown.join('; ')}).`
      );
    } else {
      parts.push('No LMEF affinity bonus applied.');
    }

    parts.push(`Final composite score: ${compositeScore}/100.`);

    return parts.join(' ');
  }

  /**
   * Fetches the LMEF profile for the user (or persona if persona_id given).
   * Returns undefined if not found — scoring degrades gracefully without LMEF context.
   */
  private async getLmefProfile(
    userId: string,
    personaId?: string
  ): Promise<LmefProfile | undefined> {
    try {
      if (personaId) {
        // Fetch the active profile version for the persona
        const result = await this.db.query<{ profile_data: LmefProfile }>(
          `SELECT pv.profile_data
           FROM profile_versions pv
           INNER JOIN lmef_profiles lp ON lp.id = pv.profile_id
           INNER JOIN personas p ON p.lmef_profile_id = lp.id
           WHERE p.id = $1
             AND p.user_id = $2
             AND pv.is_active = TRUE
           ORDER BY pv.created_at DESC
           LIMIT 1`,
          [personaId, userId]
        );

        if (result.rows.length > 0) {
          return result.rows[0].profile_data;
        }

        // Fallback: try lmef_profiles directly linked to persona
        const directResult = await this.db.query<{ profile_data: LmefProfile }>(
          `SELECT lp.profile_data
           FROM lmef_profiles lp
           INNER JOIN personas p ON p.lmef_profile_id = lp.id
           WHERE p.id = $1
             AND p.user_id = $2
           LIMIT 1`,
          [personaId, userId]
        );

        if (directResult.rows.length > 0) {
          return directResult.rows[0].profile_data;
        }

        return undefined;
      }

      // Fetch user-level LMEF profile (latest active version)
      const result = await this.db.query<{ profile_data: LmefProfile }>(
        `SELECT pv.profile_data
         FROM profile_versions pv
         INNER JOIN lmef_profiles lp ON lp.id = pv.profile_id
         WHERE lp.user_id = $1
           AND pv.is_active = TRUE
           AND lp.persona_id IS NULL
         ORDER BY pv.created_at DESC
         LIMIT 1`,
        [userId]
      );

      if (result.rows.length > 0) {
        return result.rows[0].profile_data;
      }

      // Fallback: any lmef_profile for user without persona scope
      const fallback = await this.db.query<{ profile_data: LmefProfile }>(
        `SELECT profile_data
         FROM lmef_profiles
         WHERE user_id = $1
           AND persona_id IS NULL
         ORDER BY created_at DESC
         LIMIT 1`,
        [userId]
      );

      return fallback.rows.length > 0 ? fallback.rows[0].profile_data : undefined;
    } catch {
      // Graceful degradation — scoring will proceed without LMEF context
      return undefined;
    }
  }
}