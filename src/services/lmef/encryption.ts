import crypto from 'crypto';
import { config } from '../../config';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;  // 96-bit IV for GCM
const TAG_LENGTH = 16; // 128-bit authentication tag

/**
 * Encrypts a plaintext string using AES-256-GCM.
 * Returns a base64-encoded string containing: iv (12 bytes) + tag (16 bytes) + ciphertext
 */
export function encrypt(plaintext: string): string {
  const key = Buffer.from(config.encryptionKey, 'hex');
  if (key.length !== 32) {
    throw new Error(`Encryption key must be 32 bytes, got ${key.length}`);
  }

  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);

  const tag = cipher.getAuthTag();

  // Concatenate: iv (12) + tag (16) + ciphertext
  const combined = Buffer.concat([iv, tag, encrypted]);
  return combined.toString('base64');
}

/**
 * Decrypts a base64-encoded string produced by encrypt().
 * Returns the original plaintext string.
 */
export function decrypt(encoded: string): string {
  const key = Buffer.from(config.encryptionKey, 'hex');
  if (key.length !== 32) {
    throw new Error(`Encryption key must be 32 bytes, got ${key.length}`);
  }

  const combined = Buffer.from(encoded, 'base64');

  if (combined.length < IV_LENGTH + TAG_LENGTH) {
    throw new Error('Encrypted data is too short to be valid');
  }

  const iv = combined.subarray(0, IV_LENGTH);
  const tag = combined.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
  const ciphertext = combined.subarray(IV_LENGTH + TAG_LENGTH);

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);

  return decrypted.toString('utf8');
}

/**
 * Internal helper: get a nested value by dot-notation path.
 * Returns undefined if any segment in the path does not exist.
 */
function getPath(obj: Record<string, unknown>, path: string): unknown {
  const parts = path.split('.');
  let current: unknown = obj;

  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }

  return current;
}

/**
 * Internal helper: set a nested value by dot-notation path.
 * Mutates the object in place. Creates intermediate objects if they don't exist.
 */
function setPath(obj: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.split('.');
  let current: Record<string, unknown> = obj;

  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    if (
      current[part] === null ||
      current[part] === undefined ||
      typeof current[part] !== 'object'
    ) {
      current[part] = {};
    }
    current = current[part] as Record<string, unknown>;
  }

  const lastPart = parts[parts.length - 1];
  current[lastPart] = value;
}

/**
 * Traverse a nested object, encrypt string values at each dot-notation path in `fields`.
 * Returns a deep clone with those values replaced by encrypted strings.
 * Non-existent paths and non-string values are silently skipped.
 */
export function encryptFields(
  data: Record<string, unknown>,
  fields: string[]
): Record<string, unknown> {
  const cloned = structuredClone(data) as Record<string, unknown>;

  for (const field of fields) {
    const value = getPath(cloned, field);
    if (typeof value !== 'string') {
      // Skip non-string and non-existent values
      continue;
    }
    try {
      const encryptedValue = encrypt(value);
      setPath(cloned, field, encryptedValue);
    } catch (err) {
      throw new Error(`Failed to encrypt field "${field}": ${(err as Error).message}`);
    }
  }

  return cloned;
}

/**
 * Reverse of encryptFields — decrypt values at each dot-notation path in `fields`.
 * Returns a deep clone with those values replaced by decrypted strings.
 * Non-existent paths and non-string values are silently skipped.
 */
export function decryptFields(
  data: Record<string, unknown>,
  fields: string[]
): Record<string, unknown> {
  const cloned = structuredClone(data) as Record<string, unknown>;

  for (const field of fields) {
    const value = getPath(cloned, field);
    if (typeof value !== 'string') {
      // Skip non-string and non-existent values
      continue;
    }
    try {
      const decryptedValue = decrypt(value);
      setPath(cloned, field, decryptedValue);
    } catch (err) {
      throw new Error(`Failed to decrypt field "${field}": ${(err as Error).message}`);
    }
  }

  return cloned;
}