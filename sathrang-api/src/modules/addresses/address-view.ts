import type { Address } from '../../generated/prisma/client';

/** An address as a client sees it: no owner id and no timestamps. */
export type AddressView = Omit<Address, 'userId' | 'createdAt' | 'updatedAt'>;

export function toAddressView(address: Address): AddressView {
  return {
    id: address.id,
    label: address.label,
    fullName: address.fullName,
    phone: address.phone,
    line1: address.line1,
    line2: address.line2,
    city: address.city,
    region: address.region,
    postalCode: address.postalCode,
    country: address.country,
    isDefaultShipping: address.isDefaultShipping,
    isDefaultBilling: address.isDefaultBilling,
  };
}
