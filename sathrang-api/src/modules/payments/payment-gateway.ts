/** What the rest of the API understands from a payment provider's webhook. */
export type PaymentEvent =
  | {
      kind: 'succeeded';
      eventId: string;
      ref: string;
      amountCents: number;
      currency: string;
    }
  | { kind: 'failed'; eventId: string; ref: string; reason: string | null }
  | { kind: 'refunded'; eventId: string; ref: string }
  // A valid event we do not act on (a partial refund, an event type we did not
  // ask for). It still gets `200`, or the provider would send it again.
  | { kind: 'ignored'; eventId: string; type: string };

/** A short, safe record of a webhook, kept on the payment for support. */
export interface EventSummary {
  id: string;
  type: string;
  created: number;
  [key: string]: string | number | null;
}

export interface VerifiedEvent {
  event: PaymentEvent;
  summary: EventSummary;
}

export interface NewPayment {
  paymentId: string;
  orderNumber: number;
  amountCents: number;
  currency: string;
}

export interface StartedPayment {
  /** The provider's id for this payment (the Stripe PaymentIntent id). */
  ref: string;
  /** What the browser needs to confirm the payment with the provider's SDK. */
  clientSecret: string;
}

/**
 * The payment provider, as the API needs it. The rest of the API only knows
 * this contract, so Stripe can be swapped (or faked in a test) without
 * touching it, and PayPal can be added next to it.
 */
export abstract class PaymentGateway {
  /** Can a payment be started? False without an API key. */
  abstract canCharge(): boolean;

  /** Can a webhook be verified? False without a signing secret. */
  abstract canVerifyWebhooks(): boolean;

  /** Starts a payment. A repeated call for the same `paymentId` is safe. */
  abstract start(payment: NewPayment): Promise<StartedPayment>;

  /**
   * Stops a payment that nobody should complete any more, so the customer can
   * no longer pay it. Never throws. `true` means it can no longer be paid
   * (cancelled now, or already cancelled); `false` means it could not be
   * cancelled: the provider is down, or the payment has just gone through.
   */
  abstract cancel(ref: string): Promise<boolean>;

  /**
   * Gives the whole payment back to the customer. `key` makes a repeated call
   * for the same payment safe (a double click, a retry). A payment that is
   * already refunded counts as done. When the provider cannot do it, the error
   * is `502` and nothing was refunded.
   */
  abstract refund(ref: string, key: string): Promise<void>;

  /**
   * Checks the signature over the exact bytes that were received, and reads the
   * event. An invalid or missing signature is `400`; no signing secret is `503`.
   */
  abstract verify(
    rawBody: Buffer | undefined,
    signature: string | undefined,
  ): VerifiedEvent;
}
