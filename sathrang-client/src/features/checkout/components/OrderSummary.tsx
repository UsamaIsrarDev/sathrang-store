import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { isCartProblem, quoteErrorMessage } from '../quote-state';
import type { Quote } from '../types';
import { OrderLines } from './OrderLines';
import { OrderTotals } from './OrderTotals';

type Props = {
  quote: Quote | undefined;
  isLoading: boolean;
  /** The totals are being recalculated: the old ones are shown dimmed until then. */
  isUpdating: boolean;
  error: unknown;
  onRetry: () => void;
};

/** The order beside the steps (below them on a phone), with the totals from the API. */
export function OrderSummary({ quote, isLoading, isUpdating, error, onRetry }: Props) {
  return (
    <section
      aria-labelledby="order-summary-heading"
      aria-busy={isLoading || isUpdating}
      className="h-fit rounded-lg bg-surface p-6"
    >
      <h2 id="order-summary-heading" className="mb-3 text-xl">
        Your order
      </h2>

      {isLoading && (
        <p role="status" className="text-sm text-muted">
          Calculating your total…
        </p>
      )}

      {Boolean(error) && !quote && (
        <div role="alert" className="space-y-3 text-sm">
          <p className="text-danger">{quoteErrorMessage(error)}</p>
          {isCartProblem(error) ? (
            <Link href="/cart" className="inline-block text-primary underline">
              Back to your cart
            </Link>
          ) : (
            <Button type="button" onClick={onRetry}>
              Try again
            </Button>
          )}
        </div>
      )}

      {quote && (
        <div className={isUpdating ? 'opacity-60' : undefined}>
          <OrderLines items={quote.items} currency={quote.currency} />
          <div className="mt-4 border-t border-border pt-4">
            <OrderTotals quote={quote} />
          </div>
        </div>
      )}
    </section>
  );
}
