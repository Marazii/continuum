import { z } from 'zod';
import { SUPPORTED_FILE_TYPES, MAX_FILE_SIZE_BYTES } from './types';

export const signupSchema = z
  .object({
    name: z
      .string()
      .min(2, 'Name must be at least 2 characters')
      .max(100, 'Name must be at most 100 characters'),
    email: z.string().email('Invalid email address'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Z]/, 'Must contain an uppercase letter')
      .regex(/[0-9]/, 'Must contain a number'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const connectModelSchema = z.object({
  modelType: z.enum(['chatgpt', 'claude', 'gemini', 'perplexity'], {
    errorMap: () => ({
      message: 'Please select a supported model type',
    }),
  }),
  displayName: z
    .string()
    .min(1, 'Display name is required')
    .max(60, 'Display name must be at most 60 characters'),
});

export const fileUploadSchema = z.object({
  file: z
    .instanceof(File, { message: 'Please select a file to upload' })
    .refine(
      (f) => SUPPORTED_FILE_TYPES.includes(f.type as (typeof SUPPORTED_FILE_TYPES)[number]),
      'Unsupported file type. Accepted: JSON, TXT, ZIP'
    )
    .refine(
      (f) => f.size <= MAX_FILE_SIZE_BYTES,
      `File exceeds 50MB limit`
    ),
});

export type SignupFormValues = z.infer<typeof signupSchema>;
export type ConnectModelFormValues = z.infer<typeof connectModelSchema>;
export type FileUploadFormValues = z.infer<typeof fileUploadSchema>;