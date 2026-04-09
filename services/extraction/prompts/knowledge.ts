import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import type { KnowledgeGraph } from "../nlp-extractor";

const SYSTEM_PROMPT = `You are an expert knowledge analyst and ontologist specializing in extracting structured knowledge profiles from human-AI conversation data.

Your task is to analyze conversation signals and extract a comprehensive knowledge graph that represents the person's domains of expertise, areas of interest, and skill indicators.

You MUST respond with valid JSON only — no markdown, no explanation, no preamble. The JSON must conform exactly to the schema provided.

Guidelines for extraction:
- **domains**: Identify distinct knowledge domains (e.g., "machine learning", "tax law", "Renaissance art"). For each domain:
  - name: concise, canonical domain name (lowercase, use industry-standard terminology)
  - proficiency: one of "novice" | "beginner" | "intermediate" | "advanced" | "expert"
  - evidence_phrases: 2–6 direct quotes or paraphrases from conversations that justify the proficiency rating
- **interests**: Topics the person shows curiosity about but may not have deep expertise in (array of strings, lowercase)
- **skill_indicators**: Observable capabilities demonstrated in conversations (e.g., "writes SQL queries", "debugs Python code", "structures legal arguments")

Proficiency calibration:
- novice: asks basic definitional questions, relies heavily on explanations
- beginner: understands fundamentals, asks "how to" questions
- intermediate: applies concepts, asks nuanced questions, catches some errors
- advanced: deep understanding, discusses edge cases, contributes novel framings
- expert: authoritative, corrects the AI, discusses cutting-edge or highly specialized aspects

If a domain appears only once with minimal signal, omit it unless the evidence is very strong.
Deduplicate overlapping domains by merging them into the broader canonical domain.
Return an empty array [] for any field with no evidence — never return null.`;

const RESPONSE_SCHEMA = `{
  "domains": [
    {
      "name": "string (canonical domain name, lowercase)",
      "proficiency": "novice | beginner | intermediate | advanced | expert",
      "evidence_phrases": ["string", "..."]
    }
  ],
  "interests": ["string"],
  "skill_indicators": ["string"]
}`;

export function buildPrompt(signalChunks: string[]): ChatCompletionMessageParam[] {
  const combinedSignals = signalChunks.join("\n\n---\n\n");

  const userMessage = `Analyze the following conversation signals extracted from a ChatGPT export and extract a structured knowledge graph profile.

## Response Schema
Your response MUST be a single JSON object matching this exact schema:
${RESPONSE_SCHEMA}

## Conversation Signals
${combinedSignals}

## Instructions
1. Scan all signals for mentions of technical topics, professional domains, academic subjects, hobbies, and practical skills.
2. For each identified domain, assess proficiency based on the depth and sophistication of engagement.
3. Distinguish between domains (areas of knowledge) and interests (areas of curiosity without deep expertise).
4. Extract concrete skill indicators — specific, observable capabilities demonstrated in the conversations.
5. Evidence phrases should be direct quotes or close paraphrases that justify your proficiency assessment.
6. Be conservative with "expert" and "advanced" ratings — require clear evidence of deep mastery.
7. Merge closely related subdomains (e.g., "React", "Vue", "Angular" → "frontend web development" unless proficiency differs significantly).

Respond with only the JSON object. No additional text.`;

  return [
    {
      role: "system",
      content: SYSTEM_PROMPT,
    },
    {
      role: "user",
      content: userMessage,
    },
  ];
}

