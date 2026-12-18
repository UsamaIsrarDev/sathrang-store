import type { OrderAddress } from '@/features/addresses/types';

/**
 * Where the order goes. A customer always sends a saved address (a new one is saved
 * first). A guest has none saved, so the address travels inside the order.
 */
export type ShippingChoice =
  | { kind: 'saved'; addressId: string }
  | { kind: 'inline'; address: OrderAddress };

/** What the customer decided so far. Each step adds to it; `POST /checkout` sends it. */
export type CheckoutDraft = {
  shipping: ShippingChoice;
  /** Only a guest gives one: a customer's account email is the default. */
  email?: string;
  note?: string;
};

export type CheckoutStep = 'address' | 'review' | 'payment';
