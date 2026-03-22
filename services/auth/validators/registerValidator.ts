import { body, ValidationChain } from 'express-validator';

export const registerValidator: ValidationChain[] = [
  body('email')
    .exists({ checkFalsy: true })
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Must be a valid email address')
    .normalizeEmail()
    .isLength({ max: 255 })
    .withMessage('Email must not exceed 255 characters'),

  body('password')
    .exists({ checkFalsy: true })
    .withMessage('Password is required')
    .isString()
    .withMessage('Password must be a string')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long')
    .isLength({ max: 128 })
    .withMessage('Password must not exceed 128 characters')
    .custom((value: string) => {
      // Additional password strength checks beyond min length
      if (/^\s+$/.test(value)) {
        throw new Error('Password cannot consist only of whitespace');
      }
      return true;
    }),

  body('display_name')
    .optional({ nullable: true, checkFalsy: false })
    .isString()
    .withMessage('Display name must be a string')
    .trim()
    .isLength({ min: 1 })
    .withMessage('Display name must not be empty if provided')
    .isLength({ max: 255 })
    .withMessage('Display name must not exceed 255 characters')
    .matches(/^[^<>]*$/)
    .withMessage('Display name must not contain < or > characters'),
];

/**
 * Simple validation function for use directly in controllers.
 * Returns an array of error strings (empty = valid).
 */
export function validateRegister(data: { email: string; password: string; display_name?: string }): string[] {
  const errors: string[] = [];

  if (!data.email || typeof data.email !== 'string') {
    errors.push('Email is required');
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    errors.push('Must be a valid email address');
  }

  if (!data.password || typeof data.password !== 'string') {
    errors.push('Password is required');
  } else if (data.password.length < 8) {
    errors.push('Password must be at least 8 characters long');
  }

  if (data.display_name !== undefined && data.display_name !== null) {
    if (typeof data.display_name !== 'string') {
      errors.push('Display name must be a string');
    }
  }

  return errors;
}

export default registerValidator;