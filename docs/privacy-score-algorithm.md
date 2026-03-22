# Privacy Exposure Score Algorithm

## Overview

The ContextGuard privacy exposure score is a numeric value between **0 and 100** that represents how much of a user's sensitive personal data is exposed across connected AI models. A higher score indicates **greater risk or exposure**, not better privacy.

This document describes the complete algorithm: inputs, weights, formulas, normalization, risk level thresholds, and recommendation generation logic.

---

## Table of Contents

1. [Score Summary](#1-score-summary)
2. [Inputs to the Algorithm](#2-inputs-to-the-algorithm)
3. [Sensitivity Category Weights](#3-sensitivity-category-weights)
4. [Severity Multipliers](#4-severity-multipliers)
5. [Per-Category Score Formula](#5-per-category-score-formula)
6. [Aggregate Score Formula](#6-aggregate-score-formula)
7. [Penalty Components](#7-penalty-components)
8. [Risk Level Thresholds](#8-risk-level-thresholds)
9. [Recommendation Generation Rules](#9-recommendation-generation-rules)
10. [Default Weight Constants](#10-default-weight-constants)
11. [Worked Example](#11-worked-example)
12. [Design Decisions and Rationale](#12-design-decisions-and-rationale)
13. [Future Improvements](#13-future-improvements)

---

## 1. Score Summary

```
finalScore ∈ [0, 100]   (integer, clamped)

Higher score  →  More exposure risk  →  Action recommended
Lower score   →  Less exposure risk  →  Profile is relatively private
```

| Score Range | Risk Level | Meaning |
|-------------|------------|---------|
| 0 – 24      | `low`      | Minimal sensitive data exposed, well-reviewed |
| 25 – 49     | `medium`   | Some sensitive categories present; review recommended |
| 50 – 74     | `high`     | Significant exposure across one or more sensitive categories |
| 75 – 100    | `critical` | Severe exposure; immediate action strongly recommended |

---

## 2. Inputs to the Algorithm

The scoring service ingests three data sources:

### 2.1 LMEF Profile Elements

Sourced from `context-inventory.service.ts`. Each element has:

| Field | Type | Description |
|-------|------|-------------|
| `id` | `string` | Unique element identifier |
| `category` | `SensitivityCategory` | Which of the 8 categories the element belongs to |
| `content` | `string` | The actual profile data string |
| `sensitivityFlag` | `object \| undefined` | Flag assigned by `sensitivity-flag.service.ts` |
| `sensitivityFlag.category` | `SensitivityCategory` | Category assigned by flagging service |
| `sensitivityFlag.severity` | `'low' \| 'medium' \| 'high'` | Risk severity level |
| `sensitivityFlag.reviewed` | `boolean` | Whether the user has acknowledged this flag |
| `sourceModelId` | `string \| undefined` | Which connected model contributed this element |
| `createdAt` | `string` | ISO 8601 creation timestamp |

### 2.2 Connected Model Count

The number of AI models currently linked to the user's account, queried from the `connected_models` table. Each additional connected model increases the score because it represents an additional surface through which the user's LMEF profile is shared.

### 2.3 Sensitivity Flags

Produced by `sensitivity-flag.service.ts`. Each flagged element is assigned a `category` and `severity`. The score is only elevated for **flagged** elements — unflagged general elements contribute minimally to the score.

---

## 3. Sensitivity Category Weights

Categories are not equal. Medical or biometric data is far more sensitive than, for example, a general preference. Weights are values between 0 and 1 representing the relative importance of each category.

| Category | Weight | Rationale |
|----------|--------|-----------|
| `health` | 0.95 | Protected health information (PHI); HIPAA-adjacent; can affect insurance, employment |
| `biometric` | 0.95 | Permanent identifiers; cannot be changed; high re-identification risk |
| `financial` | 0.90 | Banking, income, spending data; fraud and identity theft vector |
| `political_views` | 0.85 | Can affect safety, employment, social standing in many contexts |
| `religion` | 0.80 | Protected class; discrimination risk; safety risk in some jurisdictions |
| `relationships` | 0.75 | Family/romantic/social graph; manipulation and social engineering vector |
| `location` | 0.70 | Physical safety risk; stalking, burglary, inference of other categories |
| `general` | 0.20 | Non-sensitive preference and behavioral data; low inherent risk |

> **Note:** The `general` category weight of `0.20` is intentionally low. This category acts as a catch-all for elements that have not been flagged as belonging to a sensitive category. Its low weight ensures that large numbers of benign elements do not inflate the score.

---

## 4. Severity Multipliers

Within each category, individual element severity determines how much that element contributes to the category score.

| Severity | Multiplier | Meaning |
|----------|------------|---------|
| `high` | 3.0 | Specific, actionable sensitive data (e.g., "diagnosed with Type 2 diabetes") |
| `medium` | 1.5 | Inferential or partial sensitive data (e.g., "takes daily medication") |
| `low` | 0.5 | Weakly associated or highly aggregated data (e.g., "health-conscious") |

The multiplier reflects both the likelihood that the data causes harm and the specificity of the information. A `high`-severity element contributes 6× more than a `low`-severity element, ensuring that even a single extremely sensitive item materially affects the score.

---

## 5. Per-Category Score Formula

For each sensitivity category, a **category score** is computed independently, then normalized to the range `[0, 100]`.

### Step 1: Compute Raw Category Score

```
categoryRawScore = Σ (severityMultiplier[element.severity] × categoryWeight)
                   for each flagged element in the category
```

Only **flagged** elements (those with a `sensitivityFlag` present) contribute. Unflagged elements are ignored in this sum, though they are still counted in `elementCount` for informational purposes.

### Step 2: Compute Normalization Constant

The normalization constant represents the raw score produced by **10 high-severity elements** in the category — an intentionally conservative upper bound used to prevent score saturation.

```
maxExpectedRaw = 10 × categoryWeight × severityMultipliers['high']
               = 10 × categoryWeight × 3.0
```

This means:
- For `health` (weight 0.95): `maxExpectedRaw = 10 × 0.95 × 3.0 = 28.5`
- For `financial` (weight 0.90): `maxExpectedRaw = 10 × 0.90 × 3.0 = 27.0`
- For `general` (weight 0.20): `maxExpectedRaw = 10 × 0.20 × 3.0 = 6.0`

### Step 3: Normalize to 0–100

```
categoryScore = clamp((categoryRawScore / maxExpectedRaw) × 100, 0, 100)
```

If a user has more than 10 high-severity items in a single category, the category score is capped at `100`. This prevents a single outlier category from dominating the aggregate computation.

### Step 4: Assign Category Severity Label

The `severity` label on a `CategoryBreakdown` is the **worst severity** present among all flagged elements in that category:

```
categorySeverity = max(severity of all flagged elements in category)
                   where high > medium > low
```

---

## 6. Aggregate Score Formula

The aggregate score combines category breakdowns with additional penalties.

### Step 1: Weighted Base Score

```
baseScore = Σ (categoryScore[c] × sensitivityCategoryWeights[c])
            for each category c with at least one element
            ÷ totalCategoryWeight
```

Where `totalCategoryWeight` is the sum of the weights of all categories that have at least one element (populated categories). This normalization ensures that users with data in few categories are not unfairly advantaged compared to users with many categories of data.

```
totalCategoryWeight = Σ sensitivityCategoryWeights[c]
                      for each c where elementCount[c] > 0
```

### Step 2: Add Penalties

Penalties are added linearly to the base score:

```
modelPenalty      = min(connectedModelCount × connectedModelPenaltyPerModel, maxConnectedModelPenalty)
unreviewedPenalty = min(unreviewedCount × unreviewedElementPenalty, maxUnreviewedPenalty)
```

### Step 3: Clamp Final Score

```
rawScore   = baseScore + modelPenalty + unreviewedPenalty
finalScore = clamp(rawScore, 0, 100)
```

---

## 7. Penalty Components

Penalties are **additive** to the base score. They capture risk factors that exist outside the content of the profile elements themselves.

### 7.1 Connected Model Penalty

| Parameter | Default Value | Description |
|-----------|---------------|-------------|
| `connectedModelPenaltyPerModel` | 3 points | Each connected model adds 3 points |
| `maxConnectedModelPenalty` | 20 points | Penalty is capped at 20 regardless of model count |

**Rationale:** Every connected model receives a copy of the user's LMEF profile context. Even if each element is individually low-risk, the more models a profile is shared with, the greater the aggregation and correlation risk. The cap at 20 points prevents models from dominating the score — the content of the data should always be the primary driver.

**Worked example:**

| Connected Models | Raw Penalty | Capped Penalty |
|-----------------|-------------|----------------|
| 0 | 0 | 0 |
| 1 | 3 | 3 |
| 3 | 9 | 9 |
| 5 | 15 | 15 |
| 7 | 21 | 20 (capped) |
| 10 | 30 | 20 (capped) |

### 7.2 Unreviewed Element Penalty

| Parameter | Default Value | Description |
|-----------|---------------|-------------|
| `unreviewedElementPenalty` | 2 points | Each unreviewed flagged element adds 2 points |
| `maxUnreviewedPenalty` | 25 points | Penalty is capped at 25 |

**Rationale:** Flagged elements that the user has not reviewed represent **unknown consent** — the user may not be aware that sensitive data has been identified and shared. This penalty incentivizes users to actively review and acknowledge flagged items, even if they ultimately choose to leave them in place.

An unreviewed `high`-severity health item contributes more to the base score than a reviewed one (because its category score is the same), but the additional 2 points from the unreviewed penalty stacks on top, pushing users toward explicit acknowledgment.

**Worked example:**

| Unreviewed Flagged Elements | Raw Penalty | Capped Penalty |
|-----------------------------|-------------|----------------|
| 0 | 0 | 0 |
| 3 | 6 | 6 |
| 10 | 20 | 20 |
| 13 | 26 | 25 (capped) |
| 20 | 40 | 25 (capped) |

---

## 8. Risk Level Thresholds

The numeric score is mapped to a categorical risk level:

```
score ∈ [0, 24]   →  riskLevel = 'low'
score ∈ [25, 49]  →  riskLevel = 'medium'
score ∈ [50, 74]  →  riskLevel = 'high'
score ∈ [75, 100] →  riskLevel = 'critical'
```

### Threshold Rationale

The thresholds are designed to be **actionable** rather than symmetric:

- **`low` (0–24):** A score below 25 means the user has very little sensitive data, or all flagged data has been reviewed and acknowledged. No urgent action required, but users should stay informed.

- **`medium` (25–49):** Some sensitive data is present. At minimum, the system recommends the user review flagged items. This range is intentionally wide to avoid alarm fatigue while still surfacing the privacy dashboard.

- **`high` (50–74):** Material exposure. The user likely has multiple sensitive categories with unreviewed or high-severity items. Recommendations at this level will include concrete data reduction steps (redaction, deletion, restricting model access).

- **`critical` (75–100):** Severe exposure. This score is hard to reach without a combination of high-severity data across multiple categories AND multiple connected models AND many unreviewed items. A critical score should prompt an immediate, prominent UI alert.

---

## 9. Recommendation Generation Rules

Recommendations are generated **deterministically** from the score outputs. They are not ML-generated. The following rules are applied in order:

### Rule 1: Unreviewed Flags → Review Recommendation

**Trigger:** Any category has `unreviewedCount > 0`

**For each such category:**
```
{
  id: `review-${category}-flags`,
  priority: (severity === 'high') ? 'high' : (severity === 'medium') ? 'medium' : 'low',
  category: category,
  actionType: 'review',
  title: `Review unreviewed ${category} flags`,
  description: `You have ${unreviewedCount} unreviewed sensitive items in your ${category} profile. Reviewing them confirms your awareness and may reduce your privacy score.`,
  affectedElementIds: [... ids of unreviewed elements in this category ...]
}
```

### Rule 2: Too Many Connected Models → Audit Models

**Trigger:** `connectedModelCount > 3`

```
{
  id: 'audit-connected-models',
  priority: (connectedModelCount > 6) ? 'high' : 'medium',
  category: 'general',
  actionType: 'disconnect_model',
  title: 'Audit your connected AI models',
  description: `You have ${connectedModelCount} connected models. Each model shares access to your full LMEF profile. Consider disconnecting models you no longer actively use.`,
  affectedModelIds: [... all connected model IDs ...]
}
```

### Rule 3: High/Critical Severity Elements → Redact or Delete

**Trigger:** Any element with `severity === 'high'` in a category with `categoryScore > 60`

```
{
  id: `redact-high-severity-${category}`,
  priority: 'high',
  category: category,
  actionType: (element is user-editable) ? 'redact' : 'delete',
  title: `Reduce high-severity ${category} exposure`,
  description: `${flaggedCount} element(s) in your ${category} profile are flagged as high severity. Redacting or deleting specific sensitive details can significantly reduce your score.`,
  affectedElementIds: [... ids of high-severity elements in category ...]
}
```

### Rule 4: Minimum Recommendation Count for High+ Scores

**Trigger:** `score > 50` and `recommendations.length < 3`

The algorithm guarantees at least 3 recommendations for any `high` or `critical` risk profile. If fewer than 3 have been generated by Rules 1–3, the following fallback recommendations are added (in order):

1. **`reduce-sharing-general`** — Suggests narrowing which dimensions of the LMEF profile are shared with connected models (e.g., disabling `emotional_fingerprint` sharing for all models).
2. **`review-consent-timeline`** — Directs the user to the consent timeline to audit when and how data was shared historically.
3. **`enable-periodic-review`** — Suggests setting a calendar reminder to review privacy score monthly.

### Rule 5: Sort and Deduplicate

```
1. Deduplicate recommendations by `id` (first occurrence wins)
2. Sort by priority: high → medium → low
3. Within the same priority, sort by category weight (higher weight = earlier)
```

---

## 10. Default Weight Constants

These constants are defined in `privacy-score.service.ts` as `DEFAULT_WEIGHTS`:

```typescript
const DEFAULT_WEIGHTS: ScoringWeights = {
  sensitivityCategoryWeights: {
    health:          0.95,
    biometric:       0.95,
    financial:       0.90,
    political_views: 0.85,
    religion:        0.80,
    relationships:   0.75,
    location:        0.70,
    general:         0.20,
  },
  severityMultipliers: {
    high:   3.0,
    medium: 1.5,
    low:    0.5,
  },
  connectedModelPenaltyPerModel: 3,
  unreviewedElementPenalty:      2,
  maxConnectedModelPenalty:      20,
  maxUnreviewedPenalty:          25,
};
```

These are **not stored in the database** in the MVP. If A/B testing or per-user weight customization is introduced in a future version, a `scoring_config` table should be added.

---

## 11. Worked Example

### User Profile

| Category | Elements | Flagged | Severity | Reviewed |
|----------|----------|---------|----------|----------|
| `health` | 5 | 4 | 3× high, 1× medium | 1 reviewed, 3 unreviewed |
| `financial` | 3 | 2 | 1× high, 1× low | 2 reviewed |
| `location` | 2 | 1 | 1× medium | 0 reviewed |
| `general` | 8 | 0 | — | — |

Connected models: **4**

---

### Step 1: Per-Category Raw Scores

**health** (weight = 0.95):
```
rawScore = (3 × 3.0 × 0.95) + (1 × 1.5 × 0.95)
         = 8.55 + 1.425
         = 9.975
maxExpected = 10 × 0.95 × 3.0 = 28.5
categoryScore = clamp((9.975 / 28.5) × 100, 0, 100)
              = clamp(35.0, 0, 100)
              = 35.0
```

**financial** (weight = 0.90):
```
rawScore = (1 × 3.0 × 0.90) + (1 × 0.5 × 0.90)
         = 2.70 + 0.45
         = 3.15
maxExpected = 10 × 0.90 × 3.0 = 27.0
categoryScore = clamp((3.15 / 27.0) × 100, 0, 100)
              = clamp(11.67, 0, 100)
              = 11.67
```

**location** (weight = 0.70):
```
rawScore = (1 × 1.5 × 0.70)
         = 1.05
maxExpected = 10 × 0.70 × 3.0 = 21.0
categoryScore = clamp((1.05 / 21.0) × 100, 0, 100)
              = clamp(5.0, 0, 100)
              = 5.0
```

**general** (weight = 0.20):
```
rawScore = 0  (no flagged elements)
categoryScore = 0
```

---

### Step 2: Weighted Base Score

Populated categories and their weights: `health` (0.95), `financial` (0.90), `location` (0.70), `general` (0.20)

```
totalCategoryWeight = 0.95 + 0.90 + 0.70 + 0.20 = 2.75

baseScore = (35.0 × 0.95 + 11.67 × 0.90 + 5.0 × 0.70 + 0.0 × 0.20) / 2.75
          = (33.25 + 10.50 + 3.50 + 0.0) / 2.75
          = 47.25 / 2.75
          = 17.18
```

---

### Step 3: Penalties

**Model penalty:**
```
modelPenalty = min(4 × 3, 20) = min(12, 20) = 12
```

**Unreviewed penalty:**
```
Unreviewed elements:
  - health: 3 unreviewed
  - location: 1 unreviewed
  Total: 4 unreviewed

unreviewedPenalty = min(4 × 2, 25) = min(8, 25) = 8
```

---

### Step 4: Final Score

```
rawScore   = 17.18 + 12 + 8 = 37.18
finalScore = clamp(37.18, 0, 100) = 37   (rounded to nearest integer)
riskLevel  = 'medium'  (25–49)
```

---

### Step 5: Recommendations Generated

1. **Rule 1 triggered** for `health` (3 unreviewed, high severity):
   - `review-health-flags` — priority `high`

2. **Rule 1 triggered** for `location` (1 unreviewed, medium severity):
   - `review-location-flags` — priority `medium`

3. **Rule 2 triggered** (4 connected models > 3 threshold):
   - `audit-connected-models` — priority `medium`

4. **Rule 3 triggered** for `health` (3 high-severity elements, categoryScore = 35 < 60 threshold → not triggered here)

   *categoryScore of 35 does not meet the >60 threshold, so Rule 3 does not fire in this example.*

5. **Rule 4:** score = 37 ≤ 50, so the minimum-3 rule does not apply.

**Final sorted recommendations:**
1. `review-health-flags` (priority: high)
2. `review-location-flags` (priority: medium)
3. `audit-connected-models` (priority: medium)

---

## 12. Design Decisions and Rationale

### Why higher score = more risk?

This is an **exposure score**, not a privacy score. It is deliberately framed so that users with sensitive data always see the cost of exposure as the number grows. Framing it as "privacy health" where 100 = safe would invite complacency.

### Why normalize per category rather than globally?

Global normalization would mean that a user with a small amount of extremely sensitive health data would have a lower score than a user with large amounts of moderately sensitive data across many categories. Per-category normalization ensures that **even a single category with critical data surfaces as a significant contributor**.

### Why cap penalties?

Without caps, a user with 30 connected models and 100 unreviewed elements would produce a score above 100 purely from penalties, making the content-based breakdowns irrelevant. The caps ensure:
- The base score (content-driven) always has a meaningful contribution
- Scores remain interpretable and comparable across users
- Users are not irreversibly penalized for past behavior if they take remedial action

### Why `maxExpectedRaw = 10 × weight × 3.0`?

10 high-severity elements per category is a deliberate "reasonable worst case" for a single user. Most users will have 0–5 flagged elements per category. Using 10 ensures the score does not saturate at 100 for moderately heavy users while still allowing the score to reach 100 for genuinely extreme exposure.

### Why are weights not in the database (MVP)?

Keeping weights in code ensures:
- Scores are fully reproducible and auditable from source control history
- No risk of accidental weight corruption by a database migration
- Weight changes require a deliberate code review and deployment

A `scoring_config` table should be introduced when per-region regulatory compliance weight overrides are needed (e.g., stricter biometric rules under GDPR Article 9).

---

## 13. Future Improvements

| Improvement | Description | Priority |
|-------------|-------------|----------|
| **Time decay** | Elements shared a long time ago should carry less weight than recently-added ones. A decay factor based on `createdAt` age could be applied per element. | Medium |
| **Cross-category correlation bonus** | A user with both `health` and `biometric` data is at higher combined risk than the sum of parts (re-identification risk). A correlation multiplier for co-occurring sensitive categories could be added. | Medium |
| **Model trust score** | Not all connected models are equal. A model with a public data breach history should carry a higher penalty per connection than a verified enterprise model. | Low (requires model metadata) |
| **Configurable thresholds** | Risk level thresholds (0–24 / 25–49 / 50–74 / 75–100) could be surfaced as user-configurable or organization-configurable parameters. | Low |
| **Consent-weighted scoring** | Elements shared with explicit affirmative consent should contribute less to the score than elements shared via implied or default consent. Integrate with `consent-timeline.service.ts` to apply a consent discount factor. | High |
| **Per-model breakdown** | `PrivacyScoreResult` could include a `breakdown_by_model` array showing which connected models have access to the highest-risk profile elements. | High |
| **Score history and trending** | Store score snapshots over time so users can see whether their privacy posture is improving or degrading. | Medium |
| **Differential scoring** | Show users the projected score if they were to take a specific recommended action (e.g., "Reviewing all health flags would reduce your score by ~8 points"). | High |

---

*Last updated: Generated as part of ContextGuard Task 20 — Privacy Score Algorithm implementation.*  
*Algorithm version: 1.0.0*