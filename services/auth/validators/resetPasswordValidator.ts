import Joi from 'joi';
import { Request, Response, NextFunction } from 'express';

// Schema for POST /api/auth/reset-password/request
export const resetPasswordRequestSchema = Joi.object({
  email: Joi.string().email({ tlds: { allow: false } }).required().messages({
    'string.base': 'Email must be a string',
    'string.email': 'Email must be a valid email address',
    'any.required': 'Email is required',
  }),
});

// Schema for POST /api/auth/reset-password/confirm
export const resetPasswordConfirmSchema = Joi.object({
  token: Joi.string().min(1).required().messages({
    'string.base': 'Token must be a string',
    'string.min': 'Token must not be empty',
    'any.required': 'Token is required',
  }),
  new_password: Joi.string().min(8).required().messages({
    'string.base': 'Password must be a string',
    'string.min': 'Password must be at least 8 characters',
    'any.required': 'New password is required',
  }),
});

// Middleware: validates request body against resetPasswordRequestSchema
export function validateResetPasswordRequest(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const { error, value } = resetPasswordRequestSchema.validate(req.body, {
    abortEarly: false,
    stripUnknown: true,
  });

  if (error) {
    const errors = error.details.map((detail) => ({
      field: detail.path.join('.'),
      message: detail.message,
    }));
    res.status(400).json({
      error: 'Validation failed',
      code: 'VALIDATION_ERROR',
      details: errors,
    });
    return;
  }

  req.body = value;
  next();
}

/**
 * Simple validation function for use in controllers.
 */
export function validateResetPassword(data: { token: string; new_password: string }): string[] {
  const errors: string[] = [];

  if (!data.token || typeof data.token !== 'string') {
    errors.push('Token is required');
  }

  if (!data.new_password || typeof data.new_password !== 'string') {
    errors.push('New password is required');
  } else if (data.new_password.length < 8) {
    errors.push('Password must be at least 8 characters');
  }

  return errors;
}

// Middleware: validates request body against resetPasswordConfirmSchema
export function validateResetPasswordConfirm(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const { error, value } = resetPasswordConfirmSchema.validate(req.body, {
    abortEarly: false,
    stripUnknown: true,
  });

  if (error) {
    const errors = error.details.map((detail) => ({
      field: detail.path.join('.'),
      message: detail.message,
    }));
    res.status(400).json({
      error: 'Validation failed',
      code: 'VALIDATION_ERROR',
      details: errors,
    });
    return;
  }

  req.body = value;
  next();
}