import { createCipheriv, createDecipheriv, randomBytes, scryptSync, createHash } from 'crypto';

// Archive file format (binary layout):
// [4 bytes]  magic: 0x4C4D4546 ("LMEF")
// [2 bytes]  format version: uint16 LE (currently 1)
// [1 byte]   kdf: 0x01 = scrypt
// [32 bytes] salt (for scrypt KDF)
// [12 bytes] IV/nonce (AES-256-GCM)
// [4 bytes]  payload length: uint32 LE
// [N bytes]  ciphertext (AES-256-GCM encrypted JSON)
// [16 bytes] GCM auth tag

const MAGIC = Buffer.from([0x4c, 0x4d, 0x45, 0x46]); // "LMEF"
const FORMAT_VERSION = 1;
const KDF_SCRYPT = 0x01;
const SALT_LENGTH = 32;
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const KEY_LENGTH = 32; // AES-256

// Header offsets
const OFFSET_MAGIC = 0;           // 4 bytes
const OFFSET_VERSION = 4;         // 2 bytes
const OFFSET_KDF = 6;             // 1 byte
const OFFSET_SALT = 7;            // 32 bytes
const OFFSET_IV = 39;             // 12 bytes
const OFFSET_PAYLOAD_LEN = 51;    // 4 bytes
const OFFSET_CIPHERTEXT = 55;     // N bytes
const HEADER_SIZE = 55;           // total header before ciphertext

export interface LMEFProfile {
  id: string;
  user_id: string;
  version: number;
  factual_profile: Record<string, unknown>;
  reasoning_style: Record<string, unknown>;
  communication_profile: Record<string, unknown>;
  knowledge_graph: Record<string, unknown>;
  emotional_fingerprint: Record<string, unknown>;
  privacy_metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface ArchiveMetadata {
  lmef_version: string;   // "1.0"
  exported_at: string;    // ISO timestamp
  profile_id: string;
  user_id: string;
  checksum: string;       // SHA-256 hex of plaintext profile JSON
}

export interface ArchivePayload {
  metadata: ArchiveMetadata;
  profile: LMEFProfile;
}

export class LMEFArchiveError extends Error {
  public readonly code: 'BAD_MAGIC' | 'BAD_VERSION' | 'BAD_TAG' | 'BAD_PAYLOAD';

  constructor(
    message: string,
    code: 'BAD_MAGIC' | 'BAD_VERSION' | 'BAD_TAG' | 'BAD_PAYLOAD',
  ) {
    super(message);
    this.name = 'LMEFArchiveError';
    this.code = code;
    // Restore prototype chain (required when extending built-in Error in TypeScript)
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Derives a 256-bit key from a passphrase and salt using scrypt.
 * Parameters: N=16384 (2^14), r=8, p=1 — OWASP recommended minimum.
 */
export function deriveKey(passphrase: string, salt: Buffer): Buffer {
  return scryptSync(passphrase, salt, KEY_LENGTH, { N: 16384, r: 8, p: 1 });
}

/**
 * Encrypts an ArchivePayload and returns a raw binary Buffer in LMEF archive format.
 *
 * Checksum computation:
 *   1. Serialize payload.profile to JSON
 *   2. SHA-256 that JSON string → store hex in payload.metadata.checksum
 *   3. Serialize the complete payload (with checksum filled in) to JSON
 *   4. Encrypt the complete payload JSON
 */
export function encryptArchive(payload: ArchivePayload, passphrase: string): Buffer {
  // Step 1: compute checksum over the profile JSON
  const profileJson = JSON.stringify(payload.profile);
  const checksum = createHash('sha256').update(profileJson, 'utf8').digest('hex');

  // Step 2: build the full payload with checksum set
  const fullPayload: ArchivePayload = {
    metadata: {
      ...payload.metadata,
      checksum,
    },
    profile: payload.profile,
  };

  // Step 3: serialize full payload
  const plaintext = Buffer.from(JSON.stringify(fullPayload), 'utf8');

  // Step 4: generate random salt and IV
  const salt = randomBytes(SALT_LENGTH);
  const iv = randomBytes(IV_LENGTH);

  // Step 5: derive key
  const key = deriveKey(passphrase, salt);

  // Step 6: encrypt with AES-256-GCM
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();

  // Step 7: assemble binary buffer
  // Layout:
  //   [4]  magic
  //   [2]  version (uint16 LE)
  //   [1]  kdf flag
  //   [32] salt
  //   [12] iv
  //   [4]  payload length (uint32 LE) — length of ciphertext
  //   [N]  ciphertext
  //   [16] GCM auth tag
  const payloadLength = ciphertext.length;
  const totalLength = HEADER_SIZE + payloadLength + TAG_LENGTH;
  const archive = Buffer.allocUnsafe(totalLength);

  let offset = 0;

  // Magic
  MAGIC.copy(archive, offset);
  offset += 4;

  // Format version (uint16 LE)
  archive.writeUInt16LE(FORMAT_VERSION, offset);
  offset += 2;

  // KDF identifier
  archive.writeUInt8(KDF_SCRYPT, offset);
  offset += 1;

  // Salt
  salt.copy(archive, offset);
  offset += SALT_LENGTH;

  // IV
  iv.copy(archive, offset);
  offset += IV_LENGTH;

  // Payload length (uint32 LE)
  archive.writeUInt32LE(payloadLength, offset);
  offset += 4;

  // Ciphertext
  ciphertext.copy(archive, offset);
  offset += payloadLength;

  // GCM auth tag
  tag.copy(archive, offset);
  offset += TAG_LENGTH;

  return archive;
}

/**
 * Decrypts a Buffer in LMEF archive format.
 * Throws LMEFArchiveError on wrong passphrase, corrupt data, or format issues.
 */
export function decryptArchive(archiveBuffer: Buffer, passphrase: string): ArchivePayload {
  // Validate minimum buffer size (header + tag at minimum)
  if (archiveBuffer.length < HEADER_SIZE + TAG_LENGTH) {
    throw new LMEFArchiveError(
      'Archive buffer too small to be a valid LMEF archive',
      'BAD_MAGIC',
    );
  }

  // Step 1: validate magic bytes
  const magic = archiveBuffer.slice(OFFSET_MAGIC, OFFSET_MAGIC + 4);
  if (!magic.equals(MAGIC)) {
    throw new LMEFArchiveError('Invalid magic bytes — not an LMEF archive', 'BAD_MAGIC');
  }

  // Step 2: validate format version
  const version = archiveBuffer.readUInt16LE(OFFSET_VERSION);
  if (version !== FORMAT_VERSION) {
    throw new LMEFArchiveError(
      `Unsupported archive format version: ${version} (expected ${FORMAT_VERSION})`,
      'BAD_VERSION',
    );
  }

  // Step 3: extract salt, IV, payload length
  const salt = archiveBuffer.slice(OFFSET_SALT, OFFSET_SALT + SALT_LENGTH);
  const iv = archiveBuffer.slice(OFFSET_IV, OFFSET_IV + IV_LENGTH);
  const payloadLength = archiveBuffer.readUInt32LE(OFFSET_PAYLOAD_LEN);

  // Validate that the buffer is large enough to contain the declared payload
  const expectedTotalLength = HEADER_SIZE + payloadLength + TAG_LENGTH;
  if (archiveBuffer.length < expectedTotalLength) {
    throw new LMEFArchiveError(
      'Archive buffer is truncated or payload length field is corrupt',
      'BAD_MAGIC',
    );
  }

  // Step 4: extract ciphertext and tag
  const ciphertext = archiveBuffer.slice(OFFSET_CIPHERTEXT, OFFSET_CIPHERTEXT + payloadLength);
  const tag = archiveBuffer.slice(
    OFFSET_CIPHERTEXT + payloadLength,
    OFFSET_CIPHERTEXT + payloadLength + TAG_LENGTH,
  );

  // Step 5: derive key from passphrase + extracted salt
  const key = deriveKey(passphrase, salt);

  // Step 6: decrypt with AES-256-GCM
  let plaintext: Buffer;
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch (err) {
    throw new LMEFArchiveError(
      'Authentication failed — wrong passphrase or corrupt archive',
      'BAD_TAG',
    );
  }

  // Step 7: parse and validate payload
  let parsed: unknown;
  try {
    parsed = JSON.parse(plaintext.toString('utf8'));
  } catch (err) {
    throw new LMEFArchiveError('Malformed payload — JSON parse error', 'BAD_PAYLOAD');
  }

  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    !('metadata' in parsed) ||
    !('profile' in parsed)
  ) {
    throw new LMEFArchiveError(
      'Malformed payload — missing required keys (metadata, profile)',
      'BAD_PAYLOAD',
    );
  }

  const archivePayload = parsed as ArchivePayload;

  // Validate metadata structure
  if (
    typeof archivePayload.metadata !== 'object' ||
    archivePayload.metadata === null ||
    typeof archivePayload.metadata.lmef_version !== 'string' ||
    typeof archivePayload.metadata.exported_at !== 'string' ||
    typeof archivePayload.metadata.profile_id !== 'string' ||
    typeof archivePayload.metadata.user_id !== 'string' ||
    typeof archivePayload.metadata.checksum !== 'string'
  ) {
    throw new LMEFArchiveError('Malformed payload — invalid metadata structure', 'BAD_PAYLOAD');
  }

  // Validate profile structure
  if (typeof archivePayload.profile !== 'object' || archivePayload.profile === null) {
    throw new LMEFArchiveError('Malformed payload — invalid profile structure', 'BAD_PAYLOAD');
  }

  return archivePayload;
}