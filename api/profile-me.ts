/**
 * GET /api/profile/me
 * Returns the authenticated user's primary LMEF profile with all dimensions,
 * plus a flattened elements array for the frontend.
 */

import { Router, Request, Response, NextFunction } from 'express';
import { Pool } from 'pg';
import { requireAuth } from '../middleware/auth.middleware';

const router = Router();
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Map DB column names to frontend dimension keys
const DIMENSION_MAP: Record<string, string> = {
  factual_profile: 'factual',
  reasoning_style: 'reasoning',
  communication_profile: 'communication',
  knowledge_graph: 'knowledge',
  emotional_fingerprint: 'emotional',
};

interface ProfileElement {
  id: string;
  dimension: string;
  key: string;
  value: string;
  category: string;
  source: string;
}

function flattenDimension(
  profileId: string,
  dbColumn: string,
  data: Record<string, unknown> | null,
  sourceMap: Record<string, string>,
): ProfileElement[] {
  if (!data || typeof data !== 'object') return [];

  const dimension = DIMENSION_MAP[dbColumn] || dbColumn;
  const elements: ProfileElement[] = [];

  function getSourceLabel(subKey: string): string {
    const sourceKey = `${dbColumn}.${subKey}`;
    const provider = sourceMap[sourceKey] || 'unknown';
    return provider === 'chatgpt' ? 'ChatGPT' :
      provider === 'claude' ? 'Claude' :
      provider === 'gemini' ? 'Gemini' :
      provider === 'perplexity' ? 'Perplexity' :
      provider;
  }

  function formatKey(k: string): string {
    return k.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());
  }

  function formatScalar(val: unknown): string {
    if (val === null || val === undefined) return '';
    if (typeof val === 'string') return val;
    if (typeof val === 'number') return String(Math.round(val * 100) / 100);
    if (typeof val === 'boolean') return val ? 'Yes' : 'No';
    if (Array.isArray(val)) return val.filter(v => typeof v === 'string').join(', ');
    if (typeof val === 'object') {
      const obj = val as Record<string, unknown>;
      // Extract readable fields from common object shapes
      if (obj.description) return String(obj.description);
      if (obj.driver) return `${obj.driver}${obj.category ? ` (${obj.category})` : ''}`;
      if (obj.indicator) return `${obj.indicator}${obj.frequency ? ` — ${obj.frequency}` : ''}`;
      if (obj.type && obj.description) return `${obj.type}: ${obj.description}`;
      if (obj.type) return String(obj.type);
      if (obj.breadth) return `${obj.breadth} range, ${obj.volatility || ''} volatility`;
      return Object.values(obj).filter(v => typeof v === 'string').join(', ') || JSON.stringify(obj);
    }
    return String(val);
  }

  for (const [key, value] of Object.entries(data)) {
    if (value === null || value === undefined) continue;

    // Case 1: AnnotatedValue object (has .value and .confidence)
    if (typeof value === 'object' && !Array.isArray(value) && 'value' in (value as any) && 'confidence' in (value as any)) {
      const innerVal = (value as any).value;
      const displayValue = formatScalar(innerVal);
      if (!displayValue) continue; // skip empty values

      elements.push({
        id: `${profileId}:${dbColumn}.${key}`,
        dimension,
        key: formatKey(key),
        value: displayValue,
        category: dimension,
        source: getSourceLabel(key),
      });
      continue;
    }

    // Case 1b: Nested object (e.g., personality_traits: { openness: {value, confidence}, ... } or { openness: 0.8, ... })
    if (typeof value === 'object' && !Array.isArray(value)) {
      const obj = value as Record<string, unknown>;
      const entries = Object.entries(obj);
      // Check if this looks like a nested dict of sub-values (not a single AnnotatedValue — that's Case 1)
      if (entries.length > 0) {
        let handled = false;
        for (const [subKey, subVal] of entries) {
          if (subVal === null || subVal === undefined) continue;
          let displayValue: string | null = null;

          if (typeof subVal === 'object' && subVal !== null && 'value' in (subVal as any)) {
            // Sub-value is AnnotatedValue
            const innerVal = (subVal as any).value;
            displayValue = typeof innerVal === 'number' ? `${Math.round(innerVal * 100)}%` : formatScalar(innerVal);
          } else if (typeof subVal === 'number') {
            displayValue = `${Math.round(subVal * 100)}%`;
          } else if (typeof subVal === 'string') {
            displayValue = subVal;
          }

          if (!displayValue) continue;
          handled = true;
          elements.push({
            id: `${profileId}:${dbColumn}.${key}.${subKey}`,
            dimension,
            key: formatKey(`${key} ${subKey}`),
            value: displayValue,
            category: dimension,
            source: getSourceLabel(key),
          });
        }
        if (handled) continue;
      }
    }

    // Case 2: Arrays
    if (Array.isArray(value)) {
      if (value.length === 0) continue;

      for (let i = 0; i < value.length; i++) {
        const item = value[i];
        let displayValue: string | null = null;

        if (typeof item === 'string') {
          displayValue = item;
        } else if (typeof item === 'object' && item !== null) {
          // AnnotatedValue: {value, confidence, ...}
          if ('value' in item) {
            displayValue = formatScalar(item.value);
          }
          // Domain objects: {name, category, evidence, ...}
          else if ('name' in item) {
            displayValue = item.category ? `${item.name} (${item.category})` : String(item.name);
          }
          // Topic cluster objects: {cluster_name, topics, conversation_count}
          else if ('cluster_name' in item) {
            const topics = Array.isArray(item.topics) ? item.topics.join(', ') : '';
            displayValue = `${item.cluster_name}${topics ? ': ' + topics : ''}`;
          }
          // Generic object fallback
          else {
            displayValue = formatScalar(item);
          }
        }

        if (!displayValue) continue;
        elements.push({
          id: `${profileId}:${dbColumn}.${key}.${i}`,
          dimension,
          key: formatKey(key),
          value: displayValue,
          category: dimension,
          source: getSourceLabel(key),
        });
      }
      continue;
    }

    // Case 3: Plain scalar value
    const displayValue = formatScalar(value);
    if (!displayValue) continue;

    elements.push({
      id: `${profileId}:${dbColumn}.${key}`,
      dimension,
      key: formatKey(key),
      value: displayValue,
      category: dimension,
      source: getSourceLabel(key),
    });
  }

  return elements;
}

router.get('/me', requireAuth, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = (req as any).user?.sub ?? (req as any).user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }

    const result = await pool.query(
      `SELECT id, user_id, schema_version, version,
              factual_profile, reasoning_style, communication_profile,
              knowledge_graph, emotional_fingerprint, privacy_metadata,
              created_at, updated_at
       FROM lmef_profiles
       WHERE user_id = $1 AND is_primary = true
       LIMIT 1`,
      [userId],
    );

    if (result.rowCount === 0) {
      res.status(200).json({
        profile: null,
        elements: [],
        counts: { factual: 0, reasoning: 0, communication: 0, knowledge: 0, emotional: 0 },
        totalElements: 0,
      });
      return;
    }

    const row = result.rows[0];

    // Extract source map from privacy_metadata
    const sourceMap: Record<string, string> =
      (row.privacy_metadata && typeof row.privacy_metadata === 'object' && row.privacy_metadata.source_map) || {};

    // Flatten each dimension into elements
    const allElements: ProfileElement[] = [];
    const counts: Record<string, number> = {
      factual: 0,
      reasoning: 0,
      communication: 0,
      knowledge: 0,
      emotional: 0,
    };

    const dimensionColumns = [
      'factual_profile',
      'reasoning_style',
      'communication_profile',
      'knowledge_graph',
      'emotional_fingerprint',
    ];

    for (const col of dimensionColumns) {
      const elements = flattenDimension(row.id, col, row[col], sourceMap);
      allElements.push(...elements);
      const dimKey = DIMENSION_MAP[col];
      counts[dimKey] = elements.length;
    }

    // Check if profile has enriched data (AnnotatedValue objects with 'explanation' keys)
    const enrichmentMeta = row.privacy_metadata?.enrichment_metadata;
    const isEnriched = !!enrichmentMeta?.enriched;

    // Build enriched response fields
    let enrichedResponse: Record<string, unknown> = {};
    if (isEnriched) {
      // Extract explicit vs inferred facts from all dimensions
      const explicitFacts: any[] = [];
      const inferredTraits: any[] = [];

      function extractAnnotated(dimData: any, dimName: string) {
        if (!dimData || typeof dimData !== 'object') return;
        for (const [key, val] of Object.entries(dimData)) {
          if (val && typeof val === 'object' && 'value' in (val as any) && 'explanation' in (val as any)) {
            const annotated = val as any;
            const item = {
              dimension: dimName,
              key: key.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()),
              value: annotated.value,
              explanation: annotated.explanation,
              confidence: annotated.confidence,
              evidence: annotated.evidence,
              mention_count: annotated.mention_count,
            };
            if (annotated.inferred === false) {
              explicitFacts.push(item);
            } else {
              inferredTraits.push(item);
            }
          } else if (Array.isArray(val)) {
            for (const arrItem of val) {
              if (arrItem && typeof arrItem === 'object' && 'value' in arrItem && 'explanation' in arrItem) {
                const item = {
                  dimension: dimName,
                  key: key.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()),
                  value: arrItem.value,
                  explanation: arrItem.explanation,
                  confidence: arrItem.confidence,
                  evidence: arrItem.evidence,
                  mention_count: arrItem.mention_count,
                };
                if (arrItem.inferred === false) {
                  explicitFacts.push(item);
                } else {
                  inferredTraits.push(item);
                }
              }
            }
          }
        }
      }

      extractAnnotated(row.factual_profile, 'factual');
      extractAnnotated(row.reasoning_style, 'reasoning');
      extractAnnotated(row.communication_profile, 'communication');
      extractAnnotated(row.knowledge_graph, 'knowledge');
      extractAnnotated(row.emotional_fingerprint, 'emotional');

      // Sort by confidence descending
      explicitFacts.sort((a: any, b: any) => (b.confidence ?? 0) - (a.confidence ?? 0));
      inferredTraits.sort((a: any, b: any) => (b.confidence ?? 0) - (a.confidence ?? 0));

      enrichedResponse = {
        enriched: {
          factual_profile: row.factual_profile,
          reasoning_style: row.reasoning_style,
          communication_profile: row.communication_profile,
          knowledge_graph: row.knowledge_graph,
          emotional_fingerprint: row.emotional_fingerprint,
        },
        summary: enrichmentMeta?.identity_summary?.trim() || null,
        explicitFacts,
        inferredTraits,
        isEnriched: true,
      };
    }

    res.status(200).json({
      profile: {
        id: row.id,
        user_id: row.user_id,
        schema_version: row.schema_version,
        version: row.version,
        factual_profile: row.factual_profile,
        reasoning_style: row.reasoning_style,
        communication_profile: row.communication_profile,
        knowledge_graph: row.knowledge_graph,
        emotional_fingerprint: row.emotional_fingerprint,
        created_at: row.created_at,
        updated_at: row.updated_at,
      },
      elements: allElements,
      counts,
      totalElements: allElements.length,
      ...enrichedResponse,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
