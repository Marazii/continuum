import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import schema from '../../schemas/lmef-v1.schema.json';

const ajv = new Ajv({ allErrors: true });
addFormats(ajv);
const validate = ajv.compile(schema);

export class ValidationError extends Error {
  public errors: object[];

  constructor(errors: object[]) {
    super('LMEF profile validation failed');
    this.name = 'ValidationError';
    this.errors = errors;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Validates the given data against the LMEF v1 JSON Schema.
 * Throws a ValidationError if validation fails.
 * Returns void on success.
 */
export function validateLmefProfile(data: unknown): void {
  const valid = validate(data);
  if (!valid) {
    const errors = validate.errors ?? [];
    throw new ValidationError(errors as object[]);
  }
}