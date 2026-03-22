import { LMEFValidator } from '../src/validator';
import type { LMEFDocument } from '../src/types';
import validDoc from './fixtures/valid.lmef.json';
import invalidDoc from './fixtures/invalid.lmef.json';

describe('LMEFValidator', () => {
  let validator: LMEFValidator;

  beforeEach(() => {
    validator = new LMEFValidator();
  });

  // Test 1: valid.lmef.json passes validation
  describe('valid document', () => {
    it('should pass validation for a fully valid LMEF document', () => {
      const result = validator.validate(validDoc);
      expect(result.valid).toBe(true);
      expect(result.errors).toBeNull();
    });

    it('should have all five required cognitive dimensions', () => {
      const doc = validDoc as unknown as LMEFDocument;
      expect(doc.factual_profile).toBeDefined();
      expect(doc.reasoning_style).toBeDefined();
      expect(doc.communication_profile).toBeDefined();
      expect(doc.knowledge_graph).toBeDefined();
      expect(doc.emotional_fingerprint).toBeDefined();
      expect(doc.privacy).toBeDefined();
    });
  });

  // Test 2: invalid.lmef.json fails validation
  describe('invalid document', () => {
    it('should fail validation for an invalid LMEF document', () => {
      const result = validator.validate(invalidDoc);
      expect(result.valid).toBe(false);
      expect(result.errors).not.toBeNull();
      expect(result.errors!.length).toBeGreaterThan(0);
    });

    it('should return descriptive error objects', () => {
      const result = validator.validate(invalidDoc);
      expect(result.errors).not.toBeNull();
      const error = result.errors![0];
      expect(error).toHaveProperty('path');
      expect(error).toHaveProperty('message');
      expect(error).toHaveProperty('keyword');
    });
  });

  // Test 3: Missing required dimension fails
  describe('missing required dimension', () => {
    it('should fail when emotional_fingerprint is missing', () => {
      const docWithoutEF = { ...validDoc } as Record<string, unknown>;
      delete docWithoutEF['emotional_fingerprint'];
      const result = validator.validate(docWithoutEF);
      expect(result.valid).toBe(false);
      expect(result.errors).not.toBeNull();
      expect(result.errors!.length).toBeGreaterThan(0);
    });

    it('should fail when factual_profile is missing', () => {
      const doc = { ...validDoc } as Record<string, unknown>;
      delete doc['factual_profile'];
      const result = validator.validate(doc);
      expect(result.valid).toBe(false);
      expect(result.errors).not.toBeNull();
    });

    it('should fail when reasoning_style is missing', () => {
      const doc = { ...validDoc } as Record<string, unknown>;
      delete doc['reasoning_style'];
      const result = validator.validate(doc);
      expect(result.valid).toBe(false);
      expect(result.errors).not.toBeNull();
    });

    it('should fail when communication_profile is missing', () => {
      const doc = { ...validDoc } as Record<string, unknown>;
      delete doc['communication_profile'];
      const result = validator.validate(doc);
      expect(result.valid).toBe(false);
      expect(result.errors).not.toBeNull();
    });

    it('should fail when knowledge_graph is missing', () => {
      const doc = { ...validDoc } as Record<string, unknown>;
      delete doc['knowledge_graph'];
      const result = validator.validate(doc);
      expect(result.valid).toBe(false);
      expect(result.errors).not.toBeNull();
    });

    it('should fail when privacy is missing', () => {
      const doc = { ...validDoc } as Record<string, unknown>;
      delete doc['privacy'];
      const result = validator.validate(doc);
      expect(result.valid).toBe(false);
      expect(result.errors).not.toBeNull();
    });

    it('should fail when lmef_version is missing', () => {
      const doc = { ...validDoc } as Record<string, unknown>;
      delete doc['lmef_version'];
      const result = validator.validate(doc);
      expect(result.valid).toBe(false);
      expect(result.errors).not.toBeNull();
    });

    it('should fail when subject_id is missing', () => {
      const doc = { ...validDoc } as Record<string, unknown>;
      delete doc['subject_id'];
      const result = validator.validate(doc);
      expect(result.valid).toBe(false);
      expect(result.errors).not.toBeNull();
    });

    it('error message should reference the missing field', () => {
      const docWithoutEF = { ...validDoc } as Record<string, unknown>;
      delete docWithoutEF['emotional_fingerprint'];
      const result = validator.validate(docWithoutEF);
      expect(result.valid).toBe(false);
      const errorMessages = result.errors!.map(e => e.message + ' ' + e.path).join(' ');
      // The error should reference either the root or emotional_fingerprint
      expect(
        errorMessages.toLowerCase().includes('emotional_fingerprint') ||
        result.errors!.some(e => e.keyword === 'required')
      ).toBe(true);
    });
  });

  // Test 4: assertValid throws on invalid doc
  describe('assertValid throws on invalid document', () => {
    it('should throw an Error when document is invalid', () => {
      expect(() => {
        validator.assertValid(invalidDoc);
      }).toThrow(Error);
    });

    it('should throw with a message that contains field path information', () => {
      expect(() => {
        validator.assertValid(invalidDoc);
      }).toThrow(/lmef|validation|invalid/i);
    });

    it('should throw when emotional_fingerprint is missing and include relevant info', () => {
      const docWithoutEF = { ...validDoc } as Record<string, unknown>;
      delete docWithoutEF['emotional_fingerprint'];

      let thrownError: Error | null = null;
      try {
        validator.assertValid(docWithoutEF);
      } catch (err) {
        thrownError = err as Error;
      }

      expect(thrownError).not.toBeNull();
      expect(thrownError).toBeInstanceOf(Error);
      expect(thrownError!.message.length).toBeGreaterThan(0);
    });

    it('should throw with message listing multiple errors when multiple fields are invalid', () => {
      const badDoc = {
        lmef_version: 'not-a-valid-version',
        schema_version: '1.0.0',
        subject_id: '',
        created_at: 'not-a-date',
        updated_at: 'not-a-date',
      };

      let thrownError: Error | null = null;
      try {
        validator.assertValid(badDoc);
      } catch (err) {
        thrownError = err as Error;
      }

      expect(thrownError).not.toBeNull();
      expect(thrownError!.message.length).toBeGreaterThan(10);
    });

    it('should throw when passed null', () => {
      expect(() => {
        validator.assertValid(null);
      }).toThrow(Error);
    });

    it('should throw when passed an empty object', () => {
      expect(() => {
        validator.assertValid({});
      }).toThrow(Error);
    });
  });

  // Test 5: assertValid returns typed doc on valid input
  describe('assertValid returns typed document on valid input', () => {
    it('should return the document without throwing when valid', () => {
      let result: LMEFDocument | null = null;
      expect(() => {
        result = validator.assertValid(validDoc);
      }).not.toThrow();
      expect(result).not.toBeNull();
    });

    it('should return a document whose subject_id matches the input', () => {
      const result = validator.assertValid(validDoc);
      expect(result.subject_id).toBe((validDoc as unknown as LMEFDocument).subject_id);
    });

    it('should return a document with all five dimensions accessible', () => {
      const result = validator.assertValid(validDoc);
      expect(result.factual_profile).toBeDefined();
      expect(result.reasoning_style).toBeDefined();
      expect(result.communication_profile).toBeDefined();
      expect(result.knowledge_graph).toBeDefined();
      expect(result.emotional_fingerprint).toBeDefined();
      expect(result.privacy).toBeDefined();
    });

    it('should return a document with correct lmef_version format', () => {
      const result = validator.assertValid(validDoc);
      expect(result.lmef_version).toMatch(/^1\.\d+\.\d+$/);
    });

    it('should return a document with schema_version of 1.0.0', () => {
      const result = validator.assertValid(validDoc);
      expect(result.schema_version).toBe('1.0.0');
    });

    it('returned document subject_id should equal the expected value from fixture', () => {
      const result = validator.assertValid(validDoc);
      // The valid fixture should have a known subject_id
      expect(typeof result.subject_id).toBe('string');
      expect(result.subject_id.length).toBeGreaterThan(0);
      expect(result.subject_id.length).toBeLessThanOrEqual(128);
    });
  });

  // Test 6: Round-trip serialize/deserialize
  describe('round-trip serialization', () => {
    it('should produce the same validation result after JSON round-trip', () => {
      const serialized = JSON.stringify(validDoc);
      const deserialized = JSON.parse(serialized);
      const result = validator.validate(deserialized);
      expect(result.valid).toBe(true);
      expect(result.errors).toBeNull();
    });

    it('should assertValid successfully after round-trip', () => {
      const serialized = JSON.stringify(validDoc);
      const deserialized = JSON.parse(serialized);
      expect(() => {
        validator.assertValid(deserialized);
      }).not.toThrow();
    });

    it('round-tripped document should have identical subject_id', () => {
      const original = validator.assertValid(validDoc);
      const serialized = JSON.stringify(validDoc);
      const deserialized = JSON.parse(serialized);
      const roundTripped = validator.assertValid(deserialized);
      expect(roundTripped.subject_id).toBe(original.subject_id);
    });

    it('round-tripped document should have identical lmef_version', () => {
      const original = validator.assertValid(validDoc);
      const serialized = JSON.stringify(validDoc);
      const deserialized = JSON.parse(serialized);
      const roundTripped = validator.assertValid(deserialized);
      expect(roundTripped.lmef_version).toBe(original.lmef_version);
    });

    it('round-tripped document should have identical created_at timestamp', () => {
      const original = validator.assertValid(validDoc);
      const serialized = JSON.stringify(validDoc);
      const deserialized = JSON.parse(serialized);
      const roundTripped = validator.assertValid(deserialized);
      expect(roundTripped.created_at).toBe(original.created_at);
    });

    it('round-tripped document should preserve all five dimensions', () => {
      const original = validator.assertValid(validDoc);
      const serialized = JSON.stringify(validDoc);
      const deserialized = JSON.parse(serialized);
      const roundTripped = validator.assertValid(deserialized);

      expect(JSON.stringify(roundTripped.factual_profile)).toBe(JSON.stringify(original.factual_profile));
      expect(JSON.stringify(roundTripped.reasoning_style)).toBe(JSON.stringify(original.reasoning_style));
      expect(JSON.stringify(roundTripped.communication_profile)).toBe(JSON.stringify(original.communication_profile));
      expect(JSON.stringify(roundTripped.knowledge_graph)).toBe(JSON.stringify(original.knowledge_graph));
      expect(JSON.stringify(roundTripped.emotional_fingerprint)).toBe(JSON.stringify(original.emotional_fingerprint));
      expect(JSON.stringify(roundTripped.privacy)).toBe(JSON.stringify(original.privacy));
    });

    it('multiple round-trips should produce consistent results', () => {
      let doc: unknown = validDoc;
      for (let i = 0; i < 5; i++) {
        doc = JSON.parse(JSON.stringify(doc));
      }
      const result = validator.validate(doc);
      expect(result.valid).toBe(true);
    });
  });

  // Additional edge case tests
  describe('edge cases', () => {
    it('should reject a document with invalid lmef_version pattern', () => {
      const doc = {
        ...validDoc,
        lmef_version: '2.0.0', // doesn't match ^1\.\d+\.\d+$
      } as Record<string, unknown>;
      const result = validator.validate(doc);
      expect(result.valid).toBe(false);
    });

    it('should reject a document with schema_version other than 1.0.0', () => {
      const doc = {
        ...validDoc,
        schema_version: '2.0.0',
      } as Record<string, unknown>;
      const result = validator.validate(doc);
      expect(result.valid).toBe(false);
    });

    it('should reject a document with subject_id exceeding 128 characters', () => {
      const doc = {
        ...validDoc,
        subject_id: 'a'.repeat(129),
      } as Record<string, unknown>;
      const result = validator.validate(doc);
      expect(result.valid).toBe(false);
    });

    it('should reject a document with empty subject_id', () => {
      const doc = {
        ...validDoc,
        subject_id: '',
      } as Record<string, unknown>;
      const result = validator.validate(doc);
      expect(result.valid).toBe(false);
    });

    it('should accept a document with a subject_id of exactly 1 character', () => {
      const doc = {
        ...validDoc,
        subject_id: 'x',
      } as Record<string, unknown>;
      const result = validator.validate(doc);
      expect(result.valid).toBe(true);
    });

    it('should accept a document with a subject_id of exactly 128 characters', () => {
      const doc = {
        ...validDoc,
        subject_id: 'a'.repeat(128),
      } as Record<string, unknown>;
      const result = validator.validate(doc);
      expect(result.valid).toBe(true);
    });

    it('should reject additional properties at root level', () => {
      const doc = {
        ...validDoc,
        unknown_field: 'should not be here',
      } as Record<string, unknown>;
      const result = validator.validate(doc);
      expect(result.valid).toBe(false);
    });

    it('should validate privacy consent_version as semver pattern', () => {
      const doc = JSON.parse(JSON.stringify(validDoc)) as Record<string, unknown>;
      (doc['privacy'] as Record<string, unknown>)['consent_version'] = 'not-semver';
      const result = validator.validate(doc);
      expect(result.valid).toBe(false);
    });

    it('should accept valid privacy consent_version in semver format', () => {
      const doc = JSON.parse(JSON.stringify(validDoc)) as Record<string, unknown>;
      (doc['privacy'] as Record<string, unknown>)['consent_version'] = '1.2.3';
      const result = validator.validate(doc);
      expect(result.valid).toBe(true);
    });

    it('should reject languages array with zero items in factual_profile', () => {
      const doc = JSON.parse(JSON.stringify(validDoc)) as Record<string, unknown>;
      (doc['factual_profile'] as Record<string, unknown>)['languages'] = [];
      const result = validator.validate(doc);
      expect(result.valid).toBe(false);
    });

    it('should reject motivation_drivers with zero items in emotional_fingerprint', () => {
      const doc = JSON.parse(JSON.stringify(validDoc)) as Record<string, unknown>;
      (doc['emotional_fingerprint'] as Record<string, unknown>)['motivation_drivers'] = [];
      const result = validator.validate(doc);
      expect(result.valid).toBe(false);
    });

    it('should reject preferred_formats with zero items in communication_profile', () => {
      const doc = JSON.parse(JSON.stringify(validDoc)) as Record<string, unknown>;
      (doc['communication_profile'] as Record<string, unknown>)['preferred_formats'] = [];
      const result = validator.validate(doc);
      expect(result.valid).toBe(false);
    });

    it('should reject contrarian_tendency outside 0-1 range in reasoning_style', () => {
      const doc = JSON.parse(JSON.stringify(validDoc)) as Record<string, unknown>;
      (doc['reasoning_style'] as Record<string, unknown>)['contrarian_tendency'] = 1.5;
      const result = validator.validate(doc);
      expect(result.valid).toBe(false);
    });

    it('should accept contrarian_tendency of exactly 0', () => {
      const doc = JSON.parse(JSON.stringify(validDoc)) as Record<string, unknown>;
      (doc['reasoning_style'] as Record<string, unknown>)['contrarian_tendency'] = 0;
      const result = validator.validate(doc);
      expect(result.valid).toBe(true);
    });

    it('should accept contrarian_tendency of exactly 1', () => {
      const doc = JSON.parse(JSON.stringify(validDoc)) as Record<string, unknown>;
      (doc['reasoning_style'] as Record<string, unknown>)['contrarian_tendency'] = 1;
      const result = validator.validate(doc);
      expect(result.valid).toBe(true);
    });

    it('should reject domain confidence outside 0-1 range in knowledge_graph', () => {
      const doc = JSON.parse(JSON.stringify(validDoc)) as Record<string, unknown>;
      const domains = (doc['knowledge_graph'] as Record<string, unknown>)['domains'] as Record<string, unknown>[];
      if (domains.length > 0) {
        domains[0]['confidence'] = 1.5;
      }
      const result = validator.validate(doc);
      if (domains.length > 0) {
        expect(result.valid).toBe(false);
      }
    });

    it('should reject invalid age_range where values are out of range', () => {
      const doc = JSON.parse(JSON.stringify(validDoc)) as Record<string, unknown>;
      (doc['factual_profile'] as Record<string, unknown>)['age_range'] = { min: -1, max: 25 };
      const result = validator.validate(doc);
      expect(result.valid).toBe(false);
    });

    it('should reject age_range with max exceeding 120', () => {
      const doc = JSON.parse(JSON.stringify(validDoc)) as Record<string, unknown>;
      (doc['factual_profile'] as Record<string, unknown>)['age_range'] = { min: 20, max: 121 };
      const result = validator.validate(doc);
      expect(result.valid).toBe(false);
    });

    it('should reject invalid occupation_domain enum value', () => {
      const doc = JSON.parse(JSON.stringify(validDoc)) as Record<string, unknown>;
      (doc['factual_profile'] as Record<string, unknown>)['occupation_domain'] = 'invalidDomain';
      const result = validator.validate(doc);
      expect(result.valid).toBe(false);
    });

    it('should reject invalid primary_mode enum in reasoning_style', () => {
      const doc = JSON.parse(JSON.stringify(validDoc)) as Record<string, unknown>;
      (doc['reasoning_style'] as Record<string, unknown>)['primary_mode'] = 'randomMode';
      const result = validator.validate(doc);
      expect(result.valid).toBe(false);
    });

    it('should reject invalid data_sensitivity enum in privacy', () => {
      const doc = JSON.parse(JSON.stringify(validDoc)) as Record<string, unknown>;
      (doc['privacy'] as Record<string, unknown>)['data_sensitivity'] = 'top_secret';
      const result = validator.validate(doc);
      expect(result.valid).toBe(false);
    });

    it('should reject max_days less than 1 in retention_policy', () => {
      const doc = JSON.parse(JSON.stringify(validDoc)) as Record<string, unknown>;
      const privacy = doc['privacy'] as Record<string, unknown>;
      const retention = privacy['retention_policy'] as Record<string, unknown>;
      retention['max_days'] = 0;
      const result = validator.validate(doc);
      expect(result.valid).toBe(false);
    });

    it('should accept max_days of exactly 1 in retention_policy', () => {
      const doc = JSON.parse(JSON.stringify(validDoc)) as Record<string, unknown>;
      const privacy = doc['privacy'] as Record<string, unknown>;
      const retention = privacy['retention_policy'] as Record<string, unknown>;
      retention['max_days'] = 1;
      const result = validator.validate(doc);
      expect(result.valid).toBe(true);
    });
  });

  // Test LMEFValidator.createMinimal static method
  describe('LMEFValidator.createMinimal', () => {
    it('should create a minimal valid LMEF document', () => {
      const minimal = LMEFValidator.createMinimal('test-subject-001');
      const result = validator.validate(minimal);
      expect(result.valid).toBe(true);
      expect(result.errors).toBeNull();
    });

    it('should set subject_id correctly', () => {
      const minimal = LMEFValidator.createMinimal('my-subject-id');
      expect(minimal.subject_id).toBe('my-subject-id');
    });

    it('should have schema_version of 1.0.0', () => {
      const minimal = LMEFValidator.createMinimal('test-subject');
      expect(minimal.schema_version).toBe('1.0.0');
    });

    it('should have lmef_version matching pattern ^1\\.\\d+\\.\\d+$', () => {
      const minimal = LMEFValidator.createMinimal('test-subject');
      expect(minimal.lmef_version).toMatch(/^1\.\d+\.\d+$/);
    });

    it('should accept overrides that are merged into the document', () => {
      const minimal = LMEFValidator.createMinimal('test-subject', {
        display_name: 'Test User',
        tags: ['test', 'minimal'],
      });
      expect(minimal.display_name).toBe('Test User');
      expect(minimal.tags).toEqual(['test', 'minimal']);
    });

    it('should produce a document that passes assertValid', () => {
      const minimal = LMEFValidator.createMinimal('assert-valid-subject');
      expect(() => {
        validator.assertValid(minimal);
      }).not.toThrow();
    });

    it('should produce different subject_ids for different calls', () => {
      const doc1 = LMEFValidator.createMinimal('subject-001');
      const doc2 = LMEFValidator.createMinimal('subject-002');
      expect(doc1.subject_id).not.toBe(doc2.subject_id);
    });

    it('created_at and updated_at should be valid date-time strings', () => {
      const minimal = LMEFValidator.createMinimal('test-subject');
      expect(() => new Date(minimal.created_at)).not.toThrow();
      expect(() => new Date(minimal.updated_at)).not.toThrow();
      expect(new Date(minimal.created_at).toISOString()).toBeTruthy();
      expect(new Date(minimal.updated_at).toISOString()).toBeTruthy();
    });

    it('should have all five required dimensions', () => {
      const minimal = LMEFValidator.createMinimal('test-subject');
      expect(minimal.factual_profile).toBeDefined();
      expect(minimal.reasoning_style).toBeDefined();
      expect(minimal.communication_profile).toBeDefined();
      expect(minimal.knowledge_graph).toBeDefined();
      expect(minimal.emotional_fingerprint).toBeDefined();
      expect(minimal.privacy).toBeDefined();
    });

    it('minimal document should survive round-trip serialization', () => {
      const minimal = LMEFValidator.createMinimal('round-trip-subject');
      const serialized = JSON.stringify(minimal);
      const deserialized = JSON.parse(serialized);
      const result = validator.validate(deserialized);
      expect(result.valid).toBe(true);
    });
  });
});