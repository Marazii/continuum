import { z } from 'zod';

export const SourceReferenceSchema = z.object({
  conversation_id: z.string(),
  message_id: z.string(),
  author_role: z.enum(['user', 'assistant', 'system', 'tool']),
  timestamp: z.number().nullable(),
  excerpt: z.string().max(300),
});

export const ExtractedSignalSchema = z.object({
  signal_id: z.string().uuid(),
  dimension: z.enum([
    'factual_profile',
    'reasoning_style',
    'communication_profile',
    'knowledge_graph',
    'emotional_fingerprint',
  ]),
  sub_dimension: z.string().min(1),
  value: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]),
  confidence: z.number().min(0).max(1),
  sources: z.array(SourceReferenceSchema).min(1),
  extraction_method: z.enum([
    'pattern_match',
    'heuristic',
    'frequency_analysis',
    'keyword_detection',
  ]),
  raw_evidence: z.array(z.string()),
});

export const ExtractionErrorSchema = z.object({
  conversation_id: z.string().optional(),
  message_id: z.string().optional(),
  error_type: z.enum([
    'parse_error',
    'invalid_content',
    'missing_field',
    'schema_violation',
  ]),
  message: z.string(),
});

export const ExtractionStatsSchema = z.object({
  signals_by_dimension: z.record(
    z.enum([
      'factual_profile',
      'reasoning_style',
      'communication_profile',
      'knowledge_graph',
      'emotional_fingerprint',
    ]),
    z.number().int().nonnegative()
  ),
  conversations_processed: z.number().int().nonnegative(),
  messages_processed: z.number().int().nonnegative(),
  user_messages: z.number().int().nonnegative(),
  assistant_messages: z.number().int().nonnegative(),
  skipped_nodes: z.number().int().nonnegative(),
});

export const ExtractionResultSchema = z.object({
  schema_version: z.literal('1.0'),
  source_type: z.literal('chatgpt_export'),
  user_id: z.string().min(1),
  extracted_at: z.string().datetime(),
  conversation_count: z.number().int().nonnegative(),
  message_count: z.number().int().nonnegative(),
  signals: z.array(ExtractedSignalSchema),
  extraction_errors: z.array(ExtractionErrorSchema),
  stats: ExtractionStatsSchema,
});

// Inferred TypeScript types from Zod schemas
export type SourceReferenceSchemaType = z.infer<typeof SourceReferenceSchema>;
export type ExtractedSignalSchemaType = z.infer<typeof ExtractedSignalSchema>;
export type ExtractionErrorSchemaType = z.infer<typeof ExtractionErrorSchema>;
export type ExtractionStatsSchemaType = z.infer<typeof ExtractionStatsSchema>;
export type ExtractionResultSchemaType = z.infer<typeof ExtractionResultSchema>;