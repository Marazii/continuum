import bcrypt from 'bcrypt';

const DEFAULT_BCRYPT_ROUNDS = 12;

export class PasswordService {
  /**
   * Hashes a password using bcrypt.
   * Uses BCRYPT_ROUNDS env var (default 12).
   */
  static async hash(password: string): Promise<string> {
    const rounds = parseInt(process.env.BCRYPT_ROUNDS ?? String(DEFAULT_BCRYPT_ROUNDS), 10);
    const saltRounds = isNaN(rounds) || rounds < 4 ? DEFAULT_BCRYPT_ROUNDS : rounds;
    return bcrypt.hash(password, saltRounds);
  }

  /**
   * Verifies a plaintext password against a bcrypt hash.
   * Returns true if the password matches, false otherwise.
   */
  static async verify(password: string, hash: string): Promise<boolean> {
    if (!password || !hash) {
      return false;
    }
    return bcrypt.compare(password, hash);
  }

  /**
   * Validates that a password meets the minimum requirements.
   * Returns an error message string if invalid, or null if valid.
   *
   * Requirements:
   * - Minimum 8 characters
   * - At least one uppercase letter
   * - At least one lowercase letter
   * - At least one digit
   */
  static validate(password: string): string | null {
    if (!password || typeof password !== 'string') {
      return 'Password is required.';
    }

    if (password.length < 8) {
      return 'Password must be at least 8 characters long.';
    }

    if (password.length > 128) {
      return 'Password must not exceed 128 characters.';
    }

    if (!/[A-Z]/.test(password)) {
      return 'Password must contain at least one uppercase letter.';
    }

    if (!/[a-z]/.test(password)) {
      return 'Password must contain at least one lowercase letter.';
    }

    if (!/[0-9]/.test(password)) {
      return 'Password must contain at least one digit.';
    }

    return null;
  }
}