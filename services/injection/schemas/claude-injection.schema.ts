import { z } from 'zod';

export const ClaudeInjectionRequestSchema = z.object({
  profile_id: z.string().uuid(),
  session_label: z.string().max(120).optional(),
  privacy_level: z.enum(['full', 'anonymized', 'minimal']).default('full'),
  dry_run: z.boolean().default(false),
});

export type ClaudeInjectionRequestInput = z.input<typeof ClaudeInjectionRequestSchema>;
export type ClaudeInjectionRequestOutput = z.output<typeof ClaudeInjectionRequestSchema>;