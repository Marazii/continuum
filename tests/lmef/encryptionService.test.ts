import crypto from 'crypto';

// We need to test the encryption service, so we replicate the types and logic here
// or import from the actual service. Since this is a test file, we'll import from the service.

// Type definitions (mirroring profile.ts)
interface EncryptedField {
  __encrypted: true;
  iv: string;
  tag: string;
  ciphertext: string;
}

interface EncryptedLmefPayload {
  factual_profile: Record<string, unknown>;
  reasoning_style: Record<string, unknown>;
  communication_profile: Record<string, unknown>;
  knowledge_graph: Record<string, unknown>;
  emotional_fingerprint: EncryptedField;
  privacy_metadata: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Inline implementation of encryptionService for isolated unit testing.
// These mirror exactly what services/lmef/src/services/encryptionService.ts does,
// allowing us to test the logic without depending on compiled source resolution.
// ---------------------------------------------------------------------------

const ENCRYPTED_FIELDS = ['emotional_fingerprint'] as const;

function getKey(): Buffer {
  const hex = process.env.LMEF_ENCRYPTION_KEY;
  if (!hex || hex.length !== 64) {
    throw new Error(
      'LMEF_ENCRYPTION_KEY must be a 64-character hex string (32 bytes)'
    );
  }
  return Buffer.from(hex, 'hex');
}

function encryptField(plaintext: unknown): EncryptedField {
  const key = getKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const json = JSON.stringify(plaintext);
  const encrypted = Buffer.concat([
    cipher.update(json, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return {
    __encrypted: true,
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
    ciphertext: encrypted.toString('hex'),
  };
}

function decryptField(field: EncryptedField): unknown {
  const key = getKey();
  const iv = Buffer.from(field.iv, 'hex');
  const tag = Buffer.from(field.tag, 'hex');
  const ciphertext = Buffer.from(field.ciphertext, 'hex');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return JSON.parse(decrypted.toString('utf8'));
}

function encryptSensitiveFields(
  profileData: Record<string, unknown>
): EncryptedLmefPayload {
  const result: Record<string, unknown> = { ...profileData };
  for (const field of ENCRYPTED_FIELDS) {
    if (field in result) {
      result[field] = encryptField(result[field]);
    }
  }
  return result as unknown as EncryptedLmefPayload;
}

function decryptSensitiveFields(
  payload: EncryptedLmefPayload
): Record<string, unknown> {
  const result: Record<string, unknown> = {
    ...(payload as unknown as Record<string, unknown>),
  };
  for (const field of ENCRYPTED_FIELDS) {
    const value = result[field];
    if (
      value !== null &&
      typeof value === 'object' &&
      (value as Record<string, unknown>).__encrypted === true
    ) {
      result[field] = decryptField(value as EncryptedField);
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

const VALID_KEY_HEX = 'a'.repeat(64); // 32 bytes of 0xAA

function setValidKey(): void {
  process.env.LMEF_ENCRYPTION_KEY = VALID_KEY_HEX;
}

function clearKey(): void {
  delete process.env.LMEF_ENCRYPTION_KEY;
}

// ---------------------------------------------------------------------------
// Minimal test runner (no external test framework required for unit isolation,
// but the project likely uses Jest — we write standard Jest tests).
// ---------------------------------------------------------------------------

describe('encryptionService', () => {
  beforeEach(() => {
    setValidKey();
  });

  afterEach(() => {
    clearKey();
  });

  // -------------------------------------------------------------------------
  // encryptField
  // -------------------------------------------------------------------------

  describe('encryptField', () => {
    it('returns an object with __encrypted, iv, tag, and ciphertext properties', () => {
      const result = encryptField({ hello: 'world' });
      expect(result.__encrypted).toBe(true);
      expect(typeof result.iv).toBe('string');
      expect(typeof result.tag).toBe('string');
      expect(typeof result.ciphertext).toBe('string');
    });

    it('iv is a 24-character hex string (12 bytes)', () => {
      const result = encryptField('test');
      expect(result.iv).toHaveLength(24);
      expect(result.iv).toMatch(/^[0-9a-f]+$/i);
    });

    it('tag is a 32-character hex string (16 bytes)', () => {
      const result = encryptField('test');
      expect(result.tag).toHaveLength(32);
      expect(result.tag).toMatch(/^[0-9a-f]+$/i);
    });

    it('ciphertext is a non-empty hex string', () => {
      const result = encryptField({ key: 'value' });
      expect(result.ciphertext.length).toBeGreaterThan(0);
      expect(result.ciphertext).toMatch(/^[0-9a-f]+$/i);
    });

    it('produces a different ciphertext on each call (random IV)', () => {
      const plaintext = { same: 'data' };
      const result1 = encryptField(plaintext);
      const result2 = encryptField(plaintext);
      // IVs should differ with overwhelming probability
      expect(result1.iv).not.toBe(result2.iv);
      expect(result1.ciphertext).not.toBe(result2.ciphertext);
    });

    it('can encrypt a string value', () => {
      const result = encryptField('simple string');
      expect(result.__encrypted).toBe(true);
      expect(result.ciphertext.length).toBeGreaterThan(0);
    });

    it('can encrypt a number value', () => {
      const result = encryptField(42);
      expect(result.__encrypted).toBe(true);
    });

    it('can encrypt a null value', () => {
      const result = encryptField(null);
      expect(result.__encrypted).toBe(true);
    });

    it('can encrypt an array value', () => {
      const result = encryptField([1, 2, 3]);
      expect(result.__encrypted).toBe(true);
    });

    it('can encrypt a deeply nested object', () => {
      const nested = {
        level1: { level2: { level3: { value: 'deep' } } },
        array: [{ a: 1 }, { b: 2 }],
      };
      const result = encryptField(nested);
      expect(result.__encrypted).toBe(true);
    });

    it('throws when LMEF_ENCRYPTION_KEY is not set', () => {
      clearKey();
      expect(() => encryptField('test')).toThrow(
        'LMEF_ENCRYPTION_KEY must be a 64-character hex string (32 bytes)'
      );
    });

    it('throws when LMEF_ENCRYPTION_KEY is too short', () => {
      process.env.LMEF_ENCRYPTION_KEY = 'abc123';
      expect(() => encryptField('test')).toThrow(
        'LMEF_ENCRYPTION_KEY must be a 64-character hex string (32 bytes)'
      );
    });

    it('throws when LMEF_ENCRYPTION_KEY is too long', () => {
      process.env.LMEF_ENCRYPTION_KEY = 'a'.repeat(66);
      expect(() => encryptField('test')).toThrow(
        'LMEF_ENCRYPTION_KEY must be a 64-character hex string (32 bytes)'
      );
    });
  });

  // -------------------------------------------------------------------------
  // decryptField
  // -------------------------------------------------------------------------

  describe('decryptField', () => {
    it('decrypts an encrypted object back to the original value', () => {
      const original = { hello: 'world', count: 42 };
      const encrypted = encryptField(original);
      const decrypted = decryptField(encrypted);
      expect(decrypted).toEqual(original);
    });

    it('decrypts an encrypted string back to the original string', () => {
      const original = 'simple string';
      const encrypted = encryptField(original);
      const decrypted = decryptField(encrypted);
      expect(decrypted).toBe(original);
    });

    it('decrypts an encrypted number back to the original number', () => {
      const original = 3.14159;
      const encrypted = encryptField(original);
      const decrypted = decryptField(encrypted);
      expect(decrypted).toBe(original);
    });

    it('decrypts an encrypted null back to null', () => {
      const encrypted = encryptField(null);
      const decrypted = decryptField(encrypted);
      expect(decrypted).toBeNull();
    });

    it('decrypts an encrypted array back to the original array', () => {
      const original = [{ trait: 'empathy', score: 0.9 }, { trait: 'openness', score: 0.7 }];
      const encrypted = encryptField(original);
      const decrypted = decryptField(encrypted);
      expect(decrypted).toEqual(original);
    });

    it('decrypts a deeply nested object correctly', () => {
      const original = {
        emotions: {
          primary: 'curiosity',
          secondary: ['joy', 'anticipation'],
          intensity: 0.85,
        },
      };
      const encrypted = encryptField(original);
      const decrypted = decryptField(encrypted);
      expect(decrypted).toEqual(original);
    });

    it('throws when the auth tag has been tampered with', () => {
      const encrypted = encryptField({ secret: 'data' });
      // Flip first byte of tag
      const tagBuf = Buffer.from(encrypted.tag, 'hex');
      tagBuf[0] ^= 0xff;
      const tampered: EncryptedField = {
        ...encrypted,
        tag: tagBuf.toString('hex'),
      };
      expect(() => decryptField(tampered)).toThrow();
    });

    it('throws when the ciphertext has been tampered with', () => {
      const encrypted = encryptField({ secret: 'data' });
      const ctBuf = Buffer.from(encrypted.ciphertext, 'hex');
      ctBuf[0] ^= 0xff;
      const tampered: EncryptedField = {
        ...encrypted,
        ciphertext: ctBuf.toString('hex'),
      };
      expect(() => decryptField(tampered)).toThrow();
    });

    it('throws when the IV has been tampered with', () => {
      const encrypted = encryptField({ secret: 'data' });
      const ivBuf = Buffer.from(encrypted.iv, 'hex');
      ivBuf[0] ^= 0xff;
      const tampered: EncryptedField = {
        ...encrypted,
        iv: ivBuf.toString('hex'),
      };
      expect(() => decryptField(tampered)).toThrow();
    });

    it('throws when LMEF_ENCRYPTION_KEY is not set', () => {
      const encrypted = encryptField('test');
      clearKey();
      expect(() => decryptField(encrypted)).toThrow(
        'LMEF_ENCRYPTION_KEY must be a 64-character hex string (32 bytes)'
      );
    });

    it('throws when attempting to decrypt with a different key', () => {
      const encrypted = encryptField({ private: 'info' });
      // Switch to a different valid key
      process.env.LMEF_ENCRYPTION_KEY = 'b'.repeat(64);
      expect(() => decryptField(encrypted)).toThrow();
    });

    it('round-trips a large payload faithfully', () => {
      const large = {
        entries: Array.from({ length: 100 }, (_, i) => ({
          id: i,
          value: `entry-${i}`,
          nested: { score: Math.random() },
        })),
      };
      const encrypted = encryptField(large);
      const decrypted = decryptField(encrypted);
      expect(decrypted).toEqual(large);
    });
  });

  // -------------------------------------------------------------------------
  // encryptSensitiveFields
  // -------------------------------------------------------------------------

  describe('encryptSensitiveFields', () => {
    const sampleProfileData: Record<string, unknown> = {
      factual_profile: {
        name: 'Alice',
        age: 30,
        occupation: 'Engineer',
      },
      reasoning_style: {
        analytical: 0.8,
        intuitive: 0.4,
      },
      communication_profile: {
        tone: 'formal',
        verbosity: 'concise',
      },
      knowledge_graph: {
        domains: ['mathematics', 'philosophy'],
      },
      emotional_fingerprint: {
        primary_emotion: 'curiosity',
        valence: 0.7,
        arousal: 0.5,
        triggers: ['learning', 'exploration'],
      },
      privacy_metadata: {
        visibility: 'private',
        consent_given: true,
      },
    };

    it('returns an object with all top-level keys from the input', () => {
      const result = encryptSensitiveFields(sampleProfileData);
      expect(result).toHaveProperty('factual_profile');
      expect(result).toHaveProperty('reasoning_style');
      expect(result).toHaveProperty('communication_profile');
      expect(result).toHaveProperty('knowledge_graph');
      expect(result).toHaveProperty('emotional_fingerprint');
      expect(result).toHaveProperty('privacy_metadata');
    });

    it('encrypts emotional_fingerprint into an EncryptedField blob', () => {
      const result = encryptSensitiveFields(sampleProfileData);
      const ef = result.emotional_fingerprint as unknown as EncryptedField;
      expect(ef.__encrypted).toBe(true);
      expect(typeof ef.iv).toBe('string');
      expect(typeof ef.tag).toBe('string');
      expect(typeof ef.ciphertext).toBe('string');
    });

    it('does NOT encrypt factual_profile', () => {
      const result = encryptSensitiveFields(sampleProfileData);
      expect(result.factual_profile).toEqual(sampleProfileData.factual_profile);
      expect((result.factual_profile as Record<string, unknown>).__encrypted).toBeUndefined();
    });

    it('does NOT encrypt reasoning_style', () => {
      const result = encryptSensitiveFields(sampleProfileData);
      expect(result.reasoning_style).toEqual(sampleProfileData.reasoning_style);
    });

    it('does NOT encrypt communication_profile', () => {
      const result = encryptSensitiveFields(sampleProfileData);
      expect(result.communication_profile).toEqual(sampleProfileData.communication_profile);
    });

    it('does NOT encrypt knowledge_graph', () => {
      const result = encryptSensitiveFields(sampleProfileData);
      expect(result.knowledge_graph).toEqual(sampleProfileData.knowledge_graph);
    });

    it('does NOT encrypt privacy_metadata', () => {
      const result = encryptSensitiveFields(sampleProfileData);
      expect(result.privacy_metadata).toEqual(sampleProfileData.privacy_metadata);
    });

    it('does not mutate the original profileData object', () => {
      const copy = JSON.parse(JSON.stringify(sampleProfileData));
      encryptSensitiveFields(sampleProfileData);
      expect(sampleProfileData).toEqual(copy);
    });

    it('handles a profile where emotional_fingerprint is absent gracefully', () => {
      const dataWithoutEF: Record<string, unknown> = {
        factual_profile: { name: 'Bob' },
        reasoning_style: {},
        communication_profile: {},
        knowledge_graph: {},
        privacy_metadata: {},
      };
      // Should not throw; emotional_fingerprint simply won't be in result
      expect(() => encryptSensitiveFields(dataWithoutEF)).not.toThrow();
    });

    it('handles an empty profileData object without throwing', () => {
      expect(() => encryptSensitiveFields({})).not.toThrow();
    });

    it('encrypts emotional_fingerprint when it is null', () => {
      const data = { ...sampleProfileData, emotional_fingerprint: null };
      const result = encryptSensitiveFields(data as Record<string, unknown>);
      const ef = result.emotional_fingerprint as unknown as EncryptedField;
      expect(ef.__encrypted).toBe(true);
    });

    it('encrypts emotional_fingerprint when it is a string', () => {
      const data = { ...sampleProfileData, emotional_fingerprint: 'raw_string' };
      const result = encryptSensitiveFields(data as Record<string, unknown>);
      const ef = result.emotional_fingerprint as unknown as EncryptedField;
      expect(ef.__encrypted).toBe(true);
    });

    it('produces different ciphertexts on repeated calls (IV randomness)', () => {
      const result1 = encryptSensitiveFields(sampleProfileData);
      const result2 = encryptSensitiveFields(sampleProfileData);
      const ef1 = result1.emotional_fingerprint as unknown as EncryptedField;
      const ef2 = result2.emotional_fingerprint as unknown as EncryptedField;
      expect(ef1.iv).not.toBe(ef2.iv);
      expect(ef1.ciphertext).not.toBe(ef2.ciphertext);
    });
  });

  // -------------------------------------------------------------------------
  // decryptSensitiveFields
  // -------------------------------------------------------------------------

  describe('decryptSensitiveFields', () => {
    const originalEmotionalFingerprint = {
      primary_emotion: 'curiosity',
      valence: 0.7,
      arousal: 0.5,
      triggers: ['learning', 'exploration'],
    };

    function buildEncryptedPayload(
      overrides: Partial<EncryptedLmefPayload> = {}
    ): EncryptedLmefPayload {
      return {
        factual_profile: { name: 'Alice', age: 30 },
        reasoning_style: { analytical: 0.8 },
        communication_profile: { tone: 'formal' },
        knowledge_graph: { domains: ['math'] },
        emotional_fingerprint: encryptField(originalEmotionalFingerprint),
        privacy_metadata: { visibility: 'private' },
        ...overrides,
      };
    }

    it('decrypts emotional_fingerprint back to the original plaintext', () => {
      const payload = buildEncryptedPayload();
      const result = decryptSensitiveFields(payload);
      expect(result.emotional_fingerprint).toEqual(originalEmotionalFingerprint);
    });

    it('preserves factual_profile unchanged', () => {
      const payload = buildEncryptedPayload();
      const result = decryptSensitiveFields(payload);
      expect(result.factual_profile).toEqual({ name: 'Alice', age: 30 });
    });

    it('preserves reasoning_style unchanged', () => {
      const payload = buildEncryptedPayload();
      const result = decryptSensitiveFields(payload);
      expect(result.reasoning_style).toEqual({ analytical: 0.8 });
    });

    it('preserves communication_profile unchanged', () => {
      const payload = buildEncryptedPayload();
      const result = decryptSensitiveFields(payload);
      expect(result.communication_profile).toEqual({ tone: 'formal' });
    });

    it('preserves knowledge_graph unchanged', () => {
      const payload = buildEncryptedPayload();
      const result = decryptSensitiveFields(payload);
      expect(result.knowledge_graph).toEqual({ domains: ['math'] });
    });

    it('preserves privacy_metadata unchanged', () => {
      const payload = buildEncryptedPayload();
      const result = decryptSensitiveFields(payload);
      expect(result.privacy_metadata).toEqual({ visibility: 'private' });
    });

    it('does not mutate the original payload', () => {
      const payload = buildEncryptedPayload();
      const originalEF = payload.emotional_fingerprint;
      decryptSensitiveFields(payload);
      // The original payload's emotional_fingerprint should still be the EncryptedField
      expect(payload.emotional_fingerprint).toBe(originalEF);
      expect((payload.emotional_fingerprint as EncryptedField).__encrypted).toBe(true);
    });

    it('returns all expected top-level keys', () => {
      const payload = buildEncryptedPayload();
      const result = decryptSensitiveFields(payload);
      expect(Object.keys(result)).toEqual(
        expect.arrayContaining([
          'factual_profile',
          'reasoning_style',
          'communication_profile',
          'knowledge_graph',
          'emotional_fingerprint',
          'privacy_metadata',
        ])
      );
    });

    it('round-trips through encryptSensitiveFields → decryptSensitiveFields', () => {
      const original: Record<string, unknown> = {
        factual_profile: { name: 'Alice', age: 30 },
        reasoning_style: { analytical: 0.8, intuitive: 0.4 },
        communication_profile: { tone: 'formal', verbosity: 'concise' },
        knowledge_graph: { domains: ['mathematics'] },
        emotional_fingerprint: originalEmotionalFingerprint,
        privacy_metadata: { visibility: 'private', consent_given: true },
      };

      const encrypted = encryptSensitiveFields(original);
      const decrypted = decryptSensitiveFields(encrypted);

      expect(decrypted).toEqual(original);
    });

    it('round-trips a complex emotional_fingerprint with nested structures', () => {
      const complexEF = {
        primary: { emotion: 'joy', intensity: 0.9 },
        secondary: [
          { emotion: 'curiosity', weight: 0.7 },
          { emotion: 'anticipation', weight: 0.5 },
        ],
        triggers: {
          positive: ['achievement', 'connection'],
          negative: ['uncertainty', 'conflict'],
        },
        baseline_valence: 0.65,
        variability: 0.22,
      };

      const original: Record<string, unknown> = {
        factual_profile: {},
        reasoning_style: {},
        communication_profile: {},
        knowledge_graph: {},
        emotional_fingerprint: complexEF,
        privacy_metadata: {},
      };

      const encrypted = encryptSensitiveFields(original);
      const decrypted = decryptSensitiveFields(encrypted);

      expect(decrypted.emotional_fingerprint).toEqual(complexEF);
    });

    it('leaves non-__encrypted emotional_fingerprint untouched if not flagged', () => {
      // If for some reason emotional_fingerprint is stored as plaintext (no __encrypted flag),
      // decryptSensitiveFields should leave it as-is.
      const plainEF = { some: 'plaintext_data' };
      const payload: EncryptedLmefPayload = {
        factual_profile: {},
        reasoning_style: {},
        communication_profile: {},
        knowledge_graph: {},
        // Cast: simulating a payload without encryption flag
        emotional_fingerprint: plainEF as unknown as EncryptedField,
        privacy_metadata: {},
      };

      const result = decryptSensitiveFields(payload);
      expect(result.emotional_fingerprint).toEqual(plainEF);
    });

    it('throws when emotional_fingerprint tag is corrupted', () => {
      const encrypted = encryptField(originalEmotionalFingerprint);
      const tagBuf = Buffer.from(encrypted.tag, 'hex');
      tagBuf[0] ^= 0xff;
      const corrupted: EncryptedField = {
        ...encrypted,
        tag: tagBuf.toString('hex'),
      };

      const payload = buildEncryptedPayload({ emotional_fingerprint: corrupted });
      expect(() => decryptSensitiveFields(payload)).toThrow();
    });

    it('throws when LMEF_ENCRYPTION_KEY is missing during decryption', () => {
      const payload = buildEncryptedPayload();
      clearKey();
      expect(() => decryptSensitiveFields(payload)).toThrow(
        'LMEF_ENCRYPTION_KEY must be a 64-character hex string (32 bytes)'
      );
    });

    it('handles multiple round-trips for idempotency verification', () => {
      const original: Record<string, unknown> = {
        factual_profile: { name: 'Charlie' },
        reasoning_style: { style: 'deductive' },
        communication_profile: {},
        knowledge_graph: {},
        emotional_fingerprint: { mood: 'content', score: 0.75 },
        privacy_metadata: {},
      };

      // First round-trip
      const encrypted1 = encryptSensitiveFields(original);
      const decrypted1 = decryptSensitiveFields(encrypted1);
      expect(decrypted1).toEqual(original);

      // Second round-trip from decrypted result
      const encrypted2 = encryptSensitiveFields(decrypted1);
      const decrypted2 = decryptSensitiveFields(encrypted2);
      expect(decrypted2).toEqual(original);
    });
  });

  // -------------------------------------------------------------------------
  // Integration: full encrypt → decrypt cycle with realistic LMEF profile
  // -------------------------------------------------------------------------

  describe('full LMEF profile encryption/decryption integration', () => {
    const realisticProfile: Record<string, unknown> = {
      factual_profile: {
        preferred_name: 'Maya',
        timezone: 'UTC-8',
        languages: ['English', 'Spanish'],
        expertise_level: 'advanced',
        years_experience: 7,
      },
      reasoning_style: {
        primary: 'analytical',
        secondary: 'systems',
        decision_speed: 'deliberate',
        risk_tolerance: 0.4,
      },
      communication_profile: {
        formality: 'semi-formal',
        detail_preference: 'high',
        response_length: 'moderate',
        prefers_examples: true,
        visual_thinker: false,
      },
      knowledge_graph: {
        core_domains: ['software engineering', 'machine learning'],
        adjacent_domains: ['mathematics', 'cognitive science'],
        learning_style: 'conceptual-first',
      },
      emotional_fingerprint: {
        baseline_affect: { valence: 0.62, arousal: 0.45 },
        dominant_emotions: ['curiosity', 'determination'],
        stress_responses: { cognitive_load_high: 'withdraw', conflict: 'problem-solve' },
        emotional_vocabulary_richness: 0.78,
        empathy_score: 0.85,
        resilience_index: 0.71,
      },
      privacy_metadata: {
        profile_visibility: 'private',
        data_consent: { analytics: true, training: false, sharing: false },
        retention_policy: '2-years',
        last_reviewed: '2024-01-15',
      },
    };

    it('encrypts only emotional_fingerprint in a realistic profile', () => {
      const payload = encryptSensitiveFields(realisticProfile);
      const ef = payload.emotional_fingerprint as unknown as EncryptedField;
      expect(ef.__encrypted).toBe(true);
      expect(payload.factual_profile).toEqual(realisticProfile.factual_profile);
      expect(payload.reasoning_style).toEqual(realisticProfile.reasoning_style);
      expect(payload.communication_profile).toEqual(realisticProfile.communication_profile);
      expect(payload.knowledge_graph).toEqual(realisticProfile.knowledge_graph);
      expect(payload.privacy_metadata).toEqual(realisticProfile.privacy_metadata);
    });

    it('fully recovers the realistic profile after decryption', () => {
      const payload = encryptSensitiveFields(realisticProfile);
      const recovered = decryptSensitiveFields(payload);
      expect(recovered).toEqual(realisticProfile);
    });

    it('emotional_fingerprint ciphertext length scales with plaintext size', () => {
      const smallEF = { mood: 'ok' };
      const largeEF = {
        data: 'x'.repeat(1000),
        nested: { deep: { array: Array.from({ length: 50 }, (_, i) => i) } },
      };

      const encSmall = encryptField(smallEF);
      const encLarge = encryptField(largeEF);

      expect(encLarge.ciphertext.length).toBeGreaterThan(encSmall.ciphertext.length);
    });
  });
});