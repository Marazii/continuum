# LMEF — Language Model Embedding Format

> **Encode who you are. Carry it everywhere.**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![npm](https://img.shields.io/npm/v/lmef-validator)](https://www.npmjs.com/package/lmef-validator)
[![Schema Version](https://img.shields.io/badge/schema-v1.0.0-blue)](./lmef-schema/v1/lmef.schema.json)

---

## What is LMEF?

**LMEF (Language Model Embedding Format)** is an open, versioned JSON schema for encoding the cognitive, behavioral, and contextual fingerprint of a person. It provides a structured, portable representation of how someone thinks, communicates, learns, and makes decisions — designed to be consumed by AI systems to deliver consistent, personalized experiences across models, sessions, and platforms.

The format is the foundation of a **personal AI continuity engine**: instead of every new chat session starting from zero, you carry an LMEF document that tells any compliant AI exactly who it's talking to.

---

## Why LMEF?

Every time you start a new AI session, you re-explain yourself. Your preferred communication style, your domain expertise, your reasoning patterns, your privacy constraints — all of it vanishes between sessions and across providers. LMEF solves this by:

- **Encoding you once** in a structured, machine-readable format
- **Decoupling personalization from any single platform** — your profile is yours
- **Enabling strict privacy controls** baked into the format itself
- **Versioning your cognitive profile** so AI systems can track how you evolve over time

---

## Repository Structure

```
continuum/
├── lmef-schema/
│   └── v1/
│       ├── lmef.schema.json          # Canonical JSON Schema (Draft-07)
│       └── README.md                 # Full schema specification & usage
├── packages/
│   └── lmef-validator/
│       ├── package.json              # npm package: lmef-validator
│       ├── tsconfig.json
│       ├── src/
│       │   ├── index.ts              # Public API exports
│       │   ├── validator.ts          # Core AJV validation logic
│       │   └── types.ts              # TypeScript interfaces
│       └── tests/
│           ├── validator.test.ts     # Jest test suite
│           └── fixtures/
│               ├── valid.lmef.json   # Valid LMEF document example
│               └── invalid.lmef.json # Invalid LMEF document example
├── package.json                      # Workspace root (npm workspaces)
├── LICENSE                           # MIT License
└── README.md                         # This file
```

---

## The Five Dimensions

LMEF encodes a person across five orthogonal cognitive and behavioral dimensions:

| Dimension | Key | Description |
|---|---|---|
| **Factual Profile** | `factual_profile` | Demographic and contextual facts: age range, location, occupation, languages, education |
| **Reasoning Style** | `reasoning_style` | How a person thinks: analytical vs. intuitive, evidence thresholds, abstraction level, risk tolerance |
| **Communication Profile** | `communication_profile` | How a person communicates: formality, verbosity, directness, preferred formats, feedback style |
| **Knowledge Graph** | `knowledge_graph` | What a person knows: domains, depth, cross-domain connections, learning velocity, known blind spots |
| **Emotional Fingerprint** | `emotional_fingerprint` | How a person engages: stress triggers, motivation drivers, peak engagement hours, cognitive load tolerance |

A sixth top-level object — **`privacy`** — is required on every document and governs data sensitivity, sharing permissions, retention policy, and regulatory applicability (GDPR/CCPA).

---

## Quick Start

### Install the validator

```bash
npm install lmef-validator
```

### Validate an LMEF document

```typescript
import { LMEFValidator } from 'lmef-validator';

const validator = new LMEFValidator();

const result = validator.validate(myDocument);
if (!result.valid) {
  console.error('Invalid LMEF document:', result.errors);
} else {
  console.log('Document is valid ✓');
}
```

### Create a minimal document

```typescript
import { LMEFValidator } from 'lmef-validator';

const doc = LMEFValidator.createMinimal('user-abc-123', {
  display_name: 'Maya',
  tags: ['engineering', 'ml']
});

console.log(doc);
```

### Assert validity and get typed document

```typescript
import { LMEFValidator, LMEFDocument } from 'lmef-validator';

const validator = new LMEFValidator();

// Throws a descriptive Error if the document is invalid
const typedDoc: LMEFDocument = validator.assertValid(unknownInput);
```

---

## Schema

The canonical schema lives at [`lmef-schema/v1/lmef.schema.json`](./lmef-schema/v1/lmef.schema.json).

Full specification, field-by-field documentation, usage examples, and version strategy are documented in [`lmef-schema/v1/README.md`](./lmef-schema/v1/README.md).

### Versioning

LMEF uses **semantic versioning**:

| Change type | Version bump | Backward compatible? |
|---|---|---|
| New optional fields | **Minor** (1.1.0) | ✅ Yes |
| New enum values | **Minor** (1.1.0) | ✅ Yes |
| New required fields | **Major** (2.0.0) | ❌ No |
| Removed or renamed fields | **Major** (2.0.0) | ❌ No |
| Changed field types | **Major** (2.0.0) | ❌ No |

The `schema_version` field in every document is a `const` value (`"1.0.0"`) that will increment with each breaking schema release. The `lmef_version` field tracks the format specification version and must match the pattern `^1\.\d+\.\d+$` for all v1.x documents.

---

## Minimal LMEF Document Example

```json
{
  "lmef_version": "1.0.0",
  "schema_version": "1.0.0",
  "subject_id": "user-maya-2024",
  "created_at": "2024-01-15T09:00:00Z",
  "updated_at": "2024-01-15T09:00:00Z",
  "display_name": "Maya",
  "tags": ["engineering", "ml", "philosophy"],

  "factual_profile": {
    "age_range": { "min": 28, "max": 35 },
    "location_context": {
      "country": "US",
      "timezone": "America/Los_Angeles",
      "urban_rural": "urban"
    },
    "occupation_domain": "technology",
    "life_stage": "mid_career",
    "languages": [
      { "code": "en", "proficiency": "native" },
      { "code": "he", "proficiency": "fluent" }
    ],
    "education_level": "postgraduate"
  },

  "reasoning_style": {
    "primary_mode": "analytical",
    "structure_preference": "moderately_structured",
    "evidence_threshold": "data_driven",
    "abstraction_level": "mixed",
    "decision_pattern": "deliberate",
    "risk_tolerance": "moderate",
    "contrarian_tendency": 0.4
  },

  "communication_profile": {
    "formality": "casual",
    "verbosity": "concise",
    "directness": "direct",
    "preferred_formats": ["prose", "bullet_points", "code"],
    "feedback_style": "direct",
    "humor_receptivity": "moderate",
    "jargon_comfort": { "technical": true, "domain_specific": true }
  },

  "knowledge_graph": {
    "domains": [
      {
        "name": "machine learning",
        "category": "expert",
        "keywords": ["transformers", "fine-tuning", "embeddings", "RAG"],
        "confidence": 0.9
      },
      {
        "name": "philosophy of mind",
        "category": "intermediate",
        "keywords": ["consciousness", "qualia", "functionalism"],
        "confidence": 0.6
      }
    ],
    "depth_map": {
      "machine learning": "expert",
      "software engineering": "advanced",
      "philosophy of mind": "intermediate"
    },
    "cross_domain_connections": [
      {
        "domain_a": "machine learning",
        "domain_b": "philosophy of mind",
        "connection_type": "analogy",
        "strength": 0.7
      }
    ],
    "known_blindspots": ["hardware architecture", "supply chain"],
    "learning_velocity": "fast"
  },

  "emotional_fingerprint": {
    "stress_triggers": ["ambiguity", "overload"],
    "motivation_drivers": ["mastery", "autonomy", "impact"],
    "engagement_patterns": {
      "peak_hours": ["morning", "evening"],
      "session_length": "medium",
      "context_switching": "moderate"
    },
    "cognitive_load_tolerance": "high",
    "emotional_expression": "measured",
    "conflict_response": "collaborative"
  },

  "privacy": {
    "consent_version": "1.0.0",
    "data_sensitivity": "confidential",
    "sharing_permissions": {
      "allow_model_training": false,
      "allow_cross_session": true,
      "allow_third_party": false,
      "anonymization_required": true
    },
    "retention_policy": {
      "max_days": 365,
      "auto_purge": true,
      "export_format": "lmef"
    },
    "gdpr_applicable": false,
    "ccpa_applicable": true,
    "last_consent_date": "2024-01-15"
  }
}
```

---

## Privacy Philosophy

LMEF treats privacy as a **first-class schema citizen**, not an afterthought. Every LMEF document must include a `privacy` block that:

- Declares data sensitivity level (`public` → `restricted`)
- Explicitly gates model training, cross-session persistence, and third-party sharing
- Specifies retention limits and auto-purge behavior
- Records the consent version and date for auditability
- Flags GDPR and CCPA applicability

**LMEF does not transmit data.** The format is a container. How and whether a document is shared is entirely controlled by the subject and the systems they choose to trust. A compliant LMEF consumer **must** honor the `sharing_permissions` and `retention_policy` fields.

---

## Development

### Prerequisites

- Node.js ≥ 18
- npm ≥ 9

### Setup

```bash
git clone https://github.com/your-org/continuum.git
cd continuum
npm install
```

### Run tests

```bash
# All packages
npm test

# Validator package only
npm test --workspace=packages/lmef-validator
```

### Build

```bash
npm run build --workspace=packages/lmef-validator
```

### Lint

```bash
npm run lint
```

---

## Contributing

Contributions are welcome. Please read [`CONTRIBUTING.md`](./CONTRIBUTING.md) before opening a pull request.

Key principles:
- **Schema changes require an RFC** — open an issue with the `schema-change` label before implementing
- **All schema changes must include updated fixtures** in `tests/fixtures/`
- **Breaking changes require a major version bump** and migration guide
- **Privacy fields are protected** — any changes to the `privacy` dimension require explicit maintainer approval

---

## License

[MIT](./LICENSE) © 2024 Maya Arazi

---

> *"The self is not a fixed point but a pattern — LMEF is how we encode that pattern."*