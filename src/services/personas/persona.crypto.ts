import crypto from 'crypto';

// ---------------------------------------------------------------------------
// Master key helpers
// ---------------------------------------------------------------------------

function getMasterKey(): Buffer {
  const secret = process.env.KEY_MASTER_SECRET;
  if (!secret) {
    throw new Error('KEY_MASTER_SECRET environment variable is not set');
  }
  if (secret.length !== 64) {
    throw new Error(
      `KEY_MASTER_SECRET must be 64 hex characters (32 bytes), got ${secret.length} chars`,
    );
  }
  return Buffer.from(secret, 'hex');
}

// ---------------------------------------------------------------------------
// Key derivation
// ---------------------------------------------------------------------------

/**
 * Derives a persona-scoped AES-256 key using HKDF-SHA-256.
 *
 * ikm  = master key (from KEY_MASTER_SECRET)
 * salt = Buffer.from(userId, 'utf8')
 * info = Buffer.from(`persona:${personaId}`, 'utf8')
 * length = 32 bytes
 */
export function derivePersonaKey(
  userId: string,
  personaId: string,
): { keyId: string; rawKey: Buffer } {
  const masterKey = getMasterKey();
  const salt = Buffer.from(userId, 'utf8');
  const info = Buffer.from(`persona:${personaId}`, 'utf8');

  const derived = crypto.hkdfSync('sha256', masterKey, salt, info, 32);
  const rawKey = Buffer.from(derived);

  return {
    keyId: generateKeyId(),
    rawKey,
  };
}

// ---------------------------------------------------------------------------
// Key material encryption / decryption (wraps raw persona key for storage)
// ---------------------------------------------------------------------------

/**
 * Encrypts rawKey with AES-256-GCM using the application master key.
 * Format: <iv_base64>.<ciphertext_base64>.<tag_base64>
 */
export function encryptKeyMaterial(rawKey: Buffer): string {
  const masterKey = getMasterKey();
  const iv = crypto.randomBytes(12);

  const cipher = crypto.createCipheriv('aes-256-gcm', masterKey, iv);
  const ct = Buffer.concat([cipher.update(rawKey), cipher.final()]);
  const tag = cipher.getAuthTag();

  return [iv.toString('base64'), ct.toString('base64'), tag.toString('base64')].join('.');
}

/**
 * Decrypts encryptedKey (produced by encryptKeyMaterial) using the master key.
 * Returns the original rawKey Buffer.
 */
export function decryptKeyMaterial(encryptedKey: string): Buffer {
  const masterKey = getMasterKey();
  const parts = encryptedKey.split('.');

  if (parts.length !== 3) {
    throw new Error('Invalid encrypted key material format — expected iv.ct.tag');
  }

  const [ivB64, ctB64, tagB64] = parts;
  const iv = Buffer.from(ivB64, 'base64');
  const ct = Buffer.from(ctB64, 'base64');
  const tag = Buffer.from(tagB64, 'base64');

  const decipher = crypto.createDecipheriv('aes-256-gcm', masterKey, iv);
  decipher.setAuthTag(tag);

  const rawKey = Buffer.concat([decipher.update(ct), decipher.final()]);
  return rawKey;
}

// ---------------------------------------------------------------------------
// Per-persona data encryption / decryption
// ---------------------------------------------------------------------------

/**
 * Encrypts an arbitrary UTF-8 string using a persona's raw AES-256-GCM key.
 * Format: <iv_base64>.<ciphertext_base64>.<tag_base64>
 */
export function encryptWithPersonaKey(data: string, rawKey: Buffer): string {
  if (rawKey.length !== 32) {
    throw new Error(`Persona raw key must be 32 bytes, got ${rawKey.length}`);
  }

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', rawKey, iv);
  const ct = Buffer.concat([cipher.update(data, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return [iv.toString('base64'), ct.toString('base64'), tag.toString('base64')].join('.');
}

/**
 * Decrypts ciphertext produced by encryptWithPersonaKey.
 * Returns the original UTF-8 string.
 */
export function decryptWithPersonaKey(ciphertext: string, rawKey: Buffer): string {
  if (rawKey.length !== 32) {
    throw new Error(`Persona raw key must be 32 bytes, got ${rawKey.length}`);
  }

  const parts = ciphertext.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid persona ciphertext format — expected iv.ct.tag');
  }

  const [ivB64, ctB64, tagB64] = parts;
  const iv = Buffer.from(ivB64, 'base64');
  const ct = Buffer.from(ctB64, 'base64');
  const tag = Buffer.from(tagB64, 'base64');

  const decipher = crypto.createDecipheriv('aes-256-gcm', rawKey, iv);
  decipher.setAuthTag(tag);

  return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
}

// ---------------------------------------------------------------------------
// Key ID generation
// ---------------------------------------------------------------------------

/**
 * Returns a new random UUID v4 to serve as an opaque key handle.
 */
export function generateKeyId(): string {
  return crypto.randomUUID();
}