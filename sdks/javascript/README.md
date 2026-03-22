# JavaScript SDK for LMEF Public API

A JavaScript/TypeScript client library for the LMEF (Language Model Emotional Fingerprint) Public API v1.

## Installation

```bash
npm install lmef-sdk
```

Or using yarn:

```bash
yarn add lmef-sdk
```

Or using pnpm:

```bash
pnpm add lmef-sdk
```

## Requirements

- Node.js >= 16.0.0
- A valid LMEF API key (obtain one from the [Developer Portal](https://continuum.app/developer))

## Quick Start

```javascript
const { LmefClient } = require('lmef-sdk');

const client = new LmefClient({
  apiKey: 'lmef_your_api_key_here',
});

// Create a profile
const profile = await client.profiles.create({
  factual_profile: {
    name: 'Jane Doe',
    age: 30,
  },
  reasoning_style: {
    analytical: true,
    creative: true,
  },
});

console.log('Created profile:', profile.data);
```

### TypeScript

```typescript
import { LmefClient, CreateProfileInput, Profile } from 'lmef-sdk';

const client = new LmefClient({
  apiKey: process.env.LMEF_API_KEY!,
  baseUrl: 'https://api.continuum.app', // optional, defaults to production
});

async function main(): Promise<void> {
  const input: CreateProfileInput = {
    factual_profile: {
      name: 'Jane Doe',
    },
    communication_profile: {
      preferred_tone: 'formal',
    },
  };

  const { data }: { data: Profile } = await client.profiles.create(input);
  console.log('Profile ID:', data.id);
}

main().catch(console.error);
```

## Installation from Source

```bash
git clone https://github.com/continuum/lmef-sdk-js.git
cd lmef-sdk-js
npm install
npm run build
```

## Configuration

### `LmefClient` Options

| Option | Type | Required | Default | Description |
|--------|------|----------|---------|-------------|
| `apiKey` | `string` | ✅ | — | Your LMEF API key |
| `baseUrl` | `string` | ❌ | `https://api.continuum.app` | Base URL for API requests |
| `timeout` | `number` | ❌ | `30000` | Request timeout in milliseconds |
| `retries` | `number` | ❌ | `3` | Number of retry attempts on transient errors |
| `retryDelay` | `number` | ❌ | `500` | Base delay (ms) between retries (exponential backoff) |

```javascript
const client = new LmefClient({
  apiKey: 'lmef_your_api_key_here',
  baseUrl: 'https://api.continuum.app',
  timeout: 10000,   // 10 seconds
  retries: 2,
  retryDelay: 300,
});
```

## Authentication

All API requests require a valid API key. Pass it during client initialization:

```javascript
const client = new LmefClient({ apiKey: 'lmef_your_api_key_here' });
```

The SDK automatically sends the key as a Bearer token in the `Authorization` header:

```
Authorization: Bearer lmef_your_api_key_here
```

Alternatively, you can set the environment variable `LMEF_API_KEY` and the client will pick it up automatically if no `apiKey` option is provided:

```bash
export LMEF_API_KEY=lmef_your_api_key_here
```

```javascript
// No apiKey needed if LMEF_API_KEY env var is set
const client = new LmefClient({});
```

## API Reference

### Profiles

#### `client.profiles.create(input)`

Create a new LMEF profile.

**Parameters**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `factual_profile` | `object` | ❌ | Factual/biographical data |
| `reasoning_style` | `object` | ❌ | Cognitive/reasoning patterns |
| `communication_profile` | `object` | ❌ | Communication preferences |
| `knowledge_graph` | `object` | ❌ | Domain knowledge mapping |
| `emotional_fingerprint` | `object` | ❌ | Emotional characteristics |
| `privacy_metadata` | `object` | ❌ | Privacy and consent metadata |

**Returns:** `Promise<{ data: Profile }>`

**Example**

```javascript
const response = await client.profiles.create({
  factual_profile: {
    name: 'Alice Smith',
    occupation: 'Software Engineer',
    location: 'San Francisco, CA',
  },
  reasoning_style: {
    problem_solving: 'systematic',
    learning_style: 'visual',
  },
  communication_profile: {
    preferred_tone: 'collaborative',
    verbosity: 'concise',
  },
  knowledge_graph: {
    domains: ['technology', 'music', 'philosophy'],
    expertise_level: 'expert',
  },
  emotional_fingerprint: {
    baseline_affect: 'optimistic',
    stress_response: 'problem-focused',
  },
  privacy_metadata: {
    consent_given: true,
    data_retention_days: 365,
  },
});

console.log('New profile ID:', response.data.id);
```

---

#### `client.profiles.get(profileId)`

Retrieve a profile by its ID. Only profiles belonging to the authenticated API key owner are accessible.

**Parameters**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `profileId` | `string` | ✅ | UUID of the profile to retrieve |

**Returns:** `Promise<{ data: Profile }>`

**Example**

```javascript
const response = await client.profiles.get('550e8400-e29b-41d4-a716-446655440000');
console.log('Profile:', response.data);
```

---

### API Keys (Developer Management)

These endpoints require JWT authentication (user session), not an API key.

#### `client.apiKeys.create(input)`

Create a new API key. The raw key is returned **once** — store it securely.

**Parameters**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `name` | `string` | ✅ | Human-readable label (1–255 chars) |
| `tier` | `'free' \| 'pro' \| 'enterprise'` | ❌ | Rate limit tier (default: `'free'`) |
| `scopes` | `string[]` | ❌ | Permission scopes |
| `expires_at` | `string` | ❌ | ISO 8601 expiry date |

**Returns:** `Promise<ApiKeyCreatedResponse>`

**Example**

```javascript
const newKey = await client.apiKeys.create({
  name: 'My Production Key',
  tier: 'pro',
  scopes: ['profiles:read', 'profiles:write'],
  expires_at: '2025-12-31T23:59:59Z',
});

// ⚠️ Save this — it will never be shown again!
console.log('Raw API Key:', newKey.raw_key);
console.log('Key ID:', newKey.id);
console.log('Key Prefix:', newKey.key_prefix);
```

---

#### `client.apiKeys.list()`

List all API keys for the authenticated user (raw keys are never returned).

**Returns:** `Promise<{ data: ApiKeyPublicView[] }>`

**Example**

```javascript
const { data: keys } = await client.apiKeys.list();

keys.forEach(key => {
  console.log(`${key.name} (${key.key_prefix}...) — ${key.tier} — ${key.is_active ? 'active' : 'revoked'}`);
});
```

---

#### `client.apiKeys.revoke(keyId)`

Revoke (deactivate) an API key by its ID.

**Parameters**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `keyId` | `string` | ✅ | UUID of the API key to revoke |

**Returns:** `Promise<void>`

**Example**

```javascript
await client.apiKeys.revoke('key-uuid-here');
console.log('Key revoked successfully');
```

---

## Rate Limits

Rate limits are enforced per API key based on the key's tier:

| Tier | Requests per Minute |
|------|---------------------|
| `free` | 100 |
| `pro` | 1,000 |
| `enterprise` | 10,000 |

When a rate limit is exceeded, the API returns HTTP `429 Too Many Requests`. The SDK surfaces this as a `LmefRateLimitError`.

Rate limit information is included in response headers:

| Header | Description |
|--------|-------------|
| `X-RateLimit-Limit` | Maximum requests per window |
| `X-RateLimit-Remaining` | Remaining requests in current window |
| `X-RateLimit-Reset` | Unix timestamp when the window resets |

The SDK automatically reads these headers and exposes them on response objects.

### Handling Rate Limits

```javascript
const { LmefClient, LmefRateLimitError } = require('lmef-sdk');

const client = new LmefClient({ apiKey: process.env.LMEF_API_KEY });

try {
  const profile = await client.profiles.create({ factual_profile: { name: 'Test' } });
} catch (err) {
  if (err instanceof LmefRateLimitError) {
    console.error('Rate limit exceeded!');
    console.error('Limit:', err.limit);
    console.error('Remaining:', err.remaining);
    console.error('Reset at:', new Date(err.resetAt * 1000).toISOString());
    // Wait and retry...
    await new Promise(resolve => setTimeout(resolve, err.retryAfterMs));
  } else {
    throw err;
  }
}
```

---

## Error Handling

The SDK throws typed errors for all failure scenarios:

```javascript
const {
  LmefClient,
  LmefApiError,
  LmefAuthError,
  LmefNotFoundError,
  LmefValidationError,
  LmefRateLimitError,
  LmefNetworkError,
} = require('lmef-sdk');
```

| Error Class | HTTP Status | Description |
|-------------|-------------|-------------|
| `LmefAuthError` | 401 / 403 | Invalid, missing, or revoked API key |
| `LmefNotFoundError` | 404 | Resource not found or not accessible |
| `LmefValidationError` | 422 | Invalid request input |
| `LmefRateLimitError` | 429 | Rate limit exceeded |
| `LmefApiError` | 4xx / 5xx | Generic API error |
| `LmefNetworkError` | — | Network/timeout error |

### Example: Comprehensive Error Handling

```javascript
try {
  const response = await client.profiles.create({
    factual_profile: { name: 'Bob' },
  });
  console.log('Created:', response.data.id);
} catch (err) {
  if (err instanceof LmefValidationError) {
    console.error('Validation failed:');
    err.details.forEach(issue => {
      console.error(` - ${issue.path.join('.')}: ${issue.message}`);
    });
  } else if (err instanceof LmefAuthError) {
    console.error('Authentication failed. Check your API key.');
  } else if (err instanceof LmefNotFoundError) {
    console.error('Resource not found:', err.message);
  } else if (err instanceof LmefRateLimitError) {
    console.error(`Rate limited. Retry after ${err.retryAfterMs}ms`);
  } else if (err instanceof LmefNetworkError) {
    console.error('Network error. Check your connection.');
  } else {
    console.error('Unexpected error:', err);
  }
}
```

---

## TypeScript Support

The SDK is written in TypeScript and ships with full type declarations.

### Types Reference

```typescript
import type {
  LmefClientOptions,
  CreateProfileInput,
  Profile,
  ApiKeyCreatedResponse,
  ApiKeyPublicView,
  ApiKeyTier,
  CreateApiKeyInput,
} from 'lmef-sdk';

// Profile shape returned by the API
interface Profile {
  id: string;
  user_id: string;
  factual_profile: Record<string, unknown> | null;
  reasoning_style: Record<string, unknown> | null;
  communication_profile: Record<string, unknown> | null;
  knowledge_graph: Record<string, unknown> | null;
  emotional_fingerprint: Record<string, unknown> | null;
  privacy_metadata: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

// API key public view (no raw key)
interface ApiKeyPublicView {
  id: string;
  key_prefix: string;
  name: string;
  tier: ApiKeyTier;
  scopes: string[];
  is_active: boolean;
  last_used_at: string | null;
  expires_at: string | null;
  created_at: string;
}

// Returned once at creation — includes raw_key
interface ApiKeyCreatedResponse extends ApiKeyPublicView {
  raw_key: string;
}
```

---

## Advanced Usage

### Using with ES Modules

```javascript
import { LmefClient } from 'lmef-sdk';

const client = new LmefClient({ apiKey: process.env.LMEF_API_KEY });
```

### Using with CommonJS

```javascript
const { LmefClient } = require('lmef-sdk');

const client = new LmefClient({ apiKey: process.env.LMEF_API_KEY });
```

### Retry Configuration

The SDK automatically retries requests on transient errors (network timeouts, HTTP 500/503) with exponential backoff:

```javascript
const client = new LmefClient({
  apiKey: process.env.LMEF_API_KEY,
  retries: 5,       // retry up to 5 times
  retryDelay: 1000, // start with 1s delay, doubles each attempt
});
```

Requests that return `429 Too Many Requests` are also retried automatically after the appropriate delay (based on `X-RateLimit-Reset` header).

### Custom Base URL (Self-Hosted / Staging)

```javascript
const client = new LmefClient({
  apiKey: process.env.LMEF_API_KEY,
  baseUrl: 'https://staging-api.continuum.app',
});
```

### Pagination (Future)

The API is designed to support cursor-based pagination for list endpoints. The current SDK version returns all results in a single request:

```javascript
// Current behavior — returns all keys
const { data: allKeys } = await client.apiKeys.list();
```

Future versions will support:

```javascript
// Coming soon
const page = await client.profiles.list({ cursor: 'next-cursor-token', limit: 20 });
console.log(page.data);         // current page items
console.log(page.next_cursor);  // pass to next call
```

---

## Examples

### Complete Profile Workflow

```javascript
const { LmefClient } = require('lmef-sdk');

const client = new LmefClient({ apiKey: process.env.LMEF_API_KEY });

async function profileWorkflow() {
  // Create a profile
  const created = await client.profiles.create({
    factual_profile: {
      name: 'Carol Williams',
      profession: 'Data Scientist',
    },
    reasoning_style: {
      approach: 'data-driven',
      bias_toward: 'empirical',
    },
    emotional_fingerprint: {
      dominant_emotion: 'curiosity',
      stress_threshold: 'high',
    },
  });

  const profileId = created.data.id;
  console.log('Created profile:', profileId);

  // Retrieve the profile
  const retrieved = await client.profiles.get(profileId);
  console.log('Retrieved profile:', JSON.stringify(retrieved.data, null, 2));
}

profileWorkflow().catch(console.error);
```

### API Key Management Workflow

```javascript
const { LmefClient } = require('lmef-sdk');

// Note: API key management requires a JWT-authenticated session
const client = new LmefClient({ apiKey: process.env.LMEF_JWT_TOKEN });

async function apiKeyWorkflow() {
  // Create a new API key
  const newKey = await client.apiKeys.create({
    name: 'CI/CD Pipeline Key',
    tier: 'pro',
    scopes: ['profiles:read', 'profiles:write'],
  });

  console.log('=== SAVE THIS KEY — IT WILL NOT BE SHOWN AGAIN ===');
  console.log('Raw key:', newKey.raw_key);
  console.log('Key ID:', newKey.id);
  console.log('Prefix:', newKey.key_prefix);

  // List all keys
  const { data: keys } = await client.apiKeys.list();
  console.log('\nAll API Keys:');
  keys.forEach(k => {
    const expiry = k.expires_at ? new Date(k.expires_at).toLocaleDateString() : 'never';
    console.log(` - [${k.id}] ${k.name} (${k.tier}) — expires: ${expiry}`);
  });

  // Revoke a specific key
  await client.apiKeys.revoke(newKey.id);
  console.log('\nKey revoked:', newKey.id);
}

apiKeyWorkflow().catch(console.error);
```

### Environment Variables

We recommend storing your API key in environment variables:

```bash
# .env
LMEF_API_KEY=lmef_your_api_key_here
LMEF_BASE_URL=https://api.continuum.app
```

```javascript
require('dotenv').config();
const { LmefClient } = require('lmef-sdk');

const client = new LmefClient({
  apiKey: process.env.LMEF_API_KEY,
  baseUrl: process.env.LMEF_BASE_URL,
});
```

---

## Interactive Documentation

Explore the full API interactively via the Developer Portal:

🔗 **[https://continuum.app/developer](https://continuum.app/developer)**

The portal includes:
- Interactive OpenAPI/Swagger UI
- Live API explorer (use your own API key)
- Rate limit monitoring dashboard
- API key management interface

---

## Changelog

### v1.0.0 (2024-06-01)
- Initial release
- `profiles.create()` — create LMEF profiles
- `profiles.get()` — retrieve profiles by ID
- `apiKeys.create()` — create new API keys
- `apiKeys.list()` — list all API keys
- `apiKeys.revoke()` — revoke API keys
- Full TypeScript support
- Automatic retry with exponential backoff
- Sliding-window rate limit handling
- Typed error classes

---

## Contributing

Contributions are welcome! Please read our [Contributing Guide](CONTRIBUTING.md) and [Code of Conduct](CODE_OF_CONDUCT.md) before submitting a pull request.

```bash
# Clone the repo
git clone https://github.com/continuum/lmef-sdk-js.git
cd lmef-sdk-js

# Install dependencies
npm install

# Run tests
npm test

# Run tests in watch mode
npm run test:watch

# Build
npm run build

# Lint
npm run lint
```

---

## License

MIT © [Continuum](https://continuum.app)

---

## Support

- 📖 [Documentation](https://docs.continuum.app)
- 🐛 [Issue Tracker](https://github.com/continuum/lmef-sdk-js/issues)
- 💬 [Discord Community](https://discord.gg/continuum)
- 📧 [support@continuum.app](mailto:support@continuum.app)