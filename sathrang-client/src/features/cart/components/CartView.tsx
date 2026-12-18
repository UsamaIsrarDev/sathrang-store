'use client';

import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { useCartPage } from '../hooks/useCartPage';
import { CartLineItem } from './CartLineItem';
import { CartSummary } from './CartSummary';

export function CartView() {
  const page = useCartPage();

  if (page.isLoading) {
    return (
      <p role="status" className="text-muted">
        Loading your cart…
      </p>
    );
  }

  if (page.loadError || !page.cart) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="text-danger">{page.loadError ?? 'Your cart could not be loaded.'}</p>
        <Button type="button" onClick={page.retry}>
          Try again
        </Button>
      </div>
    );
  }

  const { cart } = page;
  if (cart.items.length === 0) {
    return (
      <EmptyState
        title="Your cart is empty"
        description="Find something you like and it will wait for you here."
        action={{ href: '/', label: 'Shop now' }}
      />
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
      <div>
        {page.actionError && (
          <p role="alert" className="mb-4 rounded-sm bg-danger-bg px-3 py-2 text-sm text-danger">
            {page.actionError}
          </p>
        )}
        <ul className="divide-y divide-border">
          {cart.items.map((line) => (
            <CartLineItem
              key={line.id}
              line={line}
              currency={cart.currency}
              busy={page.busy}
              onQuantityChange={page.changeQuantity}
              onRemove={page.removeLine}
            />
          ))}
        </ul>
      </div>
      <CartSummary cart={cart} />
    </div>
  );
}
