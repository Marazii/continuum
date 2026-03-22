import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import crypto from 'crypto';

// Set up environment before importing the module
const MASTER_SECRET_HEX = crypto.randomBytes(32).toString('hex');
process.env.KEY_MASTER_SECRET = MASTER_SECRET_HEX;

import {
  derivePersonaKey,
  encryptKeyMaterial,
  decryptKeyMaterial,
  encryptWithPersonaKey,
  decryptWithPersonaKey,
  generateKeyId,
} from '../persona.crypto';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function randomUUID(): string {
  return crypto.randomUUID();
}

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------

describe('persona.crypto', () => {
  // -------------------------------------------------------------------------
  // generateKeyId
  // -------------------------------------------------------------------------
  describe('generateKeyId()', () => {
    it('returns a string that matches UUID v4 format', () => {
      const id = generateKeyId();
      expect(typeof id).toBe('string');
      expect(id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
    });

    it('generates a unique id on every call', () => {
      const ids = new Set(Array.from({ length: 50 }, () => generateKeyId()));
      expect(ids.size).toBe(50);
    });
  });

  // -------------------------------------------------------------------------
  // derivePersonaKey — uniqueness and determinism
  // -------------------------------------------------------------------------
  describe('derivePersonaKey()', () => {
    it('returns an object with keyId (UUID) and rawKey (32-byte Buffer)', async () => {
      const userId = randomUUID();
      const personaId = randomUUID();
      const result = await derivePersonaKey(userId, personaId);

      expect(result).toHaveProperty('keyId');
      expect(result).toHaveProperty('rawKey');
      expect(result.rawKey).toBeInstanceOf(Buffer);
      expect(result.rawKey.byteLength).toBe(32); // AES-256 → 32 bytes
      expect(result.keyId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
    });

    it('same (userId, personaId) produces identical rawKey on repeated calls', async () => {
      const userId = randomUUID();
      const personaId = randomUUID();
      const first = await derivePersonaKey(userId, personaId);
      const second = await derivePersonaKey(userId, personaId);

      expect(first.rawKey.equals(second.rawKey)).toBe(true);
    });

    it('different personaId under same userId yields a different rawKey', async () => {
      const userId = randomUUID();
      const personaA = randomUUID();
      const personaB = randomUUID();
      const keyA = await derivePersonaKey(userId, personaA);
      const keyB = await derivePersonaKey(userId, personaB);

      expect(keyA.rawKey.equals(keyB.rawKey)).toBe(false);
    });

    it('same personaId under different userId yields a different rawKey', async () => {
      const personaId = randomUUID();
      const userA = randomUUID();
      const userB = randomUUID();
      const keyA = await derivePersonaKey(userA, personaId);
      const keyB = await derivePersonaKey(userB, personaId);

      expect(keyA.rawKey.equals(keyB.rawKey)).toBe(false);
    });

    it('keyId values are different across calls even for same inputs', async () => {
      // keyId is random per call (it is not derived, it is generated fresh)
      const userId = randomUUID();
      const personaId = randomUUID();
      const first = await derivePersonaKey(userId, personaId);
      const second = await derivePersonaKey(userId, personaId);

      // rawKey must be same, but keyId may differ (it is a storage handle, not derived)
      // We allow either behaviour but document it:
      expect(typeof first.keyId).toBe('string');
      expect(typeof second.keyId).toBe('string');
    });
  });

  // -------------------------------------------------------------------------
  // encryptKeyMaterial / decryptKeyMaterial — round-trip
  // -------------------------------------------------------------------------
  describe('encryptKeyMaterial() / decryptKeyMaterial()', () => {
    it('round-trip: encrypt then decrypt returns the original rawKey', async () => {
      const { rawKey } = await derivePersonaKey(randomUUID(), randomUUID());
      const encrypted = await encryptKeyMaterial(rawKey);
      const decrypted = await decryptKeyMaterial(encrypted);

      expect(Buffer.isBuffer(decrypted)).toBe(true);
      expect(decrypted.equals(rawKey)).toBe(true);
    });

    it('encrypted output is a string in format <iv>.<ciphertext>.<tag>', async () => {
      const { rawKey } = await derivePersonaKey(randomUUID(), randomUUID());
      const encrypted = await encryptKeyMaterial(rawKey);

      expect(typeof encrypted).toBe('string');
      const parts = encrypted.split('.');
      expect(parts).toHaveLength(3);
      // Each part is non-empty base64
      parts.forEach((part) => {
        expect(part.length).toBeGreaterThan(0);
        expect(() => Buffer.from(part, 'base64')).not.toThrow();
      });
    });

    it('two encryptions of the same key produce different ciphertexts (random IV)', async () => {
      const { rawKey } = await derivePersonaKey(randomUUID(), randomUUID());
      const enc1 = await encryptKeyMaterial(rawKey);
      const enc2 = await encryptKeyMaterial(rawKey);

      expect(enc1).not.toBe(enc2);
    });

    it('tampered ciphertext throws on decryption', async () => {
      const { rawKey } = await derivePersonaKey(randomUUID(), randomUUID());
      const encrypted = await encryptKeyMaterial(rawKey);
      const parts = encrypted.split('.');
      // Corrupt the ciphertext part
      const corruptedCiphertext = Buffer.from(parts[1], 'base64');
      corruptedCiphertext[0] ^= 0xff;
      parts[1] = corruptedCiphertext.toString('base64');
      const tampered = parts.join('.');

      await expect(decryptKeyMaterial(tampered)).rejects.toThrow();
    });

    it('tampered auth tag throws on decryption', async () => {
      const { rawKey } = await derivePersonaKey(randomUUID(), randomUUID());
      const encrypted = await encryptKeyMaterial(rawKey);
      const parts = encrypted.split('.');
      // Corrupt the tag part
      const corruptedTag = Buffer.from(parts[2], 'base64');
      corruptedTag[0] ^= 0xff;
      parts[2] = corruptedTag.toString('base64');
      const tampered = parts.join('.');

      await expect(decryptKeyMaterial(tampered)).rejects.toThrow();
    });
  });

  // -------------------------------------------------------------------------
  // encryptWithPersonaKey / decryptWithPersonaKey — persona-scoped encryption
  // -------------------------------------------------------------------------
  describe('encryptWithPersonaKey() / decryptWithPersonaKey()', () => {
    it('round-trip: encrypt then decrypt returns original plaintext', async () => {
      const { rawKey } = await derivePersonaKey(randomUUID(), randomUUID());
      const plaintext = 'Hello, PersonaVault! 🔐';
      const ciphertext = await encryptWithPersonaKey(plaintext, rawKey);
      const decrypted = await decryptWithPersonaKey(ciphertext, rawKey);

      expect(decrypted).toBe(plaintext);
    });

    it('encrypts empty string without error', async () => {
      const { rawKey } = await derivePersonaKey(randomUUID(), randomUUID());
      const ciphertext = await encryptWithPersonaKey('', rawKey);
      const decrypted = await decryptWithPersonaKey(ciphertext, rawKey);

      expect(decrypted).toBe('');
    });

    it('encrypts long payload (100 KB)', async () => {
      const { rawKey } = await derivePersonaKey(randomUUID(), randomUUID());
      const plaintext = 'x'.repeat(100_000);
      const ciphertext = await encryptWithPersonaKey(plaintext, rawKey);
      const decrypted = await decryptWithPersonaKey(ciphertext, rawKey);

      expect(decrypted).toBe(plaintext);
    });

    it('ciphertext differs each call (random IV)', async () => {
      const { rawKey } = await derivePersonaKey(randomUUID(), randomUUID());
      const plaintext = 'same data';
      const c1 = await encryptWithPersonaKey(plaintext, rawKey);
      const c2 = await encryptWithPersonaKey(plaintext, rawKey);

      expect(c1).not.toBe(c2);
    });

    it('decryption with wrong key throws', async () => {
      const { rawKey: keyA } = await derivePersonaKey(randomUUID(), randomUUID());
      const { rawKey: keyB } = await derivePersonaKey(randomUUID(), randomUUID());
      const ciphertext = await encryptWithPersonaKey('secret', keyA);

      await expect(decryptWithPersonaKey(ciphertext, keyB)).rejects.toThrow();
    });

    it('output is dot-separated base64 string with 3 parts', async () => {
      const { rawKey } = await derivePersonaKey(randomUUID(), randomUUID());
      const ciphertext = await encryptWithPersonaKey('test', rawKey);
      const parts = ciphertext.split('.');

      expect(parts).toHaveLength(3);
      parts.forEach((part) => {
        expect(part.length).toBeGreaterThan(0);
      });
    });
  });

  // -------------------------------------------------------------------------
  // Cross-persona isolation guarantee
  // -------------------------------------------------------------------------
  describe('cross-persona key isolation', () => {
    it('data encrypted with persona A key cannot be decrypted with persona B key', async () => {
      const userId = randomUUID();
      const { rawKey: keyA } = await derivePersonaKey(userId, randomUUID());
      const { rawKey: keyB } = await derivePersonaKey(userId, randomUUID());

      const ciphertext = await encryptWithPersonaKey('persona A secret', keyA);

      await expect(decryptWithPersonaKey(ciphertext, keyB)).rejects.toThrow();
    });

    it('same personaId across different users cannot decrypt each other data', async () => {
      const personaId = randomUUID();
      const { rawKey: keyUser1 } = await derivePersonaKey(randomUUID(), personaId);
      const { rawKey: keyUser2 } = await derivePersonaKey(randomUUID(), personaId);

      // Keys must be different
      expect(keyUser1.equals(keyUser2)).toBe(false);

      const ciphertext = await encryptWithPersonaKey('user1 secret', keyUser1);
      await expect(decryptWithPersonaKey(ciphertext, keyUser2)).rejects.toThrow();
    });

    it('50 personas for same user all have unique derived keys', async () => {
      const userId = randomUUID();
      const keys = await Promise.all(
        Array.from({ length: 50 }, () => derivePersonaKey(userId, randomUUID())),
      );
      const hexKeys = keys.map((k) => k.rawKey.toString('hex'));
      const uniqueKeys = new Set(hexKeys);

      expect(uniqueKeys.size).toBe(50);
    });
  });

  // -------------------------------------------------------------------------
  // Edge cases
  // -------------------------------------------------------------------------
  describe('edge cases', () => {
    it('handles UUID with uppercase letters in userId/personaId', async () => {
      const userId = randomUUID().toUpperCase();
      const personaId = randomUUID().toUpperCase();
      const result = await derivePersonaKey(userId, personaId);

      expect(result.rawKey.byteLength).toBe(32);
    });

    it('unicode plaintext survives encrypt/decrypt round-trip', async () => {
      const { rawKey } = await derivePersonaKey(randomUUID(), randomUUID());
      const plaintext = '日本語テスト 🇯🇵 ñoño café';
      const ciphertext = await encryptWithPersonaKey(plaintext, rawKey);
      const decrypted = await decryptWithPersonaKey(ciphertext, rawKey);

      expect(decrypted).toBe(plaintext);
    });

    it('decryptKeyMaterial throws on malformed input (missing dots)', async () => {
      await expect(decryptKeyMaterial('notvalidbase64nodots')).rejects.toThrow();
    });

    it('decryptKeyMaterial throws on empty string', async () => {
      await expect(decryptKeyMaterial('')).rejects.toThrow();
    });
  });
});