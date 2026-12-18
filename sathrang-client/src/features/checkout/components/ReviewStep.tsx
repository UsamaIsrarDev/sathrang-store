'use client';

import { Button } from '@/components/ui/Button';
import type { CheckoutDraft, Quote } from '../types';
import { CouponForm } from './CouponForm';
import { ShippingSummary } from './ShippingSummary';

type Props = {
  draft: CheckoutDraft;
  quote: Quote | undefined;
  currency: string;
  /** The totals are being recalculated, so they cannot be paid yet. */
  updating: boolean;
  couponCode: string | undefined;
  onEditAddress: () => void;
  onApplyCoupon: (code: string) => void;
  onRemoveCoupon: () => void;
  onContinue: () => void;
};

/** Step 2: look over where it goes and what it costs, and use a discount code. */
export function ReviewStep(props: Props) {
  const { quote, updating } = props;

  return (
    <div className="space-y-6">
      <ShippingSummary draft={props.draft} onEdit={props.onEditAddress} />
      <CouponForm
        appliedCode={props.couponCode}
        currency={quote?.currency ?? props.currency}
        onApplied={props.onApplyCoupon}
        onRemove={props.onRemoveCoupon}
      />
      <Button type="button" onClick={props.onContinue} disabled={!quote || updating}>
        Continue to payment
      </Button>
    </div>
  );
}