export function parseResponse(raw: string): KnowledgeGraph {
  let parsed: unknown;

  // Strip any accidental markdown code fences
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();

  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    throw new Error(
      `knowledge.parseResponse: Failed to parse LLM response as JSON. Raw: ${raw.slice(0, 500)}`
    );
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error(
      `knowledge.parseResponse: Expected a JSON object at the root level.`
    );
  }

  const obj = parsed as Record<string, unknown>;

  // Validate and normalize domains
  const rawDomains = obj.domains;
  if (!Array.isArray(rawDomains)) {
    throw new Error(
      `knowledge.parseResponse: 'domains' must be an array.`
    );
  }

  const validProficiencyLevels = new Set([
    "novice",
    "beginner",
    "intermediate",
    "advanced",
    "expert",
  ]);

  const domains = rawDomains.map((d: unknown, idx: number) => {
    if (typeof d !== "object" || d === null || Array.isArray(d)) {
      throw new Error(
        `knowledge.parseResponse: domains[${idx}] must be an object.`
      );
    }
    const domain = d as Record<string, unknown>;

    if (typeof domain.name !== "string" || domain.name.trim() === "") {
      throw new Error(
        `knowledge.parseResponse: domains[${idx}].name must be a non-empty string.`
      );
    }

    if (
      typeof domain.proficiency !== "string" ||
      !validProficiencyLevels.has(domain.proficiency)
    ) {
      throw new Error(
        `knowledge.parseResponse: domains[${idx}].proficiency must be one of: ${[...validProficiencyLevels].join(", ")}. Got: ${domain.proficiency}`
      );
    }

    const evidencePhrases = domain.evidence_phrases;
    if (!Array.isArray(evidencePhrases)) {
      throw new Error(
        `knowledge.parseResponse: domains[${idx}].evidence_phrases must be an array.`
      );
    }

    const normalizedEvidencePhrases = evidencePhrases.map(
      (phrase: unknown, pIdx: number) => {
        if (typeof phrase !== "string") {
          throw new Error(
            `knowledge.parseResponse: domains[${idx}].evidence_phrases[${pIdx}] must be a string.`
          );
        }
        return phrase.trim();
      }
    );

    return {
      name: domain.name.trim().toLowerCase(),
      proficiency: domain.proficiency as
        | "novice"
        | "beginner"
        | "intermediate"
        | "advanced"
        | "expert",
      evidence_phrases: normalizedEvidencePhrases.filter((p) => p.length > 0),
    };
  });

  // Validate and normalize interests
  const rawInterests = obj.interests;
  if (!Array.isArray(rawInterests)) {
    throw new Error(
      `knowledge.parseResponse: 'interests' must be an array.`
    );
  }

  const interests = rawInterests.map((item: unknown, idx: number) => {
    if (typeof item !== "string") {
      throw new Error(
        `knowledge.parseResponse: interests[${idx}] must be a string.`
      );
    }
    return item.trim().toLowerCase();
  }).filter((s) => s.length > 0);

  // Validate and normalize skill_indicators
  const rawSkillIndicators = obj.skill_indicators;
  if (!Array.isArray(rawSkillIndicators)) {
    throw new Error(
      `knowledge.parseResponse: 'skill_indicators' must be an array.`
    );
  }

  const skillIndicators = rawSkillIndicators.map(
    (item: unknown, idx: number) => {
      if (typeof item !== "string") {
        throw new Error(
          `knowledge.parseResponse: skill_indicators[${idx}] must be a string.`
        );
      }
      return item.trim();
    }
  ).filter((s) => s.length > 0);

  const knowledgeGraph: KnowledgeGraph = {
    domains,
    interests,
    skill_indicators: skillIndicators,
  };

  return knowledgeGraph;
}

// ─── Enriched Extraction ──────────────────────────────────────────────────────

import type { EnrichedKnowledgeGraph, EnrichedKnowledgeDomain, EnrichedTopicCluster, AnnotatedValue } from '../types/enriched-profile';

const ENRICHED_KNOWLEDGE_SYSTEM_PROMPT = `You are an expert knowledge analyst. Analyze conversation signals and extract a structured knowledge profile with categories, explanations, and topic clusters.

For each domain, provide:
- name: canonical domain name
- category: one of "Programming", "Business", "Creative", "Science", "Engineering", "Design", "Finance", "Health", "Education", "Other"
- proficiency: novice|beginner|intermediate|advanced|expert
- confidence: 0.0-1.0
- explanation: Why you rated this proficiency level. E.g., "You discuss React hooks, custom renderers, and performance optimization — indicating advanced knowledge"
- evidence: up to 3 conversation snippets
- inferred: true if deduced from conversation patterns, false if user explicitly stated expertise level

For interests and skills, wrap each in AnnotatedValue.

Also extract topic_clusters — groups of related topics that frequently appear together:
- cluster_name: descriptive name (e.g., "Frontend Development", "Startup Operations")
- topics: list of specific topics in this cluster
- conversation_count: how many conversations touched this cluster

Output JSON:
{
  "domains": [{ "name": "react", "category": "Programming", "proficiency": "advanced", "confidence": 0.9, "explanation": "...", "evidence": [...], "inferred": true }],
  "interests": [{ "value": "machine learning", "confidence": 0.7, "evidence": [...], "explanation": "You've asked exploratory questions about ML in 5 conversations", "inferred": true, "mention_count": 5 }],
  "skill_indicators": [{ "value": "writes SQL queries", ... }],
  "topic_clusters": [{ "cluster_name": "Frontend Development", "topics": ["react", "typescript", "css"], "conversation_count": 23 }]
}

Rules: Output ONLY valid JSON.`;

