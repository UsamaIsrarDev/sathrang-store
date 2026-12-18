import { CHECKOUT_STEPS } from '../checkout-state';
import type { CheckoutStep } from '../types';

/** Where the customer is: done steps, the current one, and what is still to come. */
export function CheckoutSteps({ current }: { current: CheckoutStep }) {
  const currentIndex = CHECKOUT_STEPS.findIndex((step) => step.id === current);

  return (
    <ol aria-label="Checkout steps" className="mb-8 flex gap-6 text-sm">
      {CHECKOUT_STEPS.map((step, index) => (
        <li
          key={step.id}
          aria-current={index === currentIndex ? 'step' : undefined}
          className={index === currentIndex ? 'font-medium text-primary' : index < currentIndex ? '' : 'text-muted'}
        >
          {index + 1}. {step.label}
          {index < currentIndex && <span className="sr-only"> (done)</span>}
        </li>
      ))}
    </ol>
  );
}
