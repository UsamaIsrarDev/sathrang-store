import type { Address, OrderAddress } from '@/features/addresses/types';
import type { AddressValues } from '@/features/addresses/schemas';
import { countryName } from '@/lib/countries';
import type { AddressChoice, CheckoutStep } from './types';

/** The radio value of "Use a new address". An address id is a UUID, so it never clashes. */
export const NEW_ADDRESS = 'new';

export const CHECKOUT_STEPS: { id: CheckoutStep; label: string }[] = [
  { id: 'address', label: 'Address' },
  { id: 'review', label: 'Review' },
  { id: 'payment', label: 'Payment' },
];

/** Which of the two addresses of an order a list of choices is for. */
export type AddressRole = 'shipping' | 'billing';

/**
 * Selected at first: the customer's default address for that role (shipping or billing),
 * else the first one, else a new one.
 */
export function initialSelection(addresses: Address[], role: AddressRole = 'shipping'): string {
  const preferred =
    addresses.find((address) => (role === 'billing' ? address.isDefaultBilling : address.isDefaultShipping)) ??
    addresses[0];
  return preferred?.id ?? NEW_ADDRESS;
}

/** The choice that is still valid: an id that is gone falls back to the first choice. */
export function resolveSelection(
  chosen: string | null,
  addresses: Address[],
  role: AddressRole = 'shipping',
): string {
  if (chosen === NEW_ADDRESS) return NEW_ADDRESS;
  if (chosen && addresses.some((address) => address.id === chosen)) return chosen;
  return initialSelection(addresses, role);
}

/**
 * The billing address to send. Billing to the same saved address as the shipping one is
 * the same as sending none, so it is left out (the API then bills to the shipping address).
 */
export function billingFor(
  shipping: AddressChoice,
  billing: AddressChoice | undefined,
): AddressChoice | undefined {
  if (!billing) return undefined;
  if (shipping.kind === 'saved' && billing.kind === 'saved' && shipping.addressId === billing.addressId) {
    return undefined;
  }
  return billing;
}

/**
 * The form values as the API wants them: trimmed, the country in capitals, and a
 * blank optional field left out (an empty string would fail the API's checks).
 */
export function toOrderAddress(values: AddressValues): OrderAddress {
  const address: OrderAddress = {
    fullName: values.fullName.trim(),
    line1: values.line1.trim(),
    city: values.city.trim(),
    postalCode: values.postalCode.trim(),
    country: values.country.trim().toUpperCase(),
  };
  const phone = values.phone.trim();
  const line2 = values.line2.trim();
  const region = values.region.trim();
  if (phone) address.phone = phone;
  if (line2) address.line2 = line2;
  if (region) address.region = region;
  return address;
}

/** The lines of an address for a card or a summary, without empty ones. The country is written out. */
export function addressLines(address: Address | OrderAddress): string[] {
  const place = [address.postalCode, address.city].filter(Boolean).join(' ');
  return [
    address.fullName,
    address.line1,
    address.line2,
    [place, address.region].filter(Boolean).join(', '),
    countryName(address.country),
  ].filter((line): line is string => Boolean(line));
}

/** An optional order note: blank means no note. */
export function cleanNote(note: string): string | undefined {
  return note.trim() || undefined;
}
