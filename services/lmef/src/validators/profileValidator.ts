import { validateLmefProfile } from '@continuum/lmef-schema';
import { AppError } from '@continuum/shared/src/errors';

export function assertValidLmefProfile(data: unknown): void {
  const result = validateLmefProfile(data);

  if (!result.valid) {
    const joinedErrors = result.errors
      .map((err: { message?: string; instancePath?: string; schemaPath?: string }) => {
        const path = err.instancePath ? `${err.instancePath}: ` : '';
        return `${path}${err.message ?? 'unknown error'}`;
      })
      .join('; ');

    throw new AppError(`Invalid LMEF profile: ${joinedErrors}`, 400);
  }
}