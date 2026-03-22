import { describe, it, expect, beforeEach } from '@jest/globals';
import {
  encryptArchive,
  decryptArchive,
  LMEFArchiveError,
  ArchivePayload,
  ArchiveMetadata,
} from './lmef-archive';

// Minimal LMEFProfile shape for testing
const mockProfile = {
  id: 'test-profile-id-123',
  user_id: 'test-user-id-456',
  version: 1,
  factual_profile: { name: 'Jane Doe', occupation: 'Engineer' },
  reasoning_style: { type: 'analytical', confidence: 0.85 },
  communication_profile: { tone: 'formal', verbosity: 'moderate' },
  knowledge_graph: { domains: ['technology', 'science'] },
  emotional_fingerprint: { baseline_affect: 'neutral', variability: 0.3 },
  privacy_metadata: { data_sharing_consent: true, anonymized: false },
  created_at: '2024-01-01T00:00:00.000Z',
  updated_at: '2024-01-15T12:00:00.000Z',
};

const mockMetadata: ArchiveMetadata = {
  lmef_version: '1.0',
  exported_at: '2024-01-15T12:00:00.000Z',
  profile_id: 'test-profile-id-123',
  user_id: 'test-user-id-456',
  checksum: '',
};

const validPayload: ArchivePayload = {
  metadata: mockMetadata,
  profile: mockProfile as any,
};

const validPassphrase = 'correct-horse-battery-staple';

describe('lmef-archive crypto utilities', () => {
  // -----------------------------------------------------------------------
  // Test 1: Round-trip — encryptArchive then decryptArchive with correct passphrase
  // -----------------------------------------------------------------------
  describe('round-trip encryption/decryption', () => {
    it('returns the original payload when decrypting with the correct passphrase', () => {
      const archiveBuffer = encryptArchive(validPayload, validPassphrase);
      const decryptedPayload = decryptArchive(archiveBuffer, validPassphrase);

      // Profile fields should match
      expect(decryptedPayload.profile.id).toBe(mockProfile.id);
      expect(decryptedPayload.profile.user_id).toBe(mockProfile.user_id);
      expect(decryptedPayload.profile.version).toBe(mockProfile.version);
      expect(decryptedPayload.profile.factual_profile).toEqual(mockProfile.factual_profile);
      expect(decryptedPayload.profile.reasoning_style).toEqual(mockProfile.reasoning_style);
      expect(decryptedPayload.profile.communication_profile).toEqual(mockProfile.communication_profile);
      expect(decryptedPayload.profile.knowledge_graph).toEqual(mockProfile.knowledge_graph);
      expect(decryptedPayload.profile.emotional_fingerprint).toEqual(mockProfile.emotional_fingerprint);
      expect(decryptedPayload.profile.privacy_metadata).toEqual(mockProfile.privacy_metadata);
      expect(decryptedPayload.profile.created_at).toBe(mockProfile.created_at);
      expect(decryptedPayload.profile.updated_at).toBe(mockProfile.updated_at);

      // Metadata fields should match
      expect(decryptedPayload.metadata.lmef_version).toBe('1.0');
      expect(decryptedPayload.metadata.profile_id).toBe(mockMetadata.profile_id);
      expect(decryptedPayload.metadata.user_id).toBe(mockMetadata.user_id);
      expect(decryptedPayload.metadata.exported_at).toBe(mockMetadata.exported_at);
    });

    it('preserves nested object structures through round-trip', () => {
      const complexPayload: ArchivePayload = {
        metadata: { ...mockMetadata },
        profile: {
          ...mockProfile,
          knowledge_graph: {
            nodes: [{ id: 1, label: 'AI' }, { id: 2, label: 'ML' }],
            edges: [{ from: 1, to: 2, weight: 0.9 }],
            metadata: { depth: 3, sparse: true },
          },
          factual_profile: {
            nested: { deeply: { value: 42, array: [1, 2, 3] } },
          },
        } as any,
      };

      const archiveBuffer = encryptArchive(complexPayload, validPassphrase);
      const decryptedPayload = decryptArchive(archiveBuffer, validPassphrase);

      expect(decryptedPayload.profile.knowledge_graph).toEqual(complexPayload.profile.knowledge_graph);
      expect(decryptedPayload.profile.factual_profile).toEqual(complexPayload.profile.factual_profile);
    });

    it('stores a non-empty checksum in decrypted metadata', () => {
      const archiveBuffer = encryptArchive(validPayload, validPassphrase);
      const decryptedPayload = decryptArchive(archiveBuffer, validPassphrase);

      // checksum should have been populated by encryptArchive
      expect(decryptedPayload.metadata.checksum).toBeTruthy();
      expect(typeof decryptedPayload.metadata.checksum).toBe('string');
      // SHA-256 hex is 64 characters
      expect(decryptedPayload.metadata.checksum).toHaveLength(64);
      // Should be valid hex
      expect(decryptedPayload.metadata.checksum).toMatch(/^[0-9a-f]{64}$/);
    });
  });

  // -----------------------------------------------------------------------
  // Test 2: Wrong passphrase → LMEFArchiveError with code 'BAD_TAG'
  // -----------------------------------------------------------------------
  describe('wrong passphrase handling', () => {
    it('throws LMEFArchiveError with code BAD_TAG when passphrase is incorrect', () => {
      const archiveBuffer = encryptArchive(validPayload, validPassphrase);

      expect(() => {
        decryptArchive(archiveBuffer, 'wrong-passphrase-here');
      }).toThrow(LMEFArchiveError);

      try {
        decryptArchive(archiveBuffer, 'wrong-passphrase-here');
      } catch (err) {
        expect(err).toBeInstanceOf(LMEFArchiveError);
        expect((err as LMEFArchiveError).code).toBe('BAD_TAG');
        expect((err as LMEFArchiveError).message).toMatch(/authentication failed/i);
      }
    });

    it('throws LMEFArchiveError with code BAD_TAG for a passphrase that differs by one character', () => {
      const archiveBuffer = encryptArchive(validPayload, validPassphrase);
      const almostCorrect = validPassphrase.slice(0, -1) + 'X';

      expect(() => {
        decryptArchive(archiveBuffer, almostCorrect);
      }).toThrow(LMEFArchiveError);

      try {
        decryptArchive(archiveBuffer, almostCorrect);
      } catch (err) {
        expect((err as LMEFArchiveError).code).toBe('BAD_TAG');
      }
    });

    it('throws LMEFArchiveError with code BAD_TAG for an empty passphrase', () => {
      const archiveBuffer = encryptArchive(validPayload, validPassphrase);

      expect(() => {
        decryptArchive(archiveBuffer, '');
      }).toThrow(LMEFArchiveError);

      try {
        decryptArchive(archiveBuffer, '');
      } catch (err) {
        expect((err as LMEFArchiveError).code).toBe('BAD_TAG');
      }
    });
  });

  // -----------------------------------------------------------------------
  // Test 3: Truncated buffer → LMEFArchiveError
  // -----------------------------------------------------------------------
  describe('truncated buffer handling', () => {
    it('throws LMEFArchiveError when buffer is completely empty', () => {
      const emptyBuffer = Buffer.alloc(0);

      expect(() => {
        decryptArchive(emptyBuffer, validPassphrase);
      }).toThrow(LMEFArchiveError);
    });

    it('throws LMEFArchiveError when buffer is too short to contain headers', () => {
      // Header is 4 (magic) + 2 (version) + 1 (kdf) + 32 (salt) + 12 (iv) + 4 (payload length) = 55 bytes minimum before ciphertext+tag
      const shortBuffer = Buffer.alloc(10, 0x00);

      expect(() => {
        decryptArchive(shortBuffer, validPassphrase);
      }).toThrow(LMEFArchiveError);
    });

    it('throws LMEFArchiveError when buffer is truncated mid-ciphertext', () => {
      const archiveBuffer = encryptArchive(validPayload, validPassphrase);
      // Keep just the first 40 bytes (magic + partial header)
      const truncated = archiveBuffer.slice(0, 40);

      expect(() => {
        decryptArchive(truncated, validPassphrase);
      }).toThrow(LMEFArchiveError);
    });

    it('throws LMEFArchiveError when ciphertext is truncated (removes last 20 bytes)', () => {
      const archiveBuffer = encryptArchive(validPayload, validPassphrase);
      // Remove the auth tag and some ciphertext from the end
      const truncated = archiveBuffer.slice(0, archiveBuffer.length - 20);

      expect(() => {
        decryptArchive(truncated, validPassphrase);
      }).toThrow(LMEFArchiveError);
    });

    it('throws LMEFArchiveError for a single byte buffer', () => {
      const tinyBuffer = Buffer.from([0x4c]);

      expect(() => {
        decryptArchive(tinyBuffer, validPassphrase);
      }).toThrow(LMEFArchiveError);
    });
  });

  // -----------------------------------------------------------------------
  // Test 4: Corrupted magic bytes → LMEFArchiveError with code 'BAD_MAGIC'
  // -----------------------------------------------------------------------
  describe('corrupted magic bytes', () => {
    it('throws LMEFArchiveError with code BAD_MAGIC when magic bytes are zeroed out', () => {
      const archiveBuffer = encryptArchive(validPayload, validPassphrase);
      const corrupted = Buffer.from(archiveBuffer);
      // Zero out magic bytes
      corrupted[0] = 0x00;
      corrupted[1] = 0x00;
      corrupted[2] = 0x00;
      corrupted[3] = 0x00;

      expect(() => {
        decryptArchive(corrupted, validPassphrase);
      }).toThrow(LMEFArchiveError);

      try {
        decryptArchive(corrupted, validPassphrase);
      } catch (err) {
        expect(err).toBeInstanceOf(LMEFArchiveError);
        expect((err as LMEFArchiveError).code).toBe('BAD_MAGIC');
        expect((err as LMEFArchiveError).message).toMatch(/magic/i);
      }
    });

    it('throws LMEFArchiveError with code BAD_MAGIC when only first magic byte is changed', () => {
      const archiveBuffer = encryptArchive(validPayload, validPassphrase);
      const corrupted = Buffer.from(archiveBuffer);
      corrupted[0] = 0xFF;

      expect(() => {
        decryptArchive(corrupted, validPassphrase);
      }).toThrow(LMEFArchiveError);

      try {
        decryptArchive(corrupted, validPassphrase);
      } catch (err) {
        expect((err as LMEFArchiveError).code).toBe('BAD_MAGIC');
      }
    });

    it('throws LMEFArchiveError with code BAD_MAGIC for completely random bytes', () => {
      // Create a buffer that looks nothing like an LMEF archive
      const randomBuffer = Buffer.from('this is not a valid archive at all, just garbage data here', 'utf8');

      expect(() => {
        decryptArchive(randomBuffer, validPassphrase);
      }).toThrow(LMEFArchiveError);

      try {
        decryptArchive(randomBuffer, validPassphrase);
      } catch (err) {
        expect((err as LMEFArchiveError).code).toBe('BAD_MAGIC');
      }
    });

    it('throws LMEFArchiveError with code BAD_MAGIC when buffer starts with "JSON" bytes instead', () => {
      const archiveBuffer = encryptArchive(validPayload, validPassphrase);
      const corrupted = Buffer.from(archiveBuffer);
      // Write "JSON" instead of "LMEF"
      corrupted.write('JSON', 0, 'ascii');

      expect(() => {
        decryptArchive(corrupted, validPassphrase);
      }).toThrow(LMEFArchiveError);

      try {
        decryptArchive(corrupted, validPassphrase);
      } catch (err) {
        expect((err as LMEFArchiveError).code).toBe('BAD_MAGIC');
      }
    });
  });

  // -----------------------------------------------------------------------
  // Test 5: Archive buffer starts with correct magic bytes 0x4C 0x4D 0x45 0x46
  // -----------------------------------------------------------------------
  describe('buffer format validation — magic bytes', () => {
    it('archive buffer starts with bytes 0x4C 0x4D 0x45 0x46 ("LMEF")', () => {
      const archiveBuffer = encryptArchive(validPayload, validPassphrase);

      expect(archiveBuffer[0]).toBe(0x4c); // 'L'
      expect(archiveBuffer[1]).toBe(0x4d); // 'M'
      expect(archiveBuffer[2]).toBe(0x45); // 'E'
      expect(archiveBuffer[3]).toBe(0x46); // 'F'
    });

    it('magic bytes spell "LMEF" in ASCII', () => {
      const archiveBuffer = encryptArchive(validPayload, validPassphrase);
      const magic = archiveBuffer.slice(0, 4).toString('ascii');

      expect(magic).toBe('LMEF');
    });
  });

  // -----------------------------------------------------------------------
  // Test 6: Archive buffer length is reasonable (< 10 KB for a typical ~2 KB profile)
  // -----------------------------------------------------------------------
  describe('buffer format validation — size', () => {
    it('archive buffer length is less than 10 KB for a typical profile', () => {
      const archiveBuffer = encryptArchive(validPayload, validPassphrase);

      // 10 KB = 10 * 1024 = 10240 bytes
      expect(archiveBuffer.length).toBeLessThan(10 * 1024);
    });

    it('archive buffer length is greater than the minimum header size', () => {
      const archiveBuffer = encryptArchive(validPayload, validPassphrase);

      // Header alone is 55 bytes + at least 1 byte ciphertext + 16 bytes GCM tag = 72 bytes
      const MIN_ARCHIVE_SIZE = 4 + 2 + 1 + 32 + 12 + 4 + 1 + 16; // 72 bytes
      expect(archiveBuffer.length).toBeGreaterThan(MIN_ARCHIVE_SIZE);
    });

    it('format version field is 1 (uint16 LE at offset 4)', () => {
      const archiveBuffer = encryptArchive(validPayload, validPassphrase);
      const formatVersion = archiveBuffer.readUInt16LE(4);

      expect(formatVersion).toBe(1);
    });

    it('KDF byte is 0x01 (scrypt) at offset 6', () => {
      const archiveBuffer = encryptArchive(validPayload, validPassphrase);
      const kdfByte = archiveBuffer[6];

      expect(kdfByte).toBe(0x01);
    });

    it('payload length field (uint32 LE at offset 55) matches actual ciphertext length', () => {
      const archiveBuffer = encryptArchive(validPayload, validPassphrase);

      // Offsets: magic(4) + version(2) + kdf(1) + salt(32) + iv(12) = 51
      // Then payload length uint32 at offset 51
      const HEADER_END = 4 + 2 + 1 + 32 + 12; // = 51
      const payloadLength = archiveBuffer.readUInt32LE(HEADER_END);

      // Total buffer = HEADER_END + 4 (length field) + payloadLength + 16 (GCM tag)
      const expectedTotalLength = HEADER_END + 4 + payloadLength + 16;
      expect(archiveBuffer.length).toBe(expectedTotalLength);
    });

    it('archive size scales reasonably with payload size', () => {
      const smallPayload: ArchivePayload = {
        metadata: { ...mockMetadata },
        profile: {
          ...mockProfile,
          factual_profile: {},
          knowledge_graph: {},
        } as any,
      };

      const largePayload: ArchivePayload = {
        metadata: { ...mockMetadata },
        profile: {
          ...mockProfile,
          knowledge_graph: {
            nodes: Array.from({ length: 100 }, (_, i) => ({
              id: i,
              label: `node_${i}`,
              properties: { weight: Math.random(), active: true },
            })),
          },
        } as any,
      };

      const smallBuffer = encryptArchive(smallPayload, validPassphrase);
      const largeBuffer = encryptArchive(largePayload, validPassphrase);

      // Large payload should produce a larger archive
      expect(largeBuffer.length).toBeGreaterThan(smallBuffer.length);
      // But still under 10 KB
      expect(largeBuffer.length).toBeLessThan(10 * 1024);
    });
  });

  // -----------------------------------------------------------------------
  // Test 7: Two calls with same payload+passphrase produce different ciphertexts (random IV/salt)
  // -----------------------------------------------------------------------
  describe('randomness — different ciphertexts for identical inputs', () => {
    it('produces different buffers on two calls with same payload and passphrase', () => {
      const buffer1 = encryptArchive(validPayload, validPassphrase);
      const buffer2 = encryptArchive(validPayload, validPassphrase);

      // Buffers should not be identical (random IV + salt)
      expect(buffer1.equals(buffer2)).toBe(false);
    });

    it('salts (bytes 7-38) differ between two encryptions', () => {
      const SALT_OFFSET = 7; // magic(4) + version(2) + kdf(1) = 7
      const SALT_LENGTH = 32;

      const buffer1 = encryptArchive(validPayload, validPassphrase);
      const buffer2 = encryptArchive(validPayload, validPassphrase);

      const salt1 = buffer1.slice(SALT_OFFSET, SALT_OFFSET + SALT_LENGTH);
      const salt2 = buffer2.slice(SALT_OFFSET, SALT_OFFSET + SALT_LENGTH);

      expect(salt1.equals(salt2)).toBe(false);
    });

    it('IVs (bytes 39-50) differ between two encryptions', () => {
      // Offsets: magic(4) + version(2) + kdf(1) + salt(32) = 39
      const IV_OFFSET = 4 + 2 + 1 + 32; // = 39
      const IV_LENGTH = 12;

      const buffer1 = encryptArchive(validPayload, validPassphrase);
      const buffer2 = encryptArchive(validPayload, validPassphrase);

      const iv1 = buffer1.slice(IV_OFFSET, IV_OFFSET + IV_LENGTH);
      const iv2 = buffer2.slice(IV_OFFSET, IV_OFFSET + IV_LENGTH);

      expect(iv1.equals(iv2)).toBe(false);
    });

    it('both differently-encrypted archives decrypt successfully to the same payload', () => {
      const buffer1 = encryptArchive(validPayload, validPassphrase);
      const buffer2 = encryptArchive(validPayload, validPassphrase);

      const decrypted1 = decryptArchive(buffer1, validPassphrase);
      const decrypted2 = decryptArchive(buffer2, validPassphrase);

      expect(decrypted1.profile.id).toBe(decrypted2.profile.id);
      expect(decrypted1.profile.user_id).toBe(decrypted2.profile.user_id);
      expect(decrypted1.metadata.profile_id).toBe(decrypted2.metadata.profile_id);
    });
  });

  // -----------------------------------------------------------------------
  // Additional: LMEFArchiveError class properties
  // -----------------------------------------------------------------------
  describe('LMEFArchiveError class', () => {
    it('is an instance of Error', () => {
      const err = new LMEFArchiveError('test error', 'BAD_MAGIC');
      expect(err).toBeInstanceOf(Error);
      expect(err).toBeInstanceOf(LMEFArchiveError);
    });

    it('has a code property matching the provided code', () => {
      const codes: Array<'BAD_MAGIC' | 'BAD_VERSION' | 'BAD_TAG' | 'BAD_PAYLOAD'> = [
        'BAD_MAGIC',
        'BAD_VERSION',
        'BAD_TAG',
        'BAD_PAYLOAD',
      ];

      for (const code of codes) {
        const err = new LMEFArchiveError(`error for ${code}`, code);
        expect(err.code).toBe(code);
        expect(err.message).toBe(`error for ${code}`);
      }
    });

    it('has a name property of "LMEFArchiveError"', () => {
      const err = new LMEFArchiveError('test', 'BAD_TAG');
      expect(err.name).toBe('LMEFArchiveError');
    });
  });

  // -----------------------------------------------------------------------
  // Additional: BAD_VERSION error
  // -----------------------------------------------------------------------
  describe('unsupported version handling', () => {
    it('throws LMEFArchiveError with code BAD_VERSION for version 0', () => {
      const archiveBuffer = encryptArchive(validPayload, validPassphrase);
      const corrupted = Buffer.from(archiveBuffer);
      // Override version to 0 at offset 4 (uint16 LE)
      corrupted.writeUInt16LE(0, 4);

      expect(() => {
        decryptArchive(corrupted, validPassphrase);
      }).toThrow(LMEFArchiveError);

      try {
        decryptArchive(corrupted, validPassphrase);
      } catch (err) {
        expect(err).toBeInstanceOf(LMEFArchiveError);
        expect((err as LMEFArchiveError).code).toBe('BAD_VERSION');
      }
    });

    it('throws LMEFArchiveError with code BAD_VERSION for version 2', () => {
      const archiveBuffer = encryptArchive(validPayload, validPassphrase);
      const corrupted = Buffer.from(archiveBuffer);
      // Override version to 2
      corrupted.writeUInt16LE(2, 4);

      expect(() => {
        decryptArchive(corrupted, validPassphrase);
      }).toThrow(LMEFArchiveError);

      try {
        decryptArchive(corrupted, validPassphrase);
      } catch (err) {
        expect(err).toBeInstanceOf(LMEFArchiveError);
        expect((err as LMEFArchiveError).code).toBe('BAD_VERSION');
      }
    });
  });

  // -----------------------------------------------------------------------
  // Additional: BAD_PAYLOAD error (corrupted ciphertext that decrypts but isn't valid JSON)
  // -----------------------------------------------------------------------
  describe('malformed payload handling', () => {
    it('throws LMEFArchiveError with code BAD_PAYLOAD when decrypted JSON lacks required keys', () => {
      // We need to construct a valid LMEF archive where the payload JSON is missing required keys.
      // We'll encrypt a payload manually with valid GCM but bad JSON structure.
      const { createCipheriv, randomBytes, scryptSync } = require('crypto');

      const MAGIC = Buffer.from([0x4c, 0x4d, 0x45, 0x46]);
      const FORMAT_VERSION = 1;
      const KDF_SCRYPT = 0x01;
      const KEY_LENGTH = 32;
      const IV_LENGTH = 12;
      const SALT_LENGTH = 32;

      const salt = randomBytes(SALT_LENGTH);
      const iv = randomBytes(IV_LENGTH);
      const passphrase = 'test-passphrase-for-bad-payload';
      const key = scryptSync(passphrase, salt, KEY_LENGTH, { N: 16384, r: 8, p: 1 });

      // Payload is valid JSON but missing 'metadata' and 'profile' keys
      const badJson = JSON.stringify({ foo: 'bar', baz: 42 });
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      const ciphertext = Buffer.concat([cipher.update(badJson, 'utf8'), cipher.final()]);
      const tag = cipher.getAuthTag();

      const payloadLengthBuf = Buffer.alloc(4);
      payloadLengthBuf.writeUInt32LE(ciphertext.length, 0);

      const versionBuf = Buffer.alloc(2);
      versionBuf.writeUInt16LE(FORMAT_VERSION, 0);

      const archiveBuffer = Buffer.concat([
        MAGIC,
        versionBuf,
        Buffer.from([KDF_SCRYPT]),
        salt,
        iv,
        payloadLengthBuf,
        ciphertext,
        tag,
      ]);

      expect(() => {
        decryptArchive(archiveBuffer, passphrase);
      }).toThrow(LMEFArchiveError);

      try {
        decryptArchive(archiveBuffer, passphrase);
      } catch (err) {
        expect(err).toBeInstanceOf(LMEFArchiveError);
        expect((err as LMEFArchiveError).code).toBe('BAD_PAYLOAD');
      }
    });
  });
});