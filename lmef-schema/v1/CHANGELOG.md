# LMEF Schema Changelog

All notable changes to the LMEF JSON Schema will be documented in this file.

This project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.0] — 2024-01-15

### Added

- **Initial release** of LMEF v1.0 — Language Model Exchange Format
- JSON Schema Draft-07 compliant schema (`lmef.schema.json`)
- Five core profile dimensions:
  - `factual_profile` — demographic and background information
  - `reasoning_style` — problem-solving and reasoning characteristics
  - `communication_profile` — style and format preferences
  - `knowledge_graph` — expertise domains with depth mapping and cross-domain links
  - `emotional_fingerprint` — affective and emotional behavioral tendencies
- Privacy metadata block (`privacy`) with:
  - Consent level tracking (`none` through `explicit_consent`)
  - Data sensitivity classification (public → restricted)
  - Retention policy management (session_only through indefinite/custom)
  - GDPR applicability flag and jurisdiction field
  - Encryption-at-rest flag and redacted fields list
- Top-level metadata fields: `lmef_version`, `schema_version`, `created_at`, `updated_at`, `subject_id`, `subject_type`, `issuer`, `ttl_days`
- Three example profiles:
  - `example-analytical-profile.lmef.json` — fully populated analytical/technical user profile
  - `example-creative-profile.lmef.json` — fully populated creative user profile
  - `example-minimal-profile.lmef.json` — minimal profile using only required fields
- `validate.js` — Node.js CLI validation script with colored output
- `README.md` — full documentation and usage guide

---

## Planned for [1.1]

- Add `$defs` for reusable score types to reduce repetition
- Add `if/then` conditional to enforce `retention_custom_days` presence when `retention_policy === "custom"`
- Add optional `source_confidence` score to `knowledge_graph.depth_map` entries
- Add `interaction_history_digest` optional top-level field for compact session fingerprints
- Python validation script (`validate.py`)

---

## Versioning Policy

| Version type | When used |
|---|---|
| **Patch** (1.0.x) | Documentation fixes, example corrections, no schema changes |
| **Minor** (1.x.0) | Backwards-compatible additions (new optional fields, new enum values) |
| **Major** (x.0.0) | Breaking changes (removed fields, changed types, new required fields) |
