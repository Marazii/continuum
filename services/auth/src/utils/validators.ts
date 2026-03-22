import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(128).regex(
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
    'Password must contain uppercase, lowercase, and number'
  ),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

export const requestPasswordResetSchema = z.object({
  email: z.string().email(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(64).max(64),
  newPassword: z.string().min(8).max(128).regex(
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
    'Password must contain uppercase, lowercase, and number'
  ),
});

export const verifyEmailSchema = z.object({
  token: z.string().min(64).max(64),
});

export const oauthCallbackSchema = z.object({
  provider: z.enum(['google', 'github']),
  code: z.string().min(1),
  redirectUri: z.string().url(),
});

export class ValidationError extends Error {
  public readonly errors: z.ZodError;

  constructor(errors: z.ZodError) {
    super('Validation failed');
    this.name = 'ValidationError';
    this.errors = errors;

    // Maintains proper stack trace in V8
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, ValidationError);
    }
  }

  /**
   * Returns a human-readable summary of all validation issues.
   */
  get fieldErrors(): Record<string, string[]> {
    const result: Record<string, string[]> = {};
    for (const issue of this.errors.issues) {
      const path = issue.path.length > 0 ? issue.path.join('.') : '_root';
      if (!result[path]) {
        result[path] = [];
      }
      result[path].push(issue.message);
    }
    return result;
  }
}

/**
 * Validates `data` against the provided Zod schema.
 *
 * @param schema  - Any Zod schema to validate against.
 * @param data    - The unknown input to validate.
 * @returns The parsed and type-narrowed data on success.
 * @throws {ValidationError} When validation fails, carrying the full ZodError.
 */
export function validate<T>(schema: z.ZodSchema<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new ValidationError(result.error);
  }
  return result.data;
}