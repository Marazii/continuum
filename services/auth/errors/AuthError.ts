export enum AuthErrorCode {
  // Registration errors
  EMAIL_EXISTS = 'EMAIL_EXISTS',
  INVALID_EMAIL = 'INVALID_EMAIL',
  WEAK_PASSWORD = 'WEAK_PASSWORD',

  // Authentication errors
  INVALID_CREDENTIALS = 'INVALID_CREDENTIALS',
  EMAIL_NOT_VERIFIED = 'EMAIL_NOT_VERIFIED',
  ACCOUNT_DISABLED = 'ACCOUNT_DISABLED',

  // Token errors
  TOKEN_EXPIRED = 'TOKEN_EXPIRED',
  TOKEN_INVALID = 'TOKEN_INVALID',
  TOKEN_REVOKED = 'TOKEN_REVOKED',
  TOKEN_NOT_FOUND = 'TOKEN_NOT_FOUND',
  TOKEN_ALREADY_USED = 'TOKEN_ALREADY_USED',

  // Authorization errors
  UNAUTHORIZED = 'UNAUTHORIZED',
  FORBIDDEN = 'FORBIDDEN',
  INSUFFICIENT_TIER = 'INSUFFICIENT_TIER',

  // OAuth errors
  OAUTH_ERROR = 'OAUTH_ERROR',
  OAUTH_EMAIL_EXISTS = 'OAUTH_EMAIL_EXISTS',
  OAUTH_PROVIDER_ERROR = 'OAUTH_PROVIDER_ERROR',

  // Resource errors
  USER_NOT_FOUND = 'USER_NOT_FOUND',

  // Rate limiting
  RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',

  // General errors
  INTERNAL_ERROR = 'INTERNAL_ERROR',
  VALIDATION_ERROR = 'VALIDATION_ERROR',
}

export const AuthErrorMessages: Record<AuthErrorCode, string> = {
  [AuthErrorCode.EMAIL_EXISTS]: 'An account with this email address already exists.',
  [AuthErrorCode.INVALID_EMAIL]: 'The provided email address is invalid.',
  [AuthErrorCode.WEAK_PASSWORD]:
    'Password must be at least 8 characters long.',

  [AuthErrorCode.INVALID_CREDENTIALS]: 'Invalid email or password.',
  [AuthErrorCode.EMAIL_NOT_VERIFIED]:
    'Please verify your email address before logging in.',
  [AuthErrorCode.ACCOUNT_DISABLED]: 'This account has been disabled.',

  [AuthErrorCode.TOKEN_EXPIRED]: 'The token has expired.',
  [AuthErrorCode.TOKEN_INVALID]: 'The token is invalid.',
  [AuthErrorCode.TOKEN_REVOKED]: 'The token has been revoked.',
  [AuthErrorCode.TOKEN_NOT_FOUND]: 'Token not found.',
  [AuthErrorCode.TOKEN_ALREADY_USED]: 'This token has already been used.',

  [AuthErrorCode.UNAUTHORIZED]: 'Authentication is required to access this resource.',
  [AuthErrorCode.FORBIDDEN]: 'You do not have permission to access this resource.',
  [AuthErrorCode.INSUFFICIENT_TIER]:
    'Your current subscription tier does not have access to this feature.',

  [AuthErrorCode.OAUTH_ERROR]: 'An error occurred during OAuth authentication.',
  [AuthErrorCode.OAUTH_EMAIL_EXISTS]:
    'An account with this email already exists. Please log in with your password.',
  [AuthErrorCode.OAUTH_PROVIDER_ERROR]: 'Failed to communicate with the OAuth provider.',

  [AuthErrorCode.USER_NOT_FOUND]: 'User not found.',

  [AuthErrorCode.RATE_LIMIT_EXCEEDED]:
    'Too many requests. Please try again later.',

  [AuthErrorCode.INTERNAL_ERROR]:
    'An internal error occurred. Please try again later.',
  [AuthErrorCode.VALIDATION_ERROR]: 'Validation failed.',
};

export const AuthErrorHttpStatus: Record<AuthErrorCode, number> = {
  [AuthErrorCode.EMAIL_EXISTS]: 409,
  [AuthErrorCode.INVALID_EMAIL]: 400,
  [AuthErrorCode.WEAK_PASSWORD]: 400,

  [AuthErrorCode.INVALID_CREDENTIALS]: 401,
  [AuthErrorCode.EMAIL_NOT_VERIFIED]: 403,
  [AuthErrorCode.ACCOUNT_DISABLED]: 403,

  [AuthErrorCode.TOKEN_EXPIRED]: 401,
  [AuthErrorCode.TOKEN_INVALID]: 401,
  [AuthErrorCode.TOKEN_REVOKED]: 401,
  [AuthErrorCode.TOKEN_NOT_FOUND]: 401,
  [AuthErrorCode.TOKEN_ALREADY_USED]: 401,

  [AuthErrorCode.UNAUTHORIZED]: 401,
  [AuthErrorCode.FORBIDDEN]: 403,
  [AuthErrorCode.INSUFFICIENT_TIER]: 403,

  [AuthErrorCode.OAUTH_ERROR]: 400,
  [AuthErrorCode.OAUTH_EMAIL_EXISTS]: 409,
  [AuthErrorCode.OAUTH_PROVIDER_ERROR]: 502,

  [AuthErrorCode.USER_NOT_FOUND]: 404,

  [AuthErrorCode.RATE_LIMIT_EXCEEDED]: 429,

  [AuthErrorCode.INTERNAL_ERROR]: 500,
  [AuthErrorCode.VALIDATION_ERROR]: 400,
};

export class AuthError extends Error {
  public readonly code: AuthErrorCode;
  public readonly httpStatus: number;
  public readonly details?: unknown;
  public readonly isOperational: boolean;

  constructor(
    code: AuthErrorCode,
    messageOverride?: string,
    details?: unknown,
  ) {
    const message = messageOverride ?? AuthErrorMessages[code];
    super(message);

    // Maintains proper prototype chain for instanceof checks
    Object.setPrototypeOf(this, new.target.prototype);

    this.name = 'AuthError';
    this.code = code;
    this.httpStatus = AuthErrorHttpStatus[code];
    this.details = details;
    this.isOperational = true;

    // Capture stack trace (V8 only)
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }

  /**
   * Serializes the error into a plain object suitable for JSON API responses.
   */
  toJSON(): Record<string, unknown> {
    return {
      error: {
        code: this.code,
        message: this.message,
        ...(this.details !== undefined ? { details: this.details } : {}),
      },
    };
  }

  /**
   * Returns true if the error represents an authentication failure
   * (caller should return 401 or 403).
   */
  isAuthFailure(): boolean {
    return (
      this.httpStatus === 401 ||
      this.httpStatus === 403
    );
  }

  // ── Static factory helpers ────────────────────────────────────────────────

  static emailExists(email?: string): AuthError {
    return new AuthError(
      AuthErrorCode.EMAIL_EXISTS,
      undefined,
      email ? { email } : undefined,
    );
  }

  static invalidCredentials(): AuthError {
    return new AuthError(AuthErrorCode.INVALID_CREDENTIALS);
  }

  static tokenExpired(detail?: string): AuthError {
    return new AuthError(
      AuthErrorCode.TOKEN_EXPIRED,
      undefined,
      detail ? { detail } : undefined,
    );
  }

  static tokenInvalid(detail?: string): AuthError {
    return new AuthError(
      AuthErrorCode.TOKEN_INVALID,
      undefined,
      detail ? { detail } : undefined,
    );
  }

  static tokenRevoked(): AuthError {
    return new AuthError(AuthErrorCode.TOKEN_REVOKED);
  }

  static tokenNotFound(): AuthError {
    return new AuthError(AuthErrorCode.TOKEN_NOT_FOUND);
  }

  static tokenAlreadyUsed(): AuthError {
    return new AuthError(AuthErrorCode.TOKEN_ALREADY_USED);
  }

  static unauthorized(message?: string): AuthError {
    return new AuthError(AuthErrorCode.UNAUTHORIZED, message);
  }

  static forbidden(message?: string): AuthError {
    return new AuthError(AuthErrorCode.FORBIDDEN, message);
  }

  static insufficientTier(requiredTier?: string): AuthError {
    return new AuthError(
      AuthErrorCode.INSUFFICIENT_TIER,
      undefined,
      requiredTier ? { requiredTier } : undefined,
    );
  }

  static userNotFound(id?: string): AuthError {
    return new AuthError(
      AuthErrorCode.USER_NOT_FOUND,
      undefined,
      id ? { id } : undefined,
    );
  }

  static emailNotVerified(): AuthError {
    return new AuthError(AuthErrorCode.EMAIL_NOT_VERIFIED);
  }

  static oauthError(detail?: string): AuthError {
    return new AuthError(
      AuthErrorCode.OAUTH_ERROR,
      undefined,
      detail ? { detail } : undefined,
    );
  }

  static oauthEmailExists(email?: string): AuthError {
    return new AuthError(
      AuthErrorCode.OAUTH_EMAIL_EXISTS,
      undefined,
      email ? { email } : undefined,
    );
  }

  static weakPassword(detail?: string): AuthError {
    return new AuthError(
      AuthErrorCode.WEAK_PASSWORD,
      detail,
    );
  }

  static validationError(
    message?: string,
    details?: unknown,
  ): AuthError {
    return new AuthError(
      AuthErrorCode.VALIDATION_ERROR,
      message,
      details,
    );
  }

  static internalError(detail?: string): AuthError {
    return new AuthError(
      AuthErrorCode.INTERNAL_ERROR,
      undefined,
      detail ? { detail } : undefined,
    );
  }

  static rateLimitExceeded(): AuthError {
    return new AuthError(AuthErrorCode.RATE_LIMIT_EXCEEDED);
  }

  /**
   * Type guard — checks whether an unknown thrown value is an AuthError.
   */
  static isAuthError(err: unknown): err is AuthError {
    return err instanceof AuthError;
  }
}