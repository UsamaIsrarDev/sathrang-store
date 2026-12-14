import { FieldValidationException } from '../../common/exceptions/field-validation.exception';

/**
 * The most units one variant can hold. It is the same limit as the opening
 * stock of a new variant, and far below what a PostgreSQL integer can store.
 */
export const MAX_STOCK = 1_000_000;

/**
 * The types staff may write by hand. `SALE` and `RESERVATION_RELEASE` belong
 * to orders: writing them here would make the history say a sale happened that
 * no order knows about.
 */
export const MANUAL_TYPES = ['ADJUSTMENT', 'PURCHASE', 'RETURN'] as const;
export type ManualType = (typeof MANUAL_TYPES)[number];

/** Rules for one manual stock change that depend on the type. */
export function assertAdjustment(
  type: ManualType,
  quantity: number,
  note: string | null | undefined,
): void {
  if (quantity === 0) {
    throw new FieldValidationException('quantity', 'quantity cannot be 0');
  }
  if (type !== 'ADJUSTMENT' && quantity < 0) {
    throw new FieldValidationException(
      'quantity',
      `${type} adds stock: use a positive quantity, or ADJUSTMENT to remove stock`,
    );
  }
  // An adjustment is a correction, and a correction without a reason cannot
  // be audited later.
  if (type === 'ADJUSTMENT' && !note) {
    throw new FieldValidationException(
      'note',
      'Say why the stock changed (for example "Damaged")',
    );
  }
}

/** The message for a change that would leave the stock outside 0..MAX_STOCK. */
export function outOfRangeMessage(quantity: number, stock: number): string {
  return quantity < 0
    ? `Only ${stock} in stock, so ${-quantity} cannot be removed`
    : `Stock cannot go above ${MAX_STOCK} (now ${stock})`;
}
