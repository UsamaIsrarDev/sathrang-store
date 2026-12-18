import { z } from 'zod';
import { addressSchema, emptyAddressValues, type AddressValues } from '@/features/addresses/schemas';

const email = z.string().trim().max(254).pipe(z.email('Enter a valid email'));
const note = z.string().trim().max(500, 'At most 500 characters');

/** A customer who picked a saved address: nothing to check but the note. */
export const savedAddressStepSchema = z.object({ note });
/** A customer who types a new address. */
export const newAddressStepSchema = addressSchema.extend({ note });
/** A guest: an email and an address. */
export const guestStepSchema = addressSchema.extend({ email, note });

/**
 * The schema for what the customer sees now: a guest or a customer with a new address
 * checks the address fields, a customer with a saved one only the note. A billing address
 * that is typed (it differs from the delivery address and is not a saved one) is checked
 * as well, in `billing`.
 */
export function stepSchemaFor(options: {
  isGuest: boolean;
  newShipping: boolean;
  typedBilling: boolean;
}): z.ZodObject<z.ZodRawShape> {
  const billing = { billing: addressSchema };
  if (options.isGuest) {
    return options.typedBilling ? guestStepSchema.extend(billing) : guestStepSchema;
  }
  if (options.newShipping) {
    return options.typedBilling ? newAddressStepSchema.extend(billing) : newAddressStepSchema;
  }
  return options.typedBilling ? savedAddressStepSchema.extend(billing) : savedAddressStepSchema;
}

/**
 * The form always holds every field, the billing address in `billing`; the schema in use
 * decides which ones count.
 */
export type AddressStepValues = z.infer<typeof guestStepSchema> & { billing: AddressValues };

export const emptyStepValues: AddressStepValues = {
  ...emptyAddressValues,
  email: '',
  note: '',
  billing: { ...emptyAddressValues },
};
