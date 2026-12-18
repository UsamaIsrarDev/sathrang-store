import { ApiError } from '@/lib/api/api-error';
import type { AccountAddressValues } from './schemas';
import { emptyAddressValues } from './schemas';
import type { Address, AddressInput, AddressPatch } from './types';

/** The API refuses the 21st address. */
export const ADDRESS_LIMIT = 20;

export const emptyAccountValues: AccountAddressValues = {
  ...emptyAddressValues,
  label: '',
  isDefaultShipping: false,
  isDefaultBilling: false,
};

/** The form filled with a saved address. A part the address does not have is an empty input. */
export function valuesFromAddress(address: Address): AccountAddressValues {
  return {
    label: address.label ?? '',
    fullName: address.fullName,
    phone: address.phone ?? '',
    line1: address.line1,
    line2: address.line2 ?? '',
    city: address.city,
    region: address.region ?? '',
    postalCode: address.postalCode,
    country: address.country,
    isDefaultShipping: address.isDefaultShipping,
    isDefaultBilling: address.isDefaultBilling,
  };
}

const blankToUndefined = (value: string) => value.trim() || undefined;

/** `POST /me/addresses`: a blank part is left out, a default flag is sent only when ticked. */
export function toCreateBody(values: AccountAddressValues): AddressInput {
  return {
    fullName: values.fullName.trim(),
    line1: values.line1.trim(),
    city: values.city.trim(),
    postalCode: values.postalCode.trim(),
    country: values.country.trim().toUpperCase(),
    label: blankToUndefined(values.label),
    phone: blankToUndefined(values.phone),
    line2: blankToUndefined(values.line2),
    region: blankToUndefined(values.region),
    ...(values.isDefaultShipping && { isDefaultShipping: true }),
    ...(values.isDefaultBilling && { isDefaultBilling: true }),
  };
}

/**
 * `PATCH /me/addresses/:id`. A part that was emptied is `null`, which clears it. A default
 * flag is sent only when it is newly ticked: `false` on the current default is a `422`, and
 * a default is given up only by making another address the default.
 */
export function toUpdateBody(values: AccountAddressValues, current: Address): AddressPatch {
  return {
    fullName: values.fullName.trim(),
    line1: values.line1.trim(),
    city: values.city.trim(),
    postalCode: values.postalCode.trim(),
    country: values.country.trim().toUpperCase(),
    label: blankToUndefined(values.label) ?? null,
    phone: blankToUndefined(values.phone) ?? null,
    line2: blankToUndefined(values.line2) ?? null,
    region: blankToUndefined(values.region) ?? null,
    ...(values.isDefaultShipping && !current.isDefaultShipping && { isDefaultShipping: true }),
    ...(values.isDefaultBilling && !current.isDefaultBilling && { isDefaultBilling: true }),
  };
}

/** Why an address cannot be deleted now, or null when it can. */
export function deleteBlockedReason(address: Address, total: number): string | null {
  if (total > 1 && (address.isDefaultShipping || address.isDefaultBilling)) {
    return 'Make another address the default before deleting this one.';
  }
  return null;
}

export const canAddAddress = (total: number): boolean => total < ADDRESS_LIMIT;

/** A short name for an address in a title or a question: its label, or else the street and the city. */
export function addressName(address: Address): string {
  return address.label?.trim() || `${address.line1}, ${address.city}`;
}

/** The sentence to show when saving, changing or deleting an address fails. */
export function addressErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.';
  if (error.statusCode === 409 && error.error === 'ADDRESS_LIMIT_REACHED') {
    return `You can save up to ${ADDRESS_LIMIT} addresses. Delete one to add another.`;
  }
  if (error.statusCode === 409 && error.error === 'ADDRESS_IS_DEFAULT') {
    return 'Make another address the default before deleting this one.';
  }
  if (error.statusCode === 404) return 'This address no longer exists. The list has been refreshed.';
  if (error.statusCode === 0) return 'We could not reach the server. Check your connection and try again.';
  return error.message;
}
