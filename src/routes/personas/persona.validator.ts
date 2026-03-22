import { z } from 'zod';
import { PersonaError, PersonaErrorCode } from '../../services/personas/persona.types';

const createPersonaSchema = z.object({
  name: z
    .string({ required_error: 'Name is required' })
    .min(1, 'Name must be at least 1 character')
    .max(100, 'Name must not exceed 100 characters'),
  description: z
    .string()
    .max(500, 'Description must not exceed 500 characters')
    .optional(),
  metadata: z
    .record(z.unknown())
    .optional(),
  cloneFromPersonaId: z
    .string()
    .uuid('cloneFromPersonaId must be a valid UUID')
    .optional(),
});

const updatePersonaSchema = z.object({
  name: z
    .string()
    .min(1, 'Name must be at least 1 character')
    .max(100, 'Name must not exceed 100 characters')
    .optional(),
  description: z
    .string()
    .max(500, 'Description must not exceed 500 characters')
    .optional(),
  metadata: z
    .record(z.unknown())
    .optional(),
});

export type CreatePersonaInput = z.infer<typeof createPersonaSchema>;
export type UpdatePersonaInput = z.infer<typeof updatePersonaSchema>;

export function validateCreatePersona(data: unknown): CreatePersonaInput {
  const result = createPersonaSchema.safeParse(data);
  if (!result.success) {
    const messages = result.error.errors
      .map((err) => `${err.path.join('.') || 'root'}: ${err.message}`)
      .join('; ');
    throw new PersonaError(
      PersonaErrorCode.VALIDATION_ERROR,
      `Validation failed: ${messages}`
    );
  }
  return result.data;
}

export function validateUpdatePersona(data: unknown): UpdatePersonaInput {
  const result = updatePersonaSchema.safeParse(data);
  if (!result.success) {
    const messages = result.error.errors
      .map((err) => `${err.path.join('.') || 'root'}: ${err.message}`)
      .join('; ');
    throw new PersonaError(
      PersonaErrorCode.VALIDATION_ERROR,
      `Validation failed: ${messages}`
    );
  }
  return result.data;
}