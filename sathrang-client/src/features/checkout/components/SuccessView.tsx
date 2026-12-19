'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { useOrderProgress } from '@/features/orders/hooks/useOrderProgress';
import { parseOrderNumber, paymentOutcome, PROCESSING_PATH } from '@/features/orders/order-state';
import { formatPrice } from '@/lib/utils/format-price';

/** The thank you page. It shows an order only when the API says it is paid. */
export function SuccessView() {
  const router = useRouter();
  const number = parseOrderNumber(useSearchParams().get('order'));
  const progress = useOrderProgress(number, false);
  const { order } = progress;
  const outcome = order ? paymentOutcome(order.status) : null;

  // Typing the address by hand must not show a thank you for an unpaid order.
  useEffect(() => {
    if (number !== null && outcome === 'waiting') router.replace(PROCESSING_PATH(number));
  }, [number, outcome, router]);

  if (number === null) {
    return (
      <EmptyState
        title="We could not find that order"
        description="The link is missing an order number."
        action={{ href: '/', label: 'Continue shopping' }}
      />
    );
  }

  if (progress.isSettingUp) {
    return (
      <p role="status" className="text-muted">
        Loading your order…
      </p>
    );
  }

  if (progress.cannotRead || (progress.error && !order)) {
    return (
      <div className="space-y-4">
        <p>
          We cannot show this order here. If you paid, your confirmation email has the details, and you can
          follow the order on the{' '}
          <Link href="/track-order" className="text-primary underline">
            track order page
          </Link>
          .
        </p>
        {progress.error && (
          <Button type="button" onClick={progress.refetch}>
            Try again
          </Button>
        )}
      </div>
    );
  }

  if (!order || outcome === 'waiting') {
    return (
      <p role="status" className="text-muted">
        Loading your order…
      </p>
    );
  }

  if (outcome === 'closed') {
    return (
      <EmptyState
        title="This order is closed"
        description="It was cancelled or refunded."
        action={{ href: '/', label: 'Continue shopping' }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby="thanks-heading" className="rounded-lg bg-surface p-6">
        <h2 id="thanks-heading" className="text-2xl">
          Thank you for your order
        </h2>
        <p className="mt-2">Order number #{order.number}</p>
        {progress.contactEmail && (
          <p className="mt-1 text-sm text-muted">
            A confirmation is on its way to {progress.contactEmail}.
          </p>
        )}
      </section>

      <section aria-labelledby="summary-heading" className="rounded-lg bg-surface p-6">
        <h2 id="summary-heading" className="mb-3 text-xl">
          Your order
        </h2>
        <ul className="divide-y divide-border">
          {order.items.map((item) => (
            <li key={`${item.productTitle}-${item.variantTitle}`} className="py-3 text-sm">
              <p className="font-medium">{item.productTitle}</p>
              <p className="text-muted">
                {item.variantTitle} · Qty {item.quantity}
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-3 flex justify-between border-t border-border pt-3 font-medium">
          <span>Total</span>
          <span>{formatPrice(order.totalCents, order.currency)}</span>
        </p>
      </section>

      <p className="flex flex-wrap gap-4">
        {progress.isCustomer && (
          <Link href={`/account/orders/${order.number}`} className="underline">
            View your order
          </Link>
        )}
        <Link href="/" className="underline">
          Continue shopping
        </Link>
      </p>
    </div>
  );
}