const ENRICHED_KNOWLEDGE_USER_PROMPT = `Analyze these conversation signals and extract an enriched knowledge graph with categories and topic clusters.

Conversation Signals:
{SIGNAL_CHUNKS}

Return enriched JSON with explanations for each domain, interest, and skill.`;

export function buildEnrichedPrompt(signalChunks: string[]): ChatCompletionMessageParam[] {
  const combined = signalChunks.join("\n\n---\n\n");
  return [
    { role: "system", content: ENRICHED_KNOWLEDGE_SYSTEM_PROMPT },
    { role: "user", content: ENRICHED_KNOWLEDGE_USER_PROMPT.replace("{SIGNAL_CHUNKS}", combined) },
  ];
}

export function parseEnrichedResponse(raw: string): EnrichedKnowledgeGraph {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const flat = parseResponse(raw);
    return wrapFlatKnowledge(flat);
  }

  function toAnnotated<T>(val: unknown, fallback: T): AnnotatedValue<T> {
    if (val && typeof val === 'object' && 'value' in (val as any)) {
      const a = val as any;
      return {
        value: a.value ?? fallback,
        confidence: typeof a.confidence === 'number' ? Math.max(0, Math.min(1, a.confidence)) : 0.5,
        evidence: Array.isArray(a.evidence) ? a.evidence.filter((e: any) => typeof e === 'string').slice(0, 3) : [],
        explanation: typeof a.explanation === 'string' ? a.explanation : '',
        inferred: typeof a.inferred === 'boolean' ? a.inferred : true,
        mention_count: typeof a.mention_count === 'number' ? a.mention_count : 1,
      };
    }
    return { value: fallback, confidence: 0.5, evidence: [], explanation: '', inferred: true, mention_count: 1 };
  }

  const domains: EnrichedKnowledgeDomain[] = Array.isArray(parsed.domains)
    ? parsed.domains.map((d: any) => ({
        name: d.name ?? '',
        category: d.category ?? 'Other',
        proficiency: d.proficiency ?? 'beginner',
        confidence: typeof d.confidence === 'number' ? d.confidence : 0.5,
        explanation: d.explanation ?? '',
        evidence: Array.isArray(d.evidence) ? d.evidence.filter((e: any) => typeof e === 'string').slice(0, 3) : [],
        inferred: typeof d.inferred === 'boolean' ? d.inferred : true,
      }))
    : [];

  const interests = Array.isArray(parsed.interests)
    ? parsed.interests.map((item: any) => toAnnotated(item, typeof item === 'string' ? item : item?.value ?? ''))
    : [];

  const skillIndicators = Array.isArray(parsed.skill_indicators)
    ? parsed.skill_indicators.map((item: any) => toAnnotated(item, typeof item === 'string' ? item : item?.value ?? ''))
    : [];

  const topicClusters: EnrichedTopicCluster[] = Array.isArray(parsed.topic_clusters)
    ? parsed.topic_clusters.map((c: any) => ({
        cluster_name: c.cluster_name ?? '',
        topics: Array.isArray(c.topics) ? c.topics.filter((t: any) => typeof t === 'string') : [],
        conversation_count: typeof c.conversation_count === 'number' ? c.conversation_count : 0,
      }))
    : [];

  return { domains, interests, skill_indicators: skillIndicators, topic_clusters: topicClusters };
}

function wrapFlatKnowledge(flat: KnowledgeGraph): EnrichedKnowledgeGraph {
  return {
    domains: flat.domains.map(d => ({
      name: d.name,
      category: 'Other',
      proficiency: d.proficiency,
      confidence: 0.5,
      explanation: '',
      evidence: d.evidence_phrases.slice(0, 3),
      inferred: true,
    })),
    interests: flat.interests.map(i => ({ value: i, confidence: 0.5, evidence: [], explanation: '', inferred: true, mention_count: 1 })),
    skill_indicators: flat.skill_indicators.map(s => ({ value: s, confidence: 0.5, evidence: [], explanation: '', inferred: true, mention_count: 1 })),
    topic_clusters: [],
  };
}