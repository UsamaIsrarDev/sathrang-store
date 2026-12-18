import Link from 'next/link';
import { formatPrice } from '@/lib/utils/format-price';
import { canCheckout } from '../cart-state';
import type { Cart } from '../types';

const checkoutClass =
  'inline-flex min-h-11 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover';

export function CartSummary({ cart }: { cart: Cart }) {
  return (
    <section aria-labelledby="summary-heading" className="rounded-lg bg-surface p-6">
      <h2 id="summary-heading" className="text-xl">
        Summary
      </h2>
      <p className="mt-4 flex justify-between font-medium">
        <span>Subtotal</span>
        <span>{formatPrice(cart.subtotalCents, cart.currency)}</span>
      </p>
      <p className="mt-1 text-sm text-muted">Shipping and tax are calculated at checkout.</p>

      <div className="mt-6">
        {canCheckout(cart) ? (
          <Link href="/checkout" className={checkoutClass}>
            Checkout
          </Link>
        ) : (
          <>
            <span aria-disabled="true" className={`${checkoutClass} opacity-60`}>
              Checkout
            </span>
            <p className="mt-2 text-sm text-warning">
              Fix or remove the items marked above to check out.
            </p>
          </>
        )}
      </div>
      <p className="mt-4 text-center text-sm">
        <Link href="/" className="underline">
          Continue shopping
        </Link>
      </p>
    </section>
  );
}
