# GET /api/migrations/diff

Compare two LMEF profiles at the field level before performing a migration. Returns a structured diff showing what fields would be added, modified, or deleted on the target profile if the source profile were applied.

---

## Endpoint

```
GET /api/migrations/diff
```

---

## Authentication

**Required.** Include a valid JWT in the `Authorization` header.

```
Authorization: Bearer <token>
```

Both profiles must belong to the authenticated user. If either profile belongs to a different user, a `403 Forbidden` response is returned.

---

## Query Parameters

| Parameter | Type | Required | Description |
|---|---|---|---|
| `sourceProfileId` | string (UUID v4) | **Yes** | The LMEF profile being migrated **from** (the incoming profile). |
| `targetProfileId` | string (UUID v4) | **Yes** | The LMEF profile representing the **current destination state** (the profile that will receive changes). |
| `sourceVersion` | integer ≥ 1 | No | A specific version number of the source profile. Defaults to the latest version if omitted. |
| `targetVersion` | integer ≥ 1 | No | A specific version number of the target profile. Defaults to the latest version if omitted. |

### Parameter Notes

- `sourceProfileId` and `targetProfileId` must be different UUIDs. Passing the same ID for both returns a `400` error.
- Version numbers refer to entries in the `profile_versions` table. If the specified version does not exist for a given profile, a `404` error is returned.
- `privacy_metadata` fields are **never** included in the diff output, regardless of what is stored in either profile.

---

## Directionality

The diff is always computed **source → target**:

| Change Type | Meaning |
|---|---|
| `additions` | Field exists in the **source** but **not** in the target. Applying the migration would **add** this field to the target. |
| `modifications` | Field exists in **both** profiles but the values differ. Applying the migration would **update** the target's value to match the source. |
| `deletions` | Field exists in the **target** but **not** in the source. Applying the migration would **remove** this field from the target. |

---

## Response Schema

### Success — `200 OK`

Returns a `ProfileDiff` object.

```typescript
interface DiffEntry {
  field: string;        // dot-notation path, e.g. "factual_profile.name"
  dimension: string;    // top-level LMEF dimension, e.g. "factual_profile"
  sourceValue: unknown; // the value in the source profile; undefined/absent for additions
  targetValue: unknown; // the value in the target profile; undefined/absent for deletions
}

interface ProfileDiff {
  sourceProfileId: string;
  targetProfileId: string;
  sourceVersion: number;
  targetVersion: number;
  generatedAt: string;       // ISO 8601 timestamp, e.g. "2024-01-15T10:30:00.000Z"
  additions: DiffEntry[];
  modifications: DiffEntry[];
  deletions: DiffEntry[];
  summary: {
    totalChanges: number;
    additionCount: number;
    modificationCount: number;
    deletionCount: number;
  };
}
```

#### Field Path Format

Fields are expressed as dot-notation paths from the top-level LMEF dimension. Examples:

| Field Path | Dimension |
|---|---|
| `factual_profile.name` | `factual_profile` |
| `reasoning_style.primary_mode` | `reasoning_style` |
| `communication_profile.preferred_tone` | `communication_profile` |
| `knowledge_graph.domains` | `knowledge_graph` |
| `emotional_fingerprint.baseline_affect` | `emotional_fingerprint` |

#### Array Handling

Arrays within LMEF dimensions (e.g., `knowledge_graph.domains`) are compared **atomically** — as whole values — not element-by-element. A changed element anywhere in an array produces a single `modification` entry for the array field, not one entry per element.

---

## Example Request

### Minimal (latest versions)

```bash
curl -X GET \
  "https://api.continuum.example/api/migrations/diff?sourceProfileId=a1b2c3d4-e5f6-7890-abcd-ef1234567890&targetProfileId=b2c3d4e5-f6a7-8901-bcde-f12345678901" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
```

### With Specific Versions

```bash
curl -X GET \
  "https://api.continuum.example/api/migrations/diff?sourceProfileId=a1b2c3d4-e5f6-7890-abcd-ef1234567890&targetProfileId=b2c3d4e5-f6a7-8901-bcde-f12345678901&sourceVersion=3&targetVersion=5" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
```

---

## Example Response

### `200 OK` — Profiles differ across multiple dimensions

```json
{
  "sourceProfileId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "targetProfileId": "b2c3d4e5-f6a7-8901-bcde-f12345678901",
  "sourceVersion": 3,
  "targetVersion": 5,
  "generatedAt": "2024-01-15T10:30:00.123Z",
  "additions": [
    {
      "field": "communication_profile.formality_level",
      "dimension": "communication_profile",
      "sourceValue": "high",
      "targetValue": null
    },
    {
      "field": "emotional_fingerprint.stress_response",
      "dimension": "emotional_fingerprint",
      "sourceValue": "analytical",
      "targetValue": null
    }
  ],
  "modifications": [
    {
      "field": "factual_profile.occupation",
      "dimension": "factual_profile",
      "sourceValue": "Senior Engineer",
      "targetValue": "Engineer"
    },
    {
      "field": "knowledge_graph.domains",
      "dimension": "knowledge_graph",
      "sourceValue": ["machine learning", "distributed systems", "type theory"],
      "targetValue": ["machine learning", "distributed systems"]
    },
    {
      "field": "reasoning_style.primary_mode",
      "dimension": "reasoning_style",
      "sourceValue": "deductive",
      "targetValue": "inductive"
    }
  ],
  "deletions": [
    {
      "field": "factual_profile.nickname",
      "dimension": "factual_profile",
      "sourceValue": null,
      "targetValue": "Maya"
    }
  ],
  "summary": {
    "totalChanges": 6,
    "additionCount": 2,
    "modificationCount": 3,
    "deletionCount": 1
  }
}
```

### `200 OK` — Profiles are identical

```json
{
  "sourceProfileId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "targetProfileId": "b2c3d4e5-f6a7-8901-bcde-f12345678901",
  "sourceVersion": 2,
  "targetVersion": 2,
  "generatedAt": "2024-01-15T10:30:00.123Z",
  "additions": [],
  "modifications": [],
  "deletions": [],
  "summary": {
    "totalChanges": 0,
    "additionCount": 0,
    "modificationCount": 0,
    "deletionCount": 0
  }
}
```

---

## Error Responses

### `400 Bad Request` — Missing required parameters

Returned when `sourceProfileId` or `targetProfileId` (or both) are absent from the query string.

```json
{
  "error": "sourceProfileId and targetProfileId are required"
}
```

---

### `400 Bad Request` — Identical profile IDs

Returned when `sourceProfileId` and `targetProfileId` are the same UUID.

```json
{
  "error": "sourceProfileId and targetProfileId must be different"
}
```

---

### `400 Bad Request` — Invalid UUID format

Returned when a profile ID does not match UUID v4 format.

```json
{
  "error": "Invalid profileId format",
  "profileId": "not-a-valid-uuid"
}
```

---

### `400 Bad Request` — Invalid version number

Returned when a version parameter is provided but is not a positive integer.

```json
{
  "error": "sourceVersion must be a positive integer"
}
```

---

### `403 Forbidden` — Profile does not belong to the authenticated user

Returned when either profile's `user_id` does not match the authenticated user's ID. For security, no detail about which profile failed the check is disclosed.

```json
{
  "error": "Forbidden"
}
```

---

### `404 Not Found` — Profile not found

Returned when a profile ID does not exist, or the requested version of a profile does not exist.

```json
{
  "error": "Profile not found",
  "profileId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

---

### `500 Internal Server Error` — Unexpected server error

Returned for unhandled server-side errors. The `message` field may be omitted in production environments.

```json
{
  "error": "Internal server error"
}
```

---

## Notes

### Privacy Metadata Exclusion

The `privacy_metadata` top-level dimension is **always excluded** from diff output. This dimension contains encrypted or otherwise sensitive fields that must not be exposed through comparison endpoints. Exclusion occurs at the data-flattening stage, before any comparison is performed.

### Read-Only Operation

This endpoint is a **non-destructive, read-only inspection tool**. It does not modify any profiles, write any records, or trigger any migration operations. Calling this endpoint has no side effects.

### Deterministic Output

All three diff arrays (`additions`, `modifications`, `deletions`) are sorted **alphabetically by field path**. This ensures that repeated calls with the same inputs produce identical, comparable responses regardless of database row ordering or object key insertion order.

### Performance Considerations

The diff computation is performed entirely in memory after fetching both profiles from the database. For profiles with deeply nested structures or large `knowledge_graph` entries, response times may be slightly higher. Both profiles are fetched in parallel to minimize latency.

### Version Pinning for Auditing

Using explicit `sourceVersion` and `targetVersion` parameters is recommended for audit trails and reproducibility. When omitted, the endpoint always operates on the latest version at the time of the request, which may produce different results if a profile is updated between calls.

---

## Related Endpoints

| Endpoint | Description |
|---|---|
| `POST /api/migrations/start` | Initiate a migration between two profiles |
| `GET /api/migrations/:id/status` | Check the status of an in-progress migration |
| `GET /api/profiles/:id` | Fetch a single LMEF profile |
| `GET /api/profiles/:id/versions` | List all versions of a profile |