import crypto from 'crypto';
import { EncryptedField, EncryptedLmefPayload } from '../types/profile';

const ENCRYPTED_FIELDS = ['emotional_fingerprint'] as const;
type EncryptedFieldKey = typeof ENCRYPTED_FIELDS[number];

function getEncryptionKey(): Buffer {
  const hexKey = process.env.LMEF_ENCRYPTION_KEY;
  if (!hexKey) {
    throw new Error('LMEF_ENCRYPTION_KEY environment variable is not set');
  }
  if (hexKey.length !== 64) {
    throw new Error(
      `LMEF_ENCRYPTION_KEY must be a 64-character hex string (32 bytes), got ${hexKey.length} characters`
    );
  }
  return Buffer.from(hexKey, 'hex');
}

export function encryptField(plaintext: unknown): EncryptedField {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const serialized = JSON.stringify(plaintext);

  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encryptedBuffer = Buffer.concat([
    cipher.update(serialized, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return {
    __encrypted: true,
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
    ciphertext: encryptedBuffer.toString('hex'),
  };
}

export function decryptField(field: EncryptedField): unknown {
  const key = getEncryptionKey();

  const iv = Buffer.from(field.iv, 'hex');
  const tag = Buffer.from(field.tag, 'hex');
  const ciphertext = Buffer.from(field.ciphertext, 'hex');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);

  let decrypted: string;
  try {
    decrypted = decipher.update(ciphertext).toString('utf8') + decipher.final('utf8');
  } catch (err) {
    throw new Error('Decryption failed: authentication tag verification failed');
  }

  return JSON.parse(decrypted);
}

export function isEncryptedField(value: unknown): value is EncryptedField {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as Record<string, unknown>).__encrypted === true &&
    typeof (value as Record<string, unknown>).iv === 'string' &&
    typeof (value as Record<string, unknown>).tag === 'string' &&
    typeof (value as Record<string, unknown>).ciphertext === 'string'
  );
}

export function encryptSensitiveFields(
  profileData: Record<string, unknown>
): EncryptedLmefPayload {
  const result: Record<string, unknown> = { ...profileData };

  for (const field of ENCRYPTED_FIELDS) {
    if (field in result) {
      result[field] = encryptField(result[field]);
    } else {
      // Field is absent; store as encrypted null to maintain consistent structure
      result[field] = encryptField(null);
    }
  }

  return result as EncryptedLmefPayload;
}

export function decryptSensitiveFields(
  payload: EncryptedLmefPayload
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...(payload as Record<string, unknown>) };

  for (const field of ENCRYPTED_FIELDS) {
    const value = result[field];
    if (isEncryptedField(value)) {
      const decrypted = decryptField(value);
      // If we encrypted a null placeholder, restore as undefined/omit or keep null
      result[field] = decrypted;
    }
    // If for some reason the field is not encrypted (e.g. legacy data), leave it as-is
  }

  return result;
}