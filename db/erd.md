# Entity-Relationship Diagram — Continuum Database

```mermaid
erDiagram
    users {
        UUID id PK
        TEXT email_encrypted
        VARCHAR(64) email_hash
        VARCHAR(64) username
        TEXT display_name_encrypted
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
        TIMESTAMPTZ deleted_at
        BOOLEAN is_active
    }

    lmef_profiles {
        UUID id PK
        UUID user_id FK
        VARCHAR(16) schema_version
        VARCHAR(128) profile_name
        BOOLEAN is_primary
        privacy_level privacy_level
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
        TIMESTAMPTZ deleted_at
    }

    profile_versions {
        UUID id PK
        UUID profile_id FK
        INTEGER version_number
        JSONB factual_profile
        JSONB reasoning_style
        JSONB communication_profile
        JSONB knowledge_graph
        TEXT emotional_fingerprint_encrypted
        JSONB privacy_metadata
        VARCHAR(64) checksum
        TIMESTAMPTZ created_at
        UUID created_by FK
    }

    personas {
        UUID id PK
        UUID user_id FK
        UUID profile_id FK
        VARCHAR(128) persona_name
        TEXT description_encrypted
        TEXT[] context_tags
        BOOLEAN is_active
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
        TIMESTAMPTZ deleted_at
    }

    connected_models {
        UUID id PK
        UUID persona_id FK
        VARCHAR(64) provider
        VARCHAR(128) model_identifier
        TEXT api_key_encrypted
        VARCHAR(512) endpoint_url
        BOOLEAN sync_enabled
        TIMESTAMPTZ last_synced_at
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
        TIMESTAMPTZ deleted_at
    }

    audit_log {
        UUID id PK
        UUID user_id FK
        VARCHAR(128) action
        VARCHAR(64) entity_type
        UUID entity_id
        TEXT payload_encrypted
        TEXT ip_address_encrypted
        VARCHAR(64) user_agent_hash
        TIMESTAMPTZ created_at
    }

    migration_history {
        INTEGER id PK
        VARCHAR(256) migration_name
        TIMESTAMPTZ applied_at
        VARCHAR(64) checksum
        INTEGER execution_ms
    }

    users ||--o{ lmef_profiles : "owns"
    users ||--o{ personas : "owns"
    users ||--o{ audit_log : "generates"
    users ||--o{ profile_versions : "created_by"

    lmef_profiles ||--o{ profile_versions : "has versions"
    lmef_profiles ||--o{ personas : "used by"

    personas ||--o{ connected_models : "connects to"
```

---

## Table Descriptions

### `users`
Stores core account identity data. Personally identifiable fields (`email`, `display_name`) are encrypted at rest using `pgcrypto`. A SHA-256 hash of the email (`email_hash`) is stored separately to allow equality lookups without decryption. Soft-delete is supported via `deleted_at`.

**Key constraints:**
- `email_encrypted` — UNIQUE (enforced after decryption at application layer; `email_hash` enforces DB-level uniqueness)
- `email_hash` — UNIQUE
- `username` — UNIQUE
- Partial index: only one active record per username/email

---

### `lmef_profiles`
Represents a named LMEF (Language Model Experience Framework) profile belonging to a user. A user may have multiple profiles (e.g., "Work", "Personal"). Only one profile per user may be marked `is_primary = TRUE` and non-deleted — enforced via a partial unique index.

**Key constraints:**
- `user_id` → `users.id` CASCADE DELETE
- Partial UNIQUE INDEX on `(user_id)` WHERE `is_primary = TRUE AND deleted_at IS NULL`

---

### `profile_versions`
Immutable versioned snapshots of an LMEF profile. Each save creates a new version record; versions are never updated or deleted (append-only). The five LMEF dimensions are stored as JSONB columns. The `emotional_fingerprint` dimension is considered high-sensitivity PII and is stored encrypted. A SHA-256 `checksum` of the full version blob enables tamper detection.

**Key constraints:**
- `profile_id` → `lmef_profiles.id` CASCADE DELETE
- `created_by` → `users.id`
- UNIQUE `(profile_id, version_number)`

---

### `personas`
A persona is a named, context-specific view of a user's LMEF profile (e.g., "Engineering Lead", "Student"). Personas are linked to both a user and a specific LMEF profile. `context_tags` is a PostgreSQL text array for flexible categorisation. The `description` field is encrypted.

**Key constraints:**
- `user_id` → `users.id` CASCADE DELETE
- `profile_id` → `lmef_profiles.id` CASCADE DELETE

---

### `connected_models`
Records of external AI model integrations attached to a persona. The provider API key is encrypted with `pgcrypto`. Tracks sync state and last sync timestamp.

**Key constraints:**
- `persona_id` → `personas.id` CASCADE DELETE
- `api_key_encrypted` — never stored in plaintext

---

### `audit_log`
Append-only log of all significant actions taken within the system (profile creates/updates, persona changes, model connections, auth events). The event payload (diff/context) and the actor's IP address are encrypted. `user_agent` is stored as a hash only. Rows are never updated or deleted.

**Key constraints:**
- `user_id` → `users.id` SET NULL (log entry survives user deletion)
- No `updated_at` — strictly immutable

---

### `migration_history`
Tracks which raw SQL migration files have been applied, when, and how long they took. Used by the custom migration runner (`scripts/migrate.ts`) to implement idempotent, ordered migrations without relying solely on Prisma Migrate's shadow database flow.

---

## Encryption Strategy Summary

| Column | Table | Method |
|---|---|---|
| `email_encrypted` | `users` | `pgp_sym_encrypt` (pgcrypto) |
| `display_name_encrypted` | `users` | `pgp_sym_encrypt` (pgcrypto) |
| `emotional_fingerprint_encrypted` | `profile_versions` | `pgp_sym_encrypt` (pgcrypto) |
| `description_encrypted` | `personas` | `pgp_sym_encrypt` (pgcrypto) |
| `api_key_encrypted` | `connected_models` | `pgp_sym_encrypt` (pgcrypto) |
| `payload_encrypted` | `audit_log` | `pgp_sym_encrypt` (pgcrypto) |
| `ip_address_encrypted` | `audit_log` | `pgp_sym_encrypt` (pgcrypto) |

Encryption key is sourced from the `ENCRYPTION_KEY` environment variable and never persisted to the database.

---

## Indexes (created in `009_create_indexes.sql`)

| Index | Table | Columns | Type | Notes |
|---|---|---|---|---|
| `idx_users_email_hash` | `users` | `email_hash` | BTREE | Fast login lookups |
| `idx_users_username` | `users` | `username` | BTREE | Username availability checks |
| `idx_lmef_profiles_user_id` | `lmef_profiles` | `user_id` | BTREE | List profiles per user |
| `idx_profile_versions_profile_id` | `profile_versions` | `profile_id` | BTREE | List versions per profile |
| `idx_personas_user_id` | `personas` | `user_id` | BTREE | List personas per user |
| `idx_personas_profile_id` | `personas` | `profile_id` | BTREE | List personas per profile |
| `idx_connected_models_persona_id` | `connected_models` | `persona_id` | BTREE | List models per persona |
| `idx_audit_log_user_id` | `audit_log` | `user_id` | BTREE | Audit trail per user |
| `idx_audit_log_entity` | `audit_log` | `entity_type, entity_id` | BTREE | Audit trail per entity |
| `idx_audit_log_created_at` | `audit_log` | `created_at DESC` | BTREE | Time-ordered audit queries |
| `uq_lmef_profiles_primary_per_user` | `lmef_profiles` | `user_id` WHERE `is_primary=TRUE AND deleted_at IS NULL` | PARTIAL UNIQUE | One primary profile per user |