import * as dotenv from 'dotenv';
dotenv.config();

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function parseIntSafe(value: string | undefined, defaultValue: number): number {
  if (value === undefined || value === '') return defaultValue;
  const parsed = parseInt(value, 10);
  if (isNaN(parsed)) return defaultValue;
  return parsed;
}

// Validate required fields at startup before building config object
const REQUIRED_ENV_VARS = [
  'DATABASE_URL',
  'JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET',
  'ENCRYPTION_KEY',
];

for (const key of REQUIRED_ENV_VARS) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

export const config = {
  port: parseIntSafe(process.env.PORT, 3001),

  nodeEnv: process.env.NODE_ENV ?? 'development',

  database: {
    url: requireEnv('DATABASE_URL'),
  },

  jwt: {
    accessSecret: requireEnv('JWT_ACCESS_SECRET'),
    refreshSecret: requireEnv('JWT_REFRESH_SECRET'),
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN ?? '30d',
  },

  email: {
    /**
     * Supported values: 'console' | 'sendgrid' | 'smtp'
     * 'console' logs emails to stdout — useful for development/testing.
     */
    provider: (process.env.EMAIL_PROVIDER ?? 'console') as 'console' | 'sendgrid' | 'smtp',
    from: process.env.EMAIL_FROM ?? 'noreply@continuum.app',
    sendgridApiKey: process.env.SENDGRID_API_KEY,
    smtpHost: process.env.SMTP_HOST,
    smtpPort: parseIntSafe(process.env.SMTP_PORT, 587),
    smtpUser: process.env.SMTP_USER,
    smtpPass: process.env.SMTP_PASS,
  },

  oauth: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID ?? '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
      tokenUrl: 'https://oauth2.googleapis.com/token',
      userInfoUrl: 'https://www.googleapis.com/oauth2/v3/userinfo',
    },
    github: {
      clientId: process.env.GITHUB_CLIENT_ID ?? '',
      clientSecret: process.env.GITHUB_CLIENT_SECRET ?? '',
      tokenUrl: 'https://github.com/login/oauth/access_token',
      userInfoUrl: 'https://api.github.com/user',
      userEmailUrl: 'https://api.github.com/user/emails',
    },
  },

  appBaseUrl: process.env.APP_BASE_URL ?? 'http://localhost:3000',

  encryption: {
    /**
     * Must be a 32-byte (64 hex character) key for AES-256-GCM.
     * Generate with: openssl rand -hex 32
     */
    key: requireEnv('ENCRYPTION_KEY'),
  },

  bcryptRounds: parseIntSafe(process.env.BCRYPT_ROUNDS, 12),

  rateLimit: {
    /**
     * Window in milliseconds for rate limiting (default: 15 minutes).
     */
    windowMs: parseIntSafe(process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
    /**
     * Maximum number of requests per windowMs for standard auth endpoints.
     */
    maxRequests: parseIntSafe(process.env.RATE_LIMIT_MAX_REQUESTS, 100),
    /**
     * Stricter limit for sensitive endpoints like login, register, password reset.
     */
    authMaxRequests: parseIntSafe(process.env.RATE_LIMIT_AUTH_MAX_REQUESTS, 10),
  },

  tokens: {
    /**
     * How long (in milliseconds) email verification tokens are valid.
     * Default: 24 hours.
     */
    emailVerificationExpiresMs:
      parseIntSafe(process.env.EMAIL_VERIFICATION_EXPIRES_MS, 24 * 60 * 60 * 1000),
    /**
     * How long (in milliseconds) password reset tokens are valid.
     * Default: 1 hour.
     */
    passwordResetExpiresMs:
      parseIntSafe(process.env.PASSWORD_RESET_EXPIRES_MS, 60 * 60 * 1000),
  },
} as const;

export type Config = typeof config;