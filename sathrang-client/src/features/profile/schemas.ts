import { z } from 'zod';
import { isCountryCode } from '@/lib/countries';

// The same limits as the API's DTOs.
const PHONE = /^\+?[0-9 ()-]{6,20}$/;
const name = z.string().trim().min(1, 'Required').max(100, 'At most 100 characters');

export const profileSchema = z.object({
  firstName: name,
  lastName: name,
  // An empty input means "none". The API accepts `null` for it.
  phone: z
    .string()
    .trim()
    .refine((value) => value === '' || PHONE.test(value), 'Enter a valid phone number, for example +39 333 1234567'),
  // The API accepts only real country codes and answers `422` on this field for the rest.
  country: z
    .string()
    .trim()
    .refine((value) => value === '' || isCountryCode(value), 'Choose a country'),
});

export type ProfileValues = z.infer<typeof profileSchema>;

export const passwordSchema = z
  .object({
    // Only "not empty", like login: an older account may have a shorter password.
    currentPassword: z.string().min(1, 'Required').max(128),
    newPassword: z.string().min(10, 'At least 10 characters').max(128),
    confirmPassword: z.string(),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The passwords do not match',
  })
  .refine((values) => values.newPassword !== values.currentPassword, {
    path: ['newPassword'],
    message: 'Use a different password from the current one',
  });

export type PasswordValues = z.infer<typeof passwordSchema>;

export const emptyPasswordValues: PasswordValues = { currentPassword: '', newPassword: '', confirmPassword: '' };
