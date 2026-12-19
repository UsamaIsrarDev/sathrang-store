import { z } from 'zod';
import { parseTypedOrderNumber } from './track-order';

/**
 * The number stays text in the form, because that is what an input holds. The API has the
 * same limits: a whole number from 1 to 2147483647, and an email of up to 254 characters.
 */
export const trackOrderSchema = z.object({
  number: z
    .string()
    .trim()
    .refine((value) => parseTypedOrderNumber(value) !== null, 'Enter the order number, for example 1042'),
  email: z.string().trim().max(254).pipe(z.email('Enter a valid email')),
});

export type TrackOrderValues = z.infer<typeof trackOrderSchema>;
