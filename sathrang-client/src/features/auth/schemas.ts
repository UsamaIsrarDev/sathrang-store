import { z } from 'zod';

// Same limits as the API's DTOs.
const email = z.string().trim().pipe(z.email('Enter a valid email'));
const name = z.string().trim().min(1, 'Required').max(100);

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Required').max(128),
});

export const registerSchema = z.object({
  firstName: name,
  lastName: name,
  email,
  password: z.string().min(10, 'At least 10 characters').max(128),
});

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z
  .object({
    // Never trimmed: spaces are part of a password.
    newPassword: z.string().min(10, 'At least 10 characters').max(128),
    confirmPassword: z.string(),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The passwords do not match',
  });

export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;
