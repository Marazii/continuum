# Python SDK for LMEF Public API

This README documents the Python SDK stub for the LMEF Public API v1.

---

## Table of Contents

- [Installation](#installation)
- [Quick Start](#quick-start)
- [Authentication](#authentication)
- [API Key Management](#api-key-management)
- [Profiles](#profiles)
- [Rate Limiting](#rate-limiting)
- [Error Handling](#error-handling)
- [Configuration](#configuration)
- [Examples](#examples)
- [Development](#development)
- [License](#license)

---

## Installation

### From PyPI (when published)

```bash
pip install lmef-sdk
```

### From Source

```bash
git clone https://github.com/your-org/continuum.git
cd continuum/sdks/python
pip install -e .
```

### Requirements

- Python 3.8+
- `requests >= 2.28.0`
- `typing_extensions >= 4.0.0` (for Python < 3.11)

---

## Quick Start

```python
from lmef import LmefClient

# Initialize the client with your API key
client = LmefClient(api_key="lmef_your_api_key_here")

# Create a profile
profile = client.profiles.create(
    factual_profile={"name": "Alice", "occupation": "Engineer"},
    communication_profile={"style": "concise", "formality": "professional"},
)

print(f"Created profile: {profile['id']}")

# Retrieve a profile
fetched = client.profiles.get(profile["id"])
print(fetched)
```

---

## Authentication

The LMEF SDK authenticates using API keys. You can obtain an API key from the [LMEF Developer Portal](https://your-domain.com/developer).

### Providing Your API Key

**Option 1: Pass directly to the client**

```python
from lmef import LmefClient

client = LmefClient(api_key="lmef_your_api_key_here")
```

**Option 2: Environment variable (recommended)**

Set the `LMEF_API_KEY` environment variable:

```bash
export LMEF_API_KEY="lmef_your_api_key_here"
```

Then initialize the client without arguments:

```python
from lmef import LmefClient

client = LmefClient()  # Reads from LMEF_API_KEY automatically
```

The API key is sent as a Bearer token in the `Authorization` header:

```
Authorization: Bearer lmef_your_api_key_here
```

---

## API Key Management

Before using the public API, you need to manage your API keys via the developer endpoints. These endpoints use JWT authentication (your user login session).

```python
from lmef import LmefClient

# Use JWT token for key management endpoints
client = LmefClient(jwt_token="your_jwt_token_here")

# Create a new API key
new_key = client.developer.create_api_key(
    name="My Production Key",
    tier="pro",                          # 'free' | 'pro' | 'enterprise'
    scopes=["profiles:read", "profiles:write"],
    expires_at="2025-12-31T23:59:59Z",  # Optional ISO date string
)

# IMPORTANT: Save the raw_key — it is shown only once!
print(f"Raw key (save this now!): {new_key['raw_key']}")
print(f"Key ID: {new_key['id']}")
print(f"Key prefix: {new_key['key_prefix']}")

# List all your API keys (raw key is never returned after creation)
keys = client.developer.list_api_keys()
for key in keys["data"]:
    print(f"  [{key['tier']}] {key['name']} — prefix: {key['key_prefix']} — active: {key['is_active']}")

# Revoke a key
client.developer.revoke_api_key(key_id="some-key-uuid")
```

### Tier Limits

| Tier         | Requests per Minute |
|-------------|---------------------|
| `free`       | 100                 |
| `pro`        | 1,000               |
| `enterprise` | 10,000              |

---

## Profiles

### Create a Profile

```python
from lmef import LmefClient

client = LmefClient(api_key="lmef_your_api_key_here")

profile = client.profiles.create(
    factual_profile={
        "name": "Alice Johnson",
        "age": 34,
        "occupation": "Software Engineer",
        "location": "San Francisco, CA",
    },
    reasoning_style={
        "primary_mode": "analytical",
        "risk_tolerance": "moderate",
        "decision_speed": "deliberate",
    },
    communication_profile={
        "style": "concise",
        "formality": "professional",
        "preferred_channels": ["email", "slack"],
    },
    knowledge_graph={
        "domains": ["software engineering", "machine learning", "distributed systems"],
        "expertise_level": "expert",
    },
    emotional_fingerprint={
        "baseline_affect": "neutral",
        "stress_response": "task-focused",
    },
    privacy_metadata={
        "data_retention_days": 365,
        "consent_given": True,
    },
)

print(f"Profile ID: {profile['data']['id']}")
```

### Get a Profile

```python
profile = client.profiles.get(profile_id="uuid-of-the-profile")
print(profile["data"])
```

---

## Rate Limiting

The SDK surfaces rate limit information from response headers automatically. When a `429 Too Many Requests` response is received, a `RateLimitError` is raised.

```python
from lmef import LmefClient
from lmef.exceptions import RateLimitError
import time

client = LmefClient(api_key="lmef_your_api_key_here")

try:
    profile = client.profiles.get("some-profile-id")
except RateLimitError as e:
    print(f"Rate limit exceeded. Limit: {e.limit}, Remaining: {e.remaining}")
    print(f"Reset at: {e.reset}")
    # Wait and retry
    time.sleep(e.retry_after or 60)
    profile = client.profiles.get("some-profile-id")
```

### Automatic Retry with Backoff

```python
from lmef import LmefClient

client = LmefClient(
    api_key="lmef_your_api_key_here",
    max_retries=3,         # Retry up to 3 times on 429/5xx
    retry_backoff=2.0,     # Exponential backoff multiplier
)
```

---

## Error Handling

The SDK raises typed exceptions for all error conditions:

```python
from lmef import LmefClient
from lmef.exceptions import (
    LmefError,           # Base exception
    AuthenticationError, # 401 — missing or invalid API key
    AuthorizationError,  # 403 — key inactive, expired, or insufficient scope
    NotFoundError,       # 404 — resource not found
    ValidationError,     # 422 — request body failed validation
    RateLimitError,      # 429 — rate limit exceeded
    ServerError,         # 5xx — internal server error
)

client = LmefClient(api_key="lmef_your_api_key_here")

try:
    profile = client.profiles.get("nonexistent-id")

except AuthenticationError as e:
    print(f"Authentication failed: {e.message}")

except AuthorizationError as e:
    print(f"Authorization failed: {e.message}")

except NotFoundError as e:
    print(f"Profile not found: {e.message}")

except ValidationError as e:
    print(f"Validation error: {e.message}")
    for issue in e.details:
        print(f"  - {issue['path']}: {issue['message']}")

except RateLimitError as e:
    print(f"Rate limited. Retry after {e.retry_after}s")

except ServerError as e:
    print(f"Server error ({e.status_code}): {e.message}")

except LmefError as e:
    print(f"Unexpected error: {e}")
```

---

## Configuration

### `LmefClient` Constructor Parameters

| Parameter      | Type    | Default                          | Description                                             |
|---------------|---------|----------------------------------|---------------------------------------------------------|
| `api_key`      | `str`   | `None` (reads `LMEF_API_KEY`)    | API key for public API authentication                   |
| `jwt_token`    | `str`   | `None`                           | JWT token for developer/management endpoints            |
| `base_url`     | `str`   | `"https://api.your-domain.com"`  | Base URL of the LMEF API                               |
| `timeout`      | `float` | `30.0`                           | Request timeout in seconds                              |
| `max_retries`  | `int`   | `0`                              | Number of automatic retries on transient errors         |
| `retry_backoff`| `float` | `1.5`                            | Exponential backoff multiplier between retries          |
| `verify_ssl`   | `bool`  | `True`                           | Verify SSL certificates                                 |

```python
from lmef import LmefClient

client = LmefClient(
    api_key="lmef_your_key",
    base_url="https://api.your-domain.com",
    timeout=60.0,
    max_retries=3,
    retry_backoff=2.0,
    verify_ssl=True,
)
```

### Environment Variables

| Variable        | Description                          |
|----------------|--------------------------------------|
| `LMEF_API_KEY`  | Default API key for the client       |
| `LMEF_BASE_URL` | Override the default API base URL    |
| `LMEF_TIMEOUT`  | Override the default request timeout |

---

## Examples

### Full Workflow

```python
import os
from lmef import LmefClient
from lmef.exceptions import NotFoundError, RateLimitError

# Step 1: Create an API key (requires JWT auth from login)
mgmt_client = LmefClient(jwt_token=os.environ["USER_JWT_TOKEN"])

key_data = mgmt_client.developer.create_api_key(
    name="My App Key",
    tier="pro",
    scopes=["profiles:read", "profiles:write"],
)

raw_key = key_data["raw_key"]  # Store this securely!
print(f"Obtained API key with prefix: {key_data['key_prefix']}")

# Step 2: Use the API key for public API calls
api_client = LmefClient(api_key=raw_key)

# Step 3: Create a profile
profile = api_client.profiles.create(
    factual_profile={"name": "Bob Smith"},
    communication_profile={"style": "verbose"},
)
profile_id = profile["data"]["id"]
print(f"Created profile: {profile_id}")

# Step 4: Retrieve the profile
try:
    result = api_client.profiles.get(profile_id)
    print(f"Retrieved profile: {result['data']}")
except NotFoundError:
    print("Profile not found!")
except RateLimitError as e:
    print(f"Slow down! Retry after {e.retry_after} seconds.")

# Step 5: List and manage keys
keys = mgmt_client.developer.list_api_keys()
print(f"You have {len(keys['data'])} API key(s).")

# Step 6: Revoke the key when no longer needed
mgmt_client.developer.revoke_api_key(key_data["id"])
print("Key revoked.")
```

### Batch Profile Creation

```python
from lmef import LmefClient

client = LmefClient(api_key="lmef_your_api_key_here")

profiles_data = [
    {"factual_profile": {"name": "User A"}, "reasoning_style": {"mode": "intuitive"}},
    {"factual_profile": {"name": "User B"}, "reasoning_style": {"mode": "analytical"}},
    {"factual_profile": {"name": "User C"}, "reasoning_style": {"mode": "mixed"}},
]

created_ids = []
for data in profiles_data:
    profile = client.profiles.create(**data)
    created_ids.append(profile["data"]["id"])
    print(f"Created: {profile['data']['id']}")

print(f"Total created: {len(created_ids)}")
```

---

## Development

### Project Structure

```
sdks/python/
├── README.md          # This file
├── setup.py           # Package setup
├── pyproject.toml     # Build system config
├── requirements.txt   # Runtime dependencies
├── lmef/
│   ├── __init__.py    # Exports LmefClient
│   ├── client.py      # Main LmefClient class
│   ├── exceptions.py  # Typed exception hierarchy
│   ├── resources/
│   │   ├── __init__.py
│   │   ├── profiles.py    # ProfilesResource
│   │   └── developer.py   # DeveloperResource (API key management)
│   └── http.py        # Low-level HTTP transport layer
└── tests/
    ├── __init__.py
    ├── test_client.py
    ├── test_profiles.py
    └── test_developer.py
```

### Running Tests

```bash
cd sdks/python
pip install -e ".[dev]"
pytest tests/ -v
```

### Linting and Formatting

```bash
# Lint
flake8 lmef/ tests/

# Type checking
mypy lmef/

# Auto-format
black lmef/ tests/
isort lmef/ tests/
```

### Building the Package

```bash
pip install build
python -m build
```

---

## API Reference Summary

### `LmefClient`

```
LmefClient(api_key=None, jwt_token=None, base_url=..., timeout=30.0, ...)
```

**Properties:**
- `client.profiles` → `ProfilesResource`
- `client.developer` → `DeveloperResource`

---

### `ProfilesResource`

| Method | Signature | Returns |
|--------|-----------|---------|
| `create` | `create(**fields) -> dict` | `{ "data": { "id": ..., ... } }` |
| `get` | `get(profile_id: str) -> dict` | `{ "data": { "id": ..., ... } }` |

---

### `DeveloperResource`

| Method | Signature | Returns |
|--------|-----------|---------|
| `create_api_key` | `create_api_key(name, tier?, scopes?, expires_at?) -> dict` | `ApiKeyCreatedResponse` with `raw_key` |
| `list_api_keys` | `list_api_keys() -> dict` | `{ "data": [ApiKeyPublicView, ...] }` |
| `revoke_api_key` | `revoke_api_key(key_id: str) -> None` | `None` (204) |

---

### Exceptions

| Exception | HTTP Status | Description |
|-----------|------------|-------------|
| `LmefError` | — | Base class for all SDK exceptions |
| `AuthenticationError` | 401 | Missing or invalid API key |
| `AuthorizationError` | 403 | Key inactive, expired, or insufficient scopes |
| `NotFoundError` | 404 | Requested resource does not exist |
| `ValidationError` | 422 | Request body failed schema validation |
| `RateLimitError` | 429 | Rate limit exceeded for your tier |
| `ServerError` | 5xx | Unexpected server-side error |

---

## Changelog

### v0.1.0 (stub)
- Initial SDK stub with `LmefClient`
- `ProfilesResource`: `create`, `get`
- `DeveloperResource`: `create_api_key`, `list_api_keys`, `revoke_api_key`
- Typed exception hierarchy
- Bearer token and API key authentication
- Rate limit header parsing and `RateLimitError`

---

## License

MIT License. See [LICENSE](../../LICENSE) for details.