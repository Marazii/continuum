import multer, { FileFilterCallback, StorageEngine } from 'multer';
import path from 'path';
import fs from 'fs';
import { promises as fsPromises } from 'fs';
import { RequestHandler, Request } from 'express';
import crypto from 'crypto';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const UPLOAD_DIR: string =
  process.env.UPLOAD_DIR || '/tmp/continuum-uploads';

const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB
const ALLOWED_MIME_TYPES = [
  'application/json',
  'text/plain',         // some browsers send .json as text/plain
  'application/octet-stream', // fallback
];
const FIELD_NAME = 'conversations';

// ---------------------------------------------------------------------------
// Ensure upload directory exists at module load time
// ---------------------------------------------------------------------------

(function ensureUploadDir() {
  try {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  } catch (err) {
    // Directory may already exist — ignore EEXIST
    if ((err as NodeJS.ErrnoException).code !== 'EEXIST') {
      throw err;
    }
  }
})();

// ---------------------------------------------------------------------------
// Multer storage — writes to UPLOAD_DIR with a unique, safe filename
// ---------------------------------------------------------------------------

const storage: StorageEngine = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const randomHex = crypto.randomBytes(16).toString('hex');
    const timestamp = Date.now();
    // Sanitize original name to remove path traversal characters
    const safeName = path
      .basename(file.originalname)
      .replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${timestamp}-${randomHex}-${safeName}`);
  },
});

// ---------------------------------------------------------------------------
// File filter — reject anything that is clearly not JSON before it hits disk
// ---------------------------------------------------------------------------

const fileFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: FileFilterCallback,
): void => {
  const ext = path.extname(file.originalname).toLowerCase();

  // Accept .json extension or recognised MIME types
  if (ext === '.json' || ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new Error(
        `Invalid file type. Expected a .json file but received "${file.originalname}" (${file.mimetype}).`,
      ),
    );
  }
};

// ---------------------------------------------------------------------------
// Multer instance
// ---------------------------------------------------------------------------

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
});

/**
 * Express middleware that accepts a single file on the "conversations" field.
 *
 * Errors thrown by Multer (size exceeded, wrong type, etc.) propagate as
 * Express errors and should be caught by a downstream error-handling middleware.
 */
export const uploadMiddleware: RequestHandler = upload.single(FIELD_NAME);

// ---------------------------------------------------------------------------
// Post-upload validation
// ---------------------------------------------------------------------------

export interface ValidationResult {
  valid: boolean;
  reason?: string;
}

/**
 * Validates a file that has already been saved to disk by the Multer middleware.
 *
 * Checks:
 *  1. File exists and is accessible.
 *  2. File size is within the 100 MB limit (guards against edge cases where
 *     the size check was bypassed or the limit changed).
 *  3. File content is valid JSON.
 *  4. Top-level JSON object contains a `conversations` key that is an array.
 *
 * @param filePath - Absolute path to the uploaded file on disk.
 */
export async function validateUploadedFile(
  filePath: string,
): Promise<ValidationResult> {
  // ------------------------------------------------------------------
  // 1. Existence / accessibility check
  // ------------------------------------------------------------------
  let stat: fs.Stats;
  try {
    stat = await fsPromises.stat(filePath);
  } catch (err) {
    return {
      valid: false,
      reason: `File not found or inaccessible: ${(err as Error).message}`,
    };
  }

  if (!stat.isFile()) {
    return {
      valid: false,
      reason: 'Provided path does not point to a regular file.',
    };
  }

  // ------------------------------------------------------------------
  // 2. Size guard (secondary check — Multer enforces this first)
  // ------------------------------------------------------------------
  if (stat.size > MAX_FILE_SIZE_BYTES) {
    return {
      valid: false,
      reason: `File size ${stat.size} bytes exceeds the 100 MB limit.`,
    };
  }

  if (stat.size === 0) {
    return {
      valid: false,
      reason: 'Uploaded file is empty.',
    };
  }

  // ------------------------------------------------------------------
  // 3. JSON parse check
  // ------------------------------------------------------------------
  let rawContent: string;
  try {
    rawContent = await fsPromises.readFile(filePath, 'utf-8');
  } catch (err) {
    return {
      valid: false,
      reason: `Failed to read file: ${(err as Error).message}`,
    };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let parsed: any;
  try {
    parsed = JSON.parse(rawContent);
  } catch (err) {
    return {
      valid: false,
      reason: `File is not valid JSON: ${(err as Error).message}`,
    };
  }

  // ------------------------------------------------------------------
  // 4. Structural check — must be an object with a `conversations` array
  // ------------------------------------------------------------------
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    // ChatGPT exports are sometimes a bare array of conversation objects
    // rather than a wrapping object. Handle both shapes:
    if (Array.isArray(parsed)) {
      // Bare array — treat as the conversations array itself.
      // The parser downstream may handle this format, so we accept it.
      if (parsed.length === 0) {
        return {
          valid: false,
          reason:
            'The conversations array is empty. Please export a ChatGPT account with at least one conversation.',
        };
      }
      return { valid: true };
    }

    return {
      valid: false,
      reason:
        'File must be a JSON object (or array) representing ChatGPT conversation export data.',
    };
  }

  // Standard shape: { conversations: [...] }
  if (!Object.prototype.hasOwnProperty.call(parsed, 'conversations')) {
    return {
      valid: false,
      reason:
        'Missing required top-level key "conversations". Ensure you are uploading an unmodified ChatGPT conversations.json export.',
    };
  }

  if (!Array.isArray(parsed.conversations)) {
    return {
      valid: false,
      reason:
        '"conversations" key must be an array. The uploaded file appears to be malformed.',
    };
  }

  if (parsed.conversations.length === 0) {
    return {
      valid: false,
      reason:
        'The "conversations" array is empty. Please export a ChatGPT account with at least one conversation.',
    };
  }

  // ------------------------------------------------------------------
  // All checks passed
  // ------------------------------------------------------------------
  return { valid: true };
}

// ---------------------------------------------------------------------------
// Helper — schedule async deletion of a temp file (fire-and-forget)
// ---------------------------------------------------------------------------

/**
 * Asynchronously removes a file from disk.  Errors are silently swallowed
 * because callers typically only need best-effort cleanup.
 */
export function scheduleFileDeletion(filePath: string, delayMs = 0): void {
  setTimeout(() => {
    fsPromises.unlink(filePath).catch(() => {
      // Intentionally ignored — temp file cleanup is best-effort
    });
  }, delayMs);
}