import { NotFoundException } from '@nestjs/common';
import { FieldValidationException } from '../../common/exceptions/field-validation.exception';

/** The address fields an order keeps. */
export interface OrderAddress {
  fullName: string;
  phone?: string | null;
  line1: string;
  line2?: string | null;
  city: string;
  region?: string | null;
  postalCode: string;
  country: string;
}

/** What is stored on the order: a copy, with every field present. */
export type AddressSnapshot = {
  fullName: string;
  phone: string | null;
  line1: string;
  line2: string | null;
  city: string;
  region: string | null;
  postalCode: string;
  country: string;
};

export type AddressChoice =
  { kind: 'saved'; id: string } | { kind: 'new'; address: OrderAddress };

/**
 * A copy of the address as it is at purchase time. It takes only the fields
 * listed here, so a saved address (with its owner and flags) and a typed one
 * give the same snapshot.
 */
export function snapshotOf(address: OrderAddress): AddressSnapshot {
  return {
    fullName: address.fullName,
    phone: address.phone ?? null,
    line1: address.line1,
    line2: address.line2 ?? null,
    city: address.city,
    region: address.region ?? null,
    postalCode: address.postalCode,
    country: address.country,
  };
}

/**
 * Either the id of a saved address or an address typed into the request,
 * never both. `null` means the client sent neither.
 */
export function chooseAddress(
  field: 'shippingAddress' | 'billingAddress',
  savedId: string | undefined,
  typed: OrderAddress | undefined,
): AddressChoice | null {
  if (savedId !== undefined && typed !== undefined) {
    throw new FieldValidationException(
      field,
      'Send either a saved address id or an address, not both',
    );
  }
  if (savedId !== undefined) return { kind: 'saved', id: savedId };
  if (typed !== undefined) return { kind: 'new', address: typed };
  return null;
}

/**
 * The contact email of an order: the one in the request, or else the account's.
 * A guest has no account, so the email is required.
 */
export function orderEmail(
  accountEmail: string | undefined,
  sent: string | undefined,
): string {
  const email = sent ?? accountEmail;
  if (!email) {
    throw new FieldValidationException(
      'email',
      'An email is needed to send the order confirmation',
    );
  }
  return email;
}

/** Someone else's address, and every address of a guest, is simply not found. */
export const addressNotFound = () => new NotFoundException('Address not found');
