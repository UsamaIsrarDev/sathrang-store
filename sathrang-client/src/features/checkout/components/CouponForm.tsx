'use client';

import type { FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useApplyCoupon } from '../hooks/useApplyCoupon';

type Props = {
  /** The code that is applied now, if any. */
  appliedCode: string | undefined;
  currency: string;
  onApplied: (code: string) => void;
  onRemove: () => void;
};

export function CouponForm({ appliedCode, currency, onApplied, onRemove }: Props) {
  const coupon = useApplyCoupon(currency, onApplied);

  if (appliedCode) {
    return (
      <section aria-labelledby="coupon-heading" className="rounded-lg bg-surface p-6">
        <h2 id="coupon-heading" className="text-xl">
          Discount code
        </h2>
        <p role="status" className="mt-2 flex items-center justify-between gap-4 text-sm">
          <span>
            Code <strong>{appliedCode}</strong> is applied.
          </span>
          <button type="button" onClick={onRemove} className="text-primary underline">
            Remove
          </button>
        </p>
      </section>
    );
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    coupon.apply();
  };

  return (
    <section aria-labelledby="coupon-heading" className="rounded-lg bg-surface p-6">
      <h2 id="coupon-heading" className="mb-3 text-xl">
        Discount code
      </h2>
      <form onSubmit={submit} noValidate className="flex items-start gap-3">
        <div className="flex-1">
          <Input
            label="Code"
            autoComplete="off"
            autoCapitalize="characters"
            maxLength={32}
            value={coupon.input}
            onChange={(event) => coupon.change(event.target.value)}
            error={coupon.error ?? undefined}
          />
        </div>
        <Button type="submit" loading={coupon.applying} className="mt-6">
          Apply
        </Button>
      </form>
    </section>
  );
}
