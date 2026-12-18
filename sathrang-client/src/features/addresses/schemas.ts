import { z } from 'zod';
import { isCountryCode } from '@/lib/countries';

// The same limits as the API's address DTOs.
const PHONE = /^\+?[0-9 ()-]{6,20}$/;

const required = (max: number) =>
  z.string().trim().min(1, 'Required').max(max, `At most ${max} characters`);
// An empty input means "left blank". `toOrderAddress` leaves such a field out.
const optional = (max: number) => z.string().trim().max(max, `At most ${max} characters`);

export const addressSchema = z.object({
  fullName: required(100),
  phone: z
    .string()
    .trim()
    .refine((value) => value === '' || PHONE.test(value), 'Enter a valid phone number, for example +39 333 1234567'),
  line1: required(200),
  line2: optional(200),
  city: required(100),
  region: optional(100),
  postalCode: required(20),
  // The API accepts only real country codes and answers `422` on this field for the rest.
  // The dropdown offers exactly those, so this only catches "nothing chosen".
  country: z.string().trim().refine(isCountryCode, 'Choose a country'),
});

export type AddressValues = z.infer<typeof addressSchema>;

/** The form of the account page: an address with a label and the two defaults. */
export const accountAddressSchema = addressSchema.extend({
  label: optional(50),
  // A checkbox that is disabled (the address is already the default) gives no value.
  isDefaultShipping: z.boolean().optional(),
  isDefaultBilling: z.boolean().optional(),
});

export type AccountAddressValues = z.infer<typeof accountAddressSchema>;

export const emptyAddressValues: AddressValues = {
  fullName: '',
  phone: '',
  line1: '',
  line2: '',
  city: '',
  region: '',
  postalCode: '',
  country: '',
};
