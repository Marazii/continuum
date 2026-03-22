import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { config } from '../config';

/**
 * Hash a plaintext password using bcrypt.
 * @param password - The plaintext password to hash.
 * @returns A bcrypt hash string.
 */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, config.bcryptRounds);
}

/**
 * Verify a plaintext password against a bcrypt hash.
 * @param password - The plaintext password to verify.
 * @param hash - The bcrypt hash to compare against.
 * @returns True if the password matches, false otherwise.
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/**
 * Generate a cryptographically secure random token.
 * @returns A 64-character hex string (32 random bytes).
 */
export function generateSecureToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Hash a token using SHA-256.
 * Store this hash in the database; return the raw token to the user.
 * @param token - The raw token string to hash.
 * @returns A 64-character hex SHA-256 hash.
 */
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Encrypt a plaintext string using AES-256-GCM.
 * The encryption key is taken from config.encryption.key (32-byte hex string).
 *
 * Output format: base64(iv [12 bytes] + authTag [16 bytes] + ciphertext)
 *
 * @param plaintext - The string to encrypt.
 * @returns A base64-encoded string containing iv, authTag, and ciphertext.
 * @throws Error if the encryption key is not configured or is invalid.
 */
export function encryptString(plaintext: string): string {
  const keyHex = config.encryption.key;
  if (!keyHex) {
    throw new Error('Encryption key is not configured');
  }

  // Key must be a 64-character hex string representing 32 bytes
  const key = Buffer.from(keyHex, 'hex');
  if (key.length !== 32) {
    throw new Error(
      `Encryption key must be 32 bytes (64 hex characters), got ${key.length} bytes`
    );
  }

  // Generate a random 12-byte IV for GCM (recommended size)
  const iv = crypto.randomBytes(12);

  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

  const encryptedBuffer = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);

  const authTag = cipher.getAuthTag(); // 16 bytes

  // Concatenate: iv (12) + authTag (16) + ciphertext
  const combined = Buffer.concat([iv, authTag, encryptedBuffer]);

  return combined.toString('base64');
}

/**
 * Decrypt a string that was encrypted with encryptString (AES-256-GCM).
 *
 * Expected input format: base64(iv [12 bytes] + authTag [16 bytes] + ciphertext)
 *
 * @param ciphertext - The base64-encoded encrypted string.
 * @returns The original plaintext string.
 * @throws Error if decryption fails (wrong key, tampered data, etc.).
 */
export function decryptString(ciphertext: string): string {
  const keyHex = config.encryption.key;
  if (!keyHex) {
    throw new Error('Encryption key is not configured');
  }

  const key = Buffer.from(keyHex, 'hex');
  if (key.length !== 32) {
    throw new Error(
      `Encryption key must be 32 bytes (64 hex characters), got ${key.length} bytes`
    );
  }

  const combined = Buffer.from(ciphertext, 'base64');

  if (combined.length < 12 + 16) {
    throw new Error('Ciphertext is too short to be valid AES-256-GCM output');
  }

  // Extract components
  const iv = combined.subarray(0, 12);
  const authTag = combined.subarray(12, 28); // 16 bytes
  const encryptedBuffer = combined.subarray(28);

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(encryptedBuffer),
    decipher.final(),
  ]);

  return decrypted.toString('utf8');
}