import Joi from 'joi';
import {
  SiemProvider,
  SiemEventType,
  CreateSiemConfigRequest,
  UpdateSiemConfigRequest,
  SplunkEndpointConfig,
  SentinelEndpointConfig,
  SplunkCredentials,
  SentinelCredentials,
  EventMappingConfig,
  EventMappingEntry,
} from '../../types/siem';

// ---------------------------------------------------------------------------
// Reusable primitive schemas
// ---------------------------------------------------------------------------

const uuidSchema = Joi.string().uuid({ version: ['uuidv4'] });

const siemProviderSchema = Joi.string<SiemProvider>().valid('splunk', 'sentinel');

const siemEventTypeSchema = Joi.string<SiemEventType>().valid(
  'anomaly_alert',
  'audit_log',
  'login',
  'data_export',
  'context_change'
);

// ---------------------------------------------------------------------------
// Event mapping schemas
// ---------------------------------------------------------------------------

const eventMappingEntrySchema = Joi.object<EventMappingEntry>({
  enabled: Joi.boolean().required(),
  splunkIndex: Joi.string().trim().max(255).optional(),
  splunkSourcetype: Joi.string().trim().max(255).optional(),
  sentinelStreamName: Joi.string().trim().max(255).optional(),
  fieldMap: Joi.object()
    .pattern(
      Joi.string().trim().max(255),
      Joi.alternatives().try(Joi.string().trim().max(255), Joi.valid(null))
    )
    .optional(),
});

const eventMappingSchema = Joi.object<EventMappingConfig>()
  .pattern(siemEventTypeSchema, eventMappingEntrySchema)
  .default({});

// ---------------------------------------------------------------------------
// Endpoint config schemas (per provider)
// ---------------------------------------------------------------------------

const splunkEndpointConfigSchema = Joi.object<SplunkEndpointConfig>({
  hecUrl: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .required()
    .messages({
      'string.uri': '"hecUrl" must be a valid HTTP or HTTPS URL',
      'any.required': '"hecUrl" is required for Splunk provider',
    }),
  index: Joi.string().trim().min(1).max(255).required().messages({
    'any.required': '"index" is required for Splunk provider',
  }),
  sourcetype: Joi.string().trim().min(1).max(255).required().messages({
    'any.required': '"sourcetype" is required for Splunk provider',
  }),
  source: Joi.string().trim().min(1).max(255).required().messages({
    'any.required': '"source" is required for Splunk provider',
  }),
  tlsVerify: Joi.boolean().required().messages({
    'any.required': '"tlsVerify" is required for Splunk provider',
  }),
});

const sentinelEndpointConfigSchema = Joi.object<SentinelEndpointConfig>({
  workspaceId: Joi.string().trim().min(1).max(255).required().messages({
    'any.required': '"workspaceId" is required for Sentinel provider',
  }),
  dcrImmutableId: Joi.string().trim().min(1).max(255).required().messages({
    'any.required': '"dcrImmutableId" is required for Sentinel provider',
  }),
  dcrStreamName: Joi.string()
    .trim()
    .min(1)
    .max(255)
    .pattern(/^Custom-/)
    .required()
    .messages({
      'string.pattern.base': '"dcrStreamName" must start with "Custom-"',
      'any.required': '"dcrStreamName" is required for Sentinel provider',
    }),
  region: Joi.string().trim().min(1).max(64).required().messages({
    'any.required': '"region" is required for Sentinel provider',
  }),
});

// ---------------------------------------------------------------------------
// Credential schemas (per provider)
// ---------------------------------------------------------------------------

const splunkCredentialsSchema = Joi.object<SplunkCredentials>({
  hecToken: Joi.string().trim().min(1).max(2048).required().messages({
    'any.required': '"hecToken" is required for Splunk credentials',
    'string.empty': '"hecToken" must not be empty',
  }),
});

const sentinelCredentialsSchema = Joi.object<SentinelCredentials>({
  tenantId: Joi.string().trim().min(1).max(255).required().messages({
    'any.required': '"tenantId" is required for Sentinel credentials',
  }),
  clientId: Joi.string().trim().min(1).max(255).required().messages({
    'any.required': '"clientId" is required for Sentinel credentials',
  }),
  clientSecret: Joi.string().trim().min(1).max(2048).required().messages({
    'any.required': '"clientSecret" is required for Sentinel credentials',
    'string.empty': '"clientSecret" must not be empty',
  }),
});

// ---------------------------------------------------------------------------
// Cross-field validation helpers
// ---------------------------------------------------------------------------

/**
 * Validates that endpointConfig matches the declared provider.
 * Returns a Joi ValidationError-compatible Error or null.
 */
function validateEndpointConfigForProvider(
  provider: SiemProvider,
  endpointConfig: unknown
): Joi.ValidationError | null {
  const schema =
    provider === 'splunk' ? splunkEndpointConfigSchema : sentinelEndpointConfigSchema;
  const { error } = schema.validate(endpointConfig, { abortEarly: false });
  return error ?? null;
}

/**
 * Validates that credentials match the declared provider.
 */
function validateCredentialsForProvider(
  provider: SiemProvider,
  credentials: unknown
): Joi.ValidationError | null {
  const schema =
    provider === 'splunk' ? splunkCredentialsSchema : sentinelCredentialsSchema;
  const { error } = schema.validate(credentials, { abortEarly: false });
  return error ?? null;
}

// ---------------------------------------------------------------------------
// CreateSiemConfigRequest schema
// ---------------------------------------------------------------------------

/**
 * Base shape (without cross-field validation).
 */
const createSiemConfigBaseSchema = Joi.object({
  provider: siemProviderSchema.required().messages({
    'any.only': '"provider" must be one of: splunk, sentinel',
    'any.required': '"provider" is required',
  }),
  displayName: Joi.string().trim().min(1).max(255).required().messages({
    'any.required': '"displayName" is required',
    'string.empty': '"displayName" must not be empty',
    'string.max': '"displayName" must be at most 255 characters',
  }),
  credentials: Joi.object().required().messages({
    'any.required': '"credentials" is required',
  }),
  eventMapping: eventMappingSchema.optional().default({}),
  endpointConfig: Joi.object().required().messages({
    'any.required': '"endpointConfig" is required',
  }),
});

/**
 * Full CreateSiemConfigRequest schema with provider-specific cross-field validation.
 *
 * Usage:
 *   const { error, value } = createSiemConfigSchema.validate(body, { abortEarly: false });
 */
export const createSiemConfigSchema = createSiemConfigBaseSchema.custom(
  (value: CreateSiemConfigRequest, helpers) => {
    const { provider, credentials, endpointConfig } = value;

    const credError = validateCredentialsForProvider(provider, credentials);
    if (credError) {
      return helpers.error('any.custom', {
        message: `credentials validation failed for provider "${provider}": ${credError.message}`,
      });
    }

    const endpointError = validateEndpointConfigForProvider(provider, endpointConfig);
    if (endpointError) {
      return helpers.error('any.custom', {
        message: `endpointConfig validation failed for provider "${provider}": ${endpointError.message}`,
      });
    }

    return value;
  },
  'cross-field provider validation'
);

// ---------------------------------------------------------------------------
// UpdateSiemConfigRequest schema
// ---------------------------------------------------------------------------

/**
 * Base shape for update (all top-level fields optional).
 */
const updateSiemConfigBaseSchema = Joi.object({
  displayName: Joi.string().trim().min(1).max(255).optional().messages({
    'string.empty': '"displayName" must not be empty when provided',
    'string.max': '"displayName" must be at most 255 characters',
  }),
  enabled: Joi.boolean().optional(),
  credentials: Joi.object().optional(),
  eventMapping: eventMappingSchema.optional(),
  endpointConfig: Joi.object().optional(),
})
  .min(1)
  .messages({
    'object.min': 'At least one field must be provided for update',
  });

/**
 * Full UpdateSiemConfigRequest schema.
 *
 * Cross-field validation for credentials/endpointConfig is performed only
 * when a provider hint is available. Because updates are PATCH-style and
 * the provider is immutable after creation, the validator accepts an optional
 * `_provider` hint (stripped before the value is returned) or falls back to
 * validating shape without provider context.
 *
 * Recommended usage — supply the stored provider value from the DB:
 *
 *   const schema = buildUpdateSiemConfigSchema('splunk');
 *   const { error, value } = schema.validate(body, { abortEarly: false });
 */
export const updateSiemConfigSchema = updateSiemConfigBaseSchema;

/**
 * Factory that returns a provider-aware UpdateSiemConfigRequest schema.
 * The returned schema performs the same cross-field validation as the
 * create schema, but only for the fields that are present in the request.
 */
export function buildUpdateSiemConfigSchema(provider: SiemProvider): Joi.ObjectSchema {
  return updateSiemConfigBaseSchema.custom(
    (value: UpdateSiemConfigRequest, helpers) => {
      if (value.credentials !== undefined) {
        const credError = validateCredentialsForProvider(provider, value.credentials);
        if (credError) {
          return helpers.error('any.custom', {
            message: `credentials validation failed for provider "${provider}": ${credError.message}`,
          });
        }
      }

      if (value.endpointConfig !== undefined) {
        const endpointError = validateEndpointConfigForProvider(provider, value.endpointConfig);
        if (endpointError) {
          return helpers.error('any.custom', {
            message: `endpointConfig validation failed for provider "${provider}": ${endpointError.message}`,
          });
        }
      }

      return value;
    },
    'cross-field provider validation for update'
  );
}

// ---------------------------------------------------------------------------
// Convenience validate functions
// ---------------------------------------------------------------------------

export interface ValidationResult<T> {
  value: T;
  error: Joi.ValidationError | undefined;
}

/**
 * Validates a CreateSiemConfigRequest body.
 * Returns `{ value, error }` — error is undefined when validation passes.
 */
export function validateCreateSiemConfig(
  body: unknown
): ValidationResult<CreateSiemConfigRequest> {
  const { value, error } = createSiemConfigSchema.validate(body, {
    abortEarly: false,
    stripUnknown: true,
    convert: true,
  });
  return { value: value as CreateSiemConfigRequest, error };
}

/**
 * Validates an UpdateSiemConfigRequest body without provider-specific checks.
 * Prefer `validateUpdateSiemConfigWithProvider` when the provider is known.
 */
export function validateUpdateSiemConfig(
  body: unknown
): ValidationResult<UpdateSiemConfigRequest> {
  const { value, error } = updateSiemConfigSchema.validate(body, {
    abortEarly: false,
    stripUnknown: true,
    convert: true,
  });
  return { value: value as UpdateSiemConfigRequest, error };
}

/**
 * Validates an UpdateSiemConfigRequest body with provider-specific credential
 * and endpoint config checks.
 */
export function validateUpdateSiemConfigWithProvider(
  body: unknown,
  provider: SiemProvider
): ValidationResult<UpdateSiemConfigRequest> {
  const schema = buildUpdateSiemConfigSchema(provider);
  const { value, error } = schema.validate(body, {
    abortEarly: false,
    stripUnknown: true,
    convert: true,
  });
  return { value: value as UpdateSiemConfigRequest, error };
}

// ---------------------------------------------------------------------------
// Export individual sub-schemas for unit testing and reuse
// ---------------------------------------------------------------------------

export {
  splunkEndpointConfigSchema,
  sentinelEndpointConfigSchema,
  splunkCredentialsSchema,
  sentinelCredentialsSchema,
  eventMappingSchema,
  eventMappingEntrySchema,
  siemProviderSchema,
  siemEventTypeSchema,
};