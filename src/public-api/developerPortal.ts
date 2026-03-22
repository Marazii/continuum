import { Router, Request, Response } from 'express';
import swaggerUi from 'swagger-ui-express';

const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'LMEF Public API',
    description: `
# LMEF Third-Party API (v1)

The LMEF (Language Model Engagement Framework) Public API allows third-party developers to
programmatically create and retrieve LMEF profiles. Profiles capture structured information
about users' communication styles, reasoning patterns, and knowledge graphs.

## Authentication

All public API endpoints require an API key passed either as:
- **Authorization header**: \`Authorization: Bearer lmef_<your_key>\`
- **x-api-key header**: \`x-api-key: lmef_<your_key>\`

API keys can be created and managed via the developer endpoints (requires JWT authentication).

## Rate Limits

| Tier       | Requests / Minute |
|------------|-------------------|
| free       | 100               |
| pro        | 1,000             |
| enterprise | 10,000            |

Rate limit headers are included in every response:
- \`X-RateLimit-Limit\`: Maximum requests per window
- \`X-RateLimit-Remaining\`: Remaining requests in current window
- \`X-RateLimit-Reset\`: Unix timestamp when the window resets

## Scopes

API keys are issued with one or more scopes:
- \`profiles:read\` — Read LMEF profiles
- \`profiles:write\` — Create and update LMEF profiles
    `,
    version: '1.0.0',
    contact: {
      name: 'LMEF Developer Support',
      email: 'api-support@lmef.io',
    },
    license: {
      name: 'MIT',
      url: 'https://opensource.org/licenses/MIT',
    },
  },
  servers: [
    {
      url: '/api/public/v1',
      description: 'Public API v1',
    },
    {
      url: '/api/v1/developer',
      description: 'Developer Management API',
    },
  ],
  tags: [
    {
      name: 'Profiles',
      description: 'Create and retrieve LMEF profiles via API key authentication',
    },
    {
      name: 'API Keys',
      description: 'Manage your API keys (requires JWT authentication)',
    },
  ],
  components: {
    securitySchemes: {
      ApiKeyBearer: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'API Key',
        description: 'Pass your LMEF API key as a Bearer token: `Authorization: Bearer lmef_<key>`',
      },
      ApiKeyHeader: {
        type: 'apiKey',
        in: 'header',
        name: 'x-api-key',
        description: 'Pass your LMEF API key in the x-api-key header',
      },
      JwtBearer: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'JWT token issued by the LMEF auth service',
      },
    },
    schemas: {
      ApiKeyTier: {
        type: 'string',
        enum: ['free', 'pro', 'enterprise'],
        description: 'The rate-limit tier for the API key',
        example: 'free',
      },
      ApiKeyScope: {
        type: 'string',
        enum: ['profiles:read', 'profiles:write'],
        description: 'Permission scope granted to the API key',
        example: 'profiles:read',
      },
      ApiKeyPublicView: {
        type: 'object',
        required: [
          'id',
          'key_prefix',
          'name',
          'tier',
          'scopes',
          'is_active',
          'last_used_at',
          'expires_at',
          'created_at',
        ],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Unique identifier for the API key',
            example: '550e8400-e29b-41d4-a716-446655440000',
          },
          key_prefix: {
            type: 'string',
            maxLength: 8,
            description: 'First 8 characters of the raw key (safe to display)',
            example: 'lmef_abc',
          },
          name: {
            type: 'string',
            maxLength: 255,
            description: 'Human-readable label for the key',
            example: 'My Production Key',
          },
          tier: {
            $ref: '#/components/schemas/ApiKeyTier',
          },
          scopes: {
            type: 'array',
            items: {
              $ref: '#/components/schemas/ApiKeyScope',
            },
            description: 'Permission scopes granted to this key',
            example: ['profiles:read', 'profiles:write'],
          },
          is_active: {
            type: 'boolean',
            description: 'Whether the key is currently active',
            example: true,
          },
          last_used_at: {
            type: 'string',
            format: 'date-time',
            nullable: true,
            description: 'Timestamp of last successful use',
            example: '2024-06-01T12:00:00.000Z',
          },
          expires_at: {
            type: 'string',
            format: 'date-time',
            nullable: true,
            description: 'Expiration timestamp (null = never expires)',
            example: '2025-06-01T00:00:00.000Z',
          },
          created_at: {
            type: 'string',
            format: 'date-time',
            description: 'Creation timestamp',
            example: '2024-06-01T00:00:00.000Z',
          },
        },
      },
      ApiKeyCreatedResponse: {
        allOf: [
          { $ref: '#/components/schemas/ApiKeyPublicView' },
          {
            type: 'object',
            required: ['raw_key'],
            properties: {
              raw_key: {
                type: 'string',
                description:
                  'The full raw API key — shown ONCE at creation time. Store it securely.',
                example: 'lmef_abcdef1234567890abcdef1234567890abcdef12',
              },
            },
          },
        ],
      },
      ApiKeyCreateInput: {
        type: 'object',
        required: ['name'],
        properties: {
          name: {
            type: 'string',
            minLength: 1,
            maxLength: 255,
            description: 'Human-readable label for the API key',
            example: 'My Production Key',
          },
          tier: {
            $ref: '#/components/schemas/ApiKeyTier',
          },
          scopes: {
            type: 'array',
            items: {
              $ref: '#/components/schemas/ApiKeyScope',
            },
            description: 'Permission scopes to grant. Defaults to [profiles:read, profiles:write]',
            example: ['profiles:read', 'profiles:write'],
          },
          expires_at: {
            type: 'string',
            format: 'date-time',
            nullable: true,
            description: 'Optional expiration date (ISO 8601). Omit for no expiration.',
            example: '2025-12-31T23:59:59.000Z',
          },
        },
      },
      FactualProfile: {
        type: 'object',
        description: 'Structured factual information about the user',
        additionalProperties: true,
        example: {
          name: 'Alice Smith',
          occupation: 'Software Engineer',
          location: 'San Francisco, CA',
        },
      },
      ReasoningStyle: {
        type: 'object',
        description: 'The user's reasoning and thinking patterns',
        additionalProperties: true,
        example: {
          approach: 'analytical',
          preferred_frameworks: ['first-principles', 'systems-thinking'],
        },
      },
      CommunicationProfile: {
        type: 'object',
        description: 'The user's communication preferences and style',
        additionalProperties: true,
        example: {
          tone: 'direct',
          verbosity: 'concise',
          preferred_medium: 'written',
        },
      },
      KnowledgeGraph: {
        type: 'object',
        description: 'The user's knowledge domains and expertise graph',
        additionalProperties: true,
        example: {
          domains: ['machine-learning', 'distributed-systems'],
          expertise_level: 'expert',
        },
      },
      EmotionalFingerprint: {
        type: 'object',
        description: 'Emotional patterns and response tendencies',
        additionalProperties: true,
        example: {
          baseline_affect: 'calm',
          stress_response: 'problem-solving',
        },
      },
      PrivacyMetadata: {
        type: 'object',
        description: 'Privacy settings and data handling preferences',
        additionalProperties: true,
        example: {
          data_retention_days: 365,
          sharing_allowed: false,
        },
      },
      PublicProfileCreateInput: {
        type: 'object',
        description: 'Input payload for creating an LMEF profile',
        properties: {
          factual_profile: {
            $ref: '#/components/schemas/FactualProfile',
          },
          reasoning_style: {
            $ref: '#/components/schemas/ReasoningStyle',
          },
          communication_profile: {
            $ref: '#/components/schemas/CommunicationProfile',
          },
          knowledge_graph: {
            $ref: '#/components/schemas/KnowledgeGraph',
          },
          emotional_fingerprint: {
            $ref: '#/components/schemas/EmotionalFingerprint',
          },
          privacy_metadata: {
            $ref: '#/components/schemas/PrivacyMetadata',
          },
        },
        example: {
          factual_profile: {
            name: 'Alice Smith',
            occupation: 'Software Engineer',
          },
          reasoning_style: {
            approach: 'analytical',
          },
          communication_profile: {
            tone: 'direct',
            verbosity: 'concise',
          },
        },
      },
      LmefProfile: {
        type: 'object',
        description: 'A complete LMEF profile record',
        required: ['id', 'user_id', 'created_at', 'updated_at'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Unique profile identifier',
            example: '550e8400-e29b-41d4-a716-446655440001',
          },
          user_id: {
            type: 'string',
            format: 'uuid',
            description: 'ID of the owning user',
            example: '550e8400-e29b-41d4-a716-446655440000',
          },
          factual_profile: {
            $ref: '#/components/schemas/FactualProfile',
          },
          reasoning_style: {
            $ref: '#/components/schemas/ReasoningStyle',
          },
          communication_profile: {
            $ref: '#/components/schemas/CommunicationProfile',
          },
          knowledge_graph: {
            $ref: '#/components/schemas/KnowledgeGraph',
          },
          emotional_fingerprint: {
            $ref: '#/components/schemas/EmotionalFingerprint',
          },
          privacy_metadata: {
            $ref: '#/components/schemas/PrivacyMetadata',
          },
          created_at: {
            type: 'string',
            format: 'date-time',
            description: 'Profile creation timestamp',
            example: '2024-06-01T00:00:00.000Z',
          },
          updated_at: {
            type: 'string',
            format: 'date-time',
            description: 'Profile last-updated timestamp',
            example: '2024-06-01T12:00:00.000Z',
          },
        },
      },
      ErrorResponse: {
        type: 'object',
        required: ['error'],
        properties: {
          error: {
            type: 'string',
            description: 'Human-readable error message',
            example: 'Unauthorized',
          },
        },
      },
      ValidationErrorResponse: {
        type: 'object',
        required: ['error', 'details'],
        properties: {
          error: {
            type: 'string',
            description: 'High-level error message',
            example: 'Validation failed',
          },
          details: {
            type: 'array',
            description: 'Zod validation issues',
            items: {
              type: 'object',
              properties: {
                code: {
                  type: 'string',
                  example: 'too_small',
                },
                path: {
                  type: 'array',
                  items: { type: 'string' },
                  example: ['name'],
                },
                message: {
                  type: 'string',
                  example: 'String must contain at least 1 character(s)',
                },
              },
            },
          },
        },
      },
      RateLimitErrorResponse: {
        type: 'object',
        required: ['error'],
        properties: {
          error: {
            type: 'string',
            example: 'Rate limit exceeded',
          },
          retry_after_ms: {
            type: 'integer',
            description: 'Milliseconds until the rate limit window resets',
            example: 45000,
          },
        },
      },
    },
    responses: {
      Unauthorized: {
        description: 'Missing or invalid API key / JWT token',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/ErrorResponse' },
            example: { error: 'Unauthorized' },
          },
        },
      },
      Forbidden: {
        description: 'API key is inactive or expired',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/ErrorResponse' },
            example: { error: 'API key is inactive or expired' },
          },
        },
      },
      NotFound: {
        description: 'Resource not found',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/ErrorResponse' },
            example: { error: 'Profile not found' },
          },
        },
      },
      RateLimitExceeded: {
        description: 'Rate limit exceeded',
        headers: {
          'X-RateLimit-Limit': {
            schema: { type: 'integer' },
            description: 'Maximum requests per window',
          },
          'X-RateLimit-Remaining': {
            schema: { type: 'integer' },
            description: 'Remaining requests in current window',
          },
          'X-RateLimit-Reset': {
            schema: { type: 'integer' },
            description: 'Unix timestamp when the window resets',
          },
          'Retry-After': {
            schema: { type: 'integer' },
            description: 'Seconds until the rate limit resets',
          },
        },
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/RateLimitErrorResponse' },
          },
        },
      },
      ValidationError: {
        description: 'Request body failed validation',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/ValidationErrorResponse' },
          },
        },
      },
    },
  },
  paths: {
    '/api/public/v1/profiles': {
      post: {
        tags: ['Profiles'],
        summary: 'Create an LMEF profile',
        description: `
Creates a new LMEF profile associated with the API key owner's account.

Requires the \`profiles:write\` scope.

All profile fields are optional — you can create an empty profile and populate fields later.
        `,
        operationId: 'createProfile',
        security: [{ ApiKeyBearer: [] }, { ApiKeyHeader: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/PublicProfileCreateInput' },
            },
          },
        },
        responses: {
          '201': {
            description: 'Profile created successfully',
            headers: {
              'X-RateLimit-Limit': {
                schema: { type: 'integer' },
                description: 'Maximum requests per window',
              },
              'X-RateLimit-Remaining': {
                schema: { type: 'integer' },
                description: 'Remaining requests in current window',
              },
              'X-RateLimit-Reset': {
                schema: { type: 'integer' },
                description: 'Unix timestamp when the window resets',
              },
            },
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['data'],
                  properties: {
                    data: { $ref: '#/components/schemas/LmefProfile' },
                  },
                },
              },
            },
          },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '403': { $ref: '#/components/responses/Forbidden' },
          '422': { $ref: '#/components/responses/ValidationError' },
          '429': { $ref: '#/components/responses/RateLimitExceeded' },
        },
      },
    },
    '/api/public/v1/profiles/{id}': {
      get: {
        tags: ['Profiles'],
        summary: 'Get an LMEF profile by ID',
        description: `
Retrieves an LMEF profile by its unique ID.

Only profiles owned by the API key's associated user are accessible.

Requires the \`profiles:read\` scope.
        `,
        operationId: 'getProfile',
        security: [{ ApiKeyBearer: [] }, { ApiKeyHeader: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            description: 'The UUID of the LMEF profile to retrieve',
            schema: {
              type: 'string',
              format: 'uuid',
            },
            example: '550e8400-e29b-41d4-a716-446655440001',
          },
        ],
        responses: {
          '200': {
            description: 'Profile retrieved successfully',
            headers: {
              'X-RateLimit-Limit': {
                schema: { type: 'integer' },
                description: 'Maximum requests per window',
              },
              'X-RateLimit-Remaining': {
                schema: { type: 'integer' },
                description: 'Remaining requests in current window',
              },
              'X-RateLimit-Reset': {
                schema: { type: 'integer' },
                description: 'Unix timestamp when the window resets',
              },
            },
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['data'],
                  properties: {
                    data: { $ref: '#/components/schemas/LmefProfile' },
                  },
                },
              },
            },
          },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '403': { $ref: '#/components/responses/Forbidden' },
          '404': { $ref: '#/components/responses/NotFound' },
          '429': { $ref: '#/components/responses/RateLimitExceeded' },
        },
      },
    },
    '/api/v1/developer/api-keys': {
      post: {
        tags: ['API Keys'],
        summary: 'Create a new API key',
        description: `
Creates a new API key for the authenticated user.

**Important:** The \`raw_key\` field in the response is shown **only once**. Store it securely
(e.g., in a secrets manager). It cannot be retrieved again — if lost, you must create a new key.
        `,
        operationId: 'createApiKey',
        security: [{ JwtBearer: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ApiKeyCreateInput' },
              examples: {
                freeKey: {
                  summary: 'Free tier key with default scopes',
                  value: {
                    name: 'My App - Free',
                    tier: 'free',
                  },
                },
                proKey: {
                  summary: 'Pro tier key with explicit scopes',
                  value: {
                    name: 'My App - Production',
                    tier: 'pro',
                    scopes: ['profiles:read', 'profiles:write'],
                    expires_at: '2025-12-31T23:59:59.000Z',
                  },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'API key created — raw_key shown once',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ApiKeyCreatedResponse' },
                example: {
                  id: '550e8400-e29b-41d4-a716-446655440000',
                  raw_key: 'lmef_abcdef1234567890abcdef1234567890abcdef12',
                  key_prefix: 'lmef_abc',
                  name: 'My App - Production',
                  tier: 'pro',
                  scopes: ['profiles:read', 'profiles:write'],
                  is_active: true,
                  last_used_at: null,
                  expires_at: '2025-12-31T23:59:59.000Z',
                  created_at: '2024-06-01T00:00:00.000Z',
                },
              },
            },
          },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '422': { $ref: '#/components/responses/ValidationError' },
        },
      },
      get: {
        tags: ['API Keys'],
        summary: 'List all API keys',
        description: `
Returns all API keys for the authenticated user.

The \`raw_key\` is never returned in list responses — only the \`key_prefix\` is shown for identification.
        `,
        operationId: 'listApiKeys',
        security: [{ JwtBearer: [] }],
        responses: {
          '200': {
            description: 'List of API keys',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['data'],
                  properties: {
                    data: {
                      type: 'array',
                      items: { $ref: '#/components/schemas/ApiKeyPublicView' },
                    },
                  },
                },
              },
            },
          },
          '401': { $ref: '#/components/responses/Unauthorized' },
        },
      },
    },
    '/api/v1/developer/api-keys/{id}': {
      delete: {
        tags: ['API Keys'],
        summary: 'Revoke an API key',
        description: `
Permanently deactivates an API key. Once revoked, any requests using this key will be rejected
with a 403 Forbidden response.

This action cannot be undone.
        `,
        operationId: 'revokeApiKey',
        security: [{ JwtBearer: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            description: 'The UUID of the API key to revoke',
            schema: {
              type: 'string',
              format: 'uuid',
            },
            example: '550e8400-e29b-41d4-a716-446655440000',
          },
        ],
        responses: {
          '204': {
            description: 'API key revoked successfully (no body)',
          },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '404': { $ref: '#/components/responses/NotFound' },
        },
      },
    },
  },
};

const router = Router();

// Serve Swagger UI at /api/docs
router.use(
  '/',
  swaggerUi.serve,
  swaggerUi.setup(openApiSpec, {
    customSiteTitle: 'LMEF API Developer Portal',
    customCss: `
      .swagger-ui .topbar { background-color: #1a1a2e; }
      .swagger-ui .topbar .download-url-wrapper { display: none; }
      .swagger-ui .info .title { color: #16213e; }
      .swagger-ui .scheme-container { background: #f8f9fa; padding: 15px; border-radius: 4px; }
      .swagger-ui .opblock.opblock-post .opblock-summary-method { background: #2d6a4f; }
      .swagger-ui .opblock.opblock-get .opblock-summary-method { background: #1565c0; }
      .swagger-ui .opblock.opblock-delete .opblock-summary-method { background: #b71c1c; }
      .swagger-ui .btn.authorize { border-color: #2d6a4f; color: #2d6a4f; }
      .swagger-ui .btn.authorize svg { fill: #2d6a4f; }
    `,
    customfavIcon: '',
    swaggerOptions: {
      persistAuthorization: true,
      displayRequestDuration: true,
      docExpansion: 'list',
      filter: true,
      showExtensions: true,
      showCommonExtensions: true,
      tryItOutEnabled: true,
    },
  })
);

// Serve the raw OpenAPI spec as JSON
router.get('/openapi.json', (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.json(openApiSpec);
});

export { openApiSpec };
export default router;