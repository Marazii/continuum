import Ajv, { ErrorObject } from 'ajv'
import addFormats from 'ajv-formats'
import type { LMEFDocument } from './types'

// We import the schema as a plain object to avoid circular type issues
// eslint-disable-next-line @typescript-eslint/no-var-requires
const schema = require('../../../lmef-schema/v1/lmef.schema.json')

export interface ValidationError {
  path: string
  message: string
  keyword: string
}

export interface ValidationResult {
  valid: boolean
  errors: ValidationError[] | null
}

function mapAjvErrors(errors: ErrorObject[]): ValidationError[] {
  return errors.map((err) => ({
    path: err.instancePath || '/',
    message: err.message ?? 'Unknown validation error',
    keyword: err.keyword,
  }))
}

export class LMEFValidator {
  private ajv: Ajv
  private _validate: ReturnType<Ajv['compile']>

  constructor() {
    this.ajv = new Ajv({
      strict: true,
      allErrors: true,
      validateFormats: true,
    })
    addFormats(this.ajv)
    this._validate = this.ajv.compile(schema)
  }

  validate(doc: unknown): ValidationResult {
    const valid = this._validate(doc) as boolean
    if (valid) {
      return { valid: true, errors: null }
    }
    const errors = this._validate.errors
      ? mapAjvErrors(this._validate.errors)
      : []
    return { valid: false, errors }
  }

  assertValid(doc: unknown): LMEFDocument {
    const result = this.validate(doc)
    if (!result.valid) {
      const errorMessages = (result.errors ?? [])
        .map((e) => `  - ${e.path}: ${e.message}`)
        .join('\n')
      throw new Error(`LMEF document is invalid:\n${errorMessages}`)
    }
    return doc as LMEFDocument
  }

  static createMinimal(
    subjectId: string,
    overrides?: Partial<LMEFDocument>
  ): LMEFDocument {
    const now = new Date().toISOString()

    const minimal: LMEFDocument = {
      lmef_version: '1.0.0',
      schema_version: '1.0.0',
      subject_id: subjectId,
      created_at: now,
      updated_at: now,

      factual_profile: {
        age_range: { min: 18, max: 65 },
        location_context: {
          country: 'US',
          timezone: 'America/New_York',
          urban_rural: 'unknown',
        },
        occupation_domain: 'unknown',
        life_stage: 'unknown',
        languages: [{ code: 'en', proficiency: 'native' }],
      },

      reasoning_style: {
        primary_mode: 'analytical',
        structure_preference: 'moderately_structured',
        evidence_threshold: 'balanced',
        abstraction_level: 'mixed',
        decision_pattern: 'deliberate',
      },

      communication_profile: {
        formality: 'neutral',
        verbosity: 'balanced',
        directness: 'neutral',
        preferred_formats: ['prose'],
        feedback_style: 'constructive',
      },

      knowledge_graph: {
        domains: [],
        depth_map: {},
        cross_domain_connections: [],
      },

      emotional_fingerprint: {
        stress_triggers: [],
        motivation_drivers: ['purpose'],
        engagement_patterns: {
          peak_hours: ['morning'],
          session_length: 'medium',
          context_switching: 'moderate',
        },
        cognitive_load_tolerance: 'moderate',
      },

      privacy: {
        consent_version: '1.0.0',
        data_sensitivity: 'internal',
        sharing_permissions: {
          allow_model_training: false,
          allow_cross_session: true,
          allow_third_party: false,
          anonymization_required: true,
        },
        retention_policy: {
          max_days: 365,
          auto_purge: false,
          export_format: 'lmef',
        },
      },

      ...overrides,
    }

    return minimal
  }
}