'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Drawer } from '@/components/ui/Drawer';
import { Button } from '@/components/ui/Button';
import { formatPrice } from '@/lib/utils/format-price';
import { canCheckout, cartErrorMessage, lineProblem } from '../cart-state';
import { closeCartDrawer } from '../cart-ui';
import { useCart } from '../hooks/useCart';

const BUTTON = 'inline-flex min-h-11 w-full items-center justify-center rounded-md px-4 text-sm font-medium';

/** The cart in a panel: the lines, the subtotal, and two buttons. Changes are made on the cart page. */
export function CartDrawer({ open }: { open: boolean }) {
  const { cart, isLoading, error, refetch } = useCart();

  return (
    <Drawer open={open} onClose={closeCartDrawer} title="Your cart">
      {isLoading && (
        <p role="status" className="p-6 text-muted">
          Loading your cart…
        </p>
      )}

      {Boolean(error) && !cart && (
        <div role="alert" className="flex flex-col items-start gap-3 p-6">
          <p className="text-danger">{cartErrorMessage(error)}</p>
          <Button type="button" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      )}

      {cart && cart.items.length === 0 && <p className="p-6 text-muted">Your cart is empty.</p>}

      {cart && cart.items.length > 0 && (
        <>
          <ul className="flex-1 divide-y divide-border overflow-y-auto px-6">
            {cart.items.map((line) => {
              const problem = lineProblem(line);
              return (
                <li key={line.id} className="flex gap-3 py-4">
                  <div className="relative size-16 shrink-0 overflow-hidden rounded-md bg-surface">
                    {line.image && <Image src={line.image} alt="" fill sizes="64px" className="object-cover" />}
                  </div>
                  <div className="flex-1 space-y-1">
                    <Link
                      href={`/product/${line.productSlug}`}
                      onClick={closeCartDrawer}
                      className="text-sm font-medium hover:underline"
                    >
                      {line.productTitle}
                    </Link>
                    <p className="text-sm text-muted">{line.variantTitle}</p>
                    <p className="flex justify-between gap-2 text-sm">
                      <span>
                        {line.quantity} × {formatPrice(line.unitPriceCents, cart.currency)}
                      </span>
                      {line.available && <span className="font-medium">{formatPrice(line.lineTotalCents, cart.currency)}</span>}
                    </p>
                    {problem && <p className="text-sm text-warning">{problem}</p>}
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="space-y-3 border-t border-border p-6">
            <p className="flex justify-between font-medium">
              <span>Subtotal</span>
              <span>{formatPrice(cart.subtotalCents, cart.currency)}</span>
            </p>
            <p className="text-sm text-muted">Shipping and tax are calculated at checkout.</p>
            <Link
              href="/cart"
              onClick={closeCartDrawer}
              className={`${BUTTON} border border-border-strong hover:bg-surface`}
            >
              View cart
            </Link>
            {canCheckout(cart) ? (
              <Link
                href="/checkout"
                onClick={closeCartDrawer}
                className={`${BUTTON} bg-primary text-on-primary hover:bg-primary-hover`}
              >
                Checkout
              </Link>
            ) : (
              <>
                <span aria-disabled="true" className={`${BUTTON} bg-primary text-on-primary opacity-60`}>
                  Checkout
                </span>
                <p className="text-sm text-warning">Fix or remove the items marked above to check out.</p>
              </>
            )}
          </div>
        </>
      )}
    </Drawer>
  );
}
