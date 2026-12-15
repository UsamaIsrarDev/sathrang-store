import {
  needsRefund,
  toAdminDetail,
  toAdminSummary,
  type AdminOrderRow,
} from './admin-order-view';

const address = {
  fullName: 'Anna Owner',
  phone: null,
  line1: '1 Main Street',
  line2: null,
  city: 'Berlin',
  region: null,
  postalCode: '10115',
  country: 'DE',
};

const row = (over: Partial<AdminOrderRow> = {}): AdminOrderRow => ({
  id: '00000000-0000-4000-8000-000000000001',
  number: 1042,
  status: 'PAID',
  email: 'anna@example.com',
  userId: '00000000-0000-4000-8000-0000000000aa',
  currency: 'EUR',
  totalCents: 2696,
  placedAt: new Date('2026-12-15T10:00:00Z'),
  updatedAt: new Date('2026-12-15T10:05:00Z'),
  subtotalCents: 2000,
  discountCents: 200,
  shippingCents: 500,
  taxCents: 396,
  shippingAddress: address,
  billingAddress: address,
  note: null,
  carrier: null,
  trackingNumber: null,
  coupon: { code: 'WELCOME10' },
  items: [
    {
      variantId: '00000000-0000-4000-8000-0000000000bb',
      productTitle: 'White Sage',
      variantTitle: '50 g',
      sku: 'SAGE-50',
      unitPriceCents: 1000,
      quantity: 2,
      totalCents: 2000,
    },
    {
      variantId: null,
      productTitle: 'Palo Santo',
      variantTitle: '3 sticks',
      sku: 'PALO-3',
      unitPriceCents: 500,
      quantity: 1,
      totalCents: 500,
    },
  ],
  payments: [
    {
      id: 'p2',
      provider: 'STRIPE',
      status: 'CAPTURED',
      amountCents: 2696,
      currency: 'EUR',
      providerRef: 'pi_2',
      createdAt: new Date('2026-12-15T10:02:00Z'),
    },
    {
      id: 'p1',
      provider: 'STRIPE',
      status: 'FAILED',
      amountCents: 2696,
      currency: 'EUR',
      providerRef: 'pi_1',
      createdAt: new Date('2026-12-15T10:01:00Z'),
    },
  ],
  statusHistory: [
    {
      status: 'PAID',
      note: 'Payment received',
      actor: null,
      createdAt: new Date('2026-12-15T10:02:00Z'),
    },
  ],
  ...over,
});

describe('admin order view', () => {
  it('summarises an order with units and a guest flag', () => {
    expect(toAdminSummary(row())).toEqual({
      id: '00000000-0000-4000-8000-000000000001',
      number: 1042,
      status: 'PAID',
      email: 'anna@example.com',
      guest: false,
      currency: 'EUR',
      totalCents: 2696,
      itemCount: 3,
      placedAt: new Date('2026-12-15T10:00:00Z'),
      needsRefund: false,
    });
    expect(toAdminSummary(row({ userId: null })).guest).toBe(true);
  });

  it('shows staff everything they need to act', () => {
    const detail = toAdminDetail(row());
    expect(detail).toMatchObject({
      couponCode: 'WELCOME10',
      itemCount: 3,
      allowedStatuses: ['PROCESSING', 'CANCELLED'],
    });
    expect(detail.history[0]).toEqual({
      status: 'PAID',
      note: 'Payment received',
      actor: null,
      createdAt: new Date('2026-12-15T10:02:00Z'),
    });
    expect(detail.items[1]!.variantId).toBeNull();
  });

  it('names who made a change, and leaves it empty for the system', () => {
    const detail = toAdminDetail(
      row({
        statusHistory: [
          {
            status: 'PAID',
            note: 'Payment received',
            actor: null,
            createdAt: new Date('2026-12-15T10:02:00Z'),
          },
          {
            status: 'CANCELLED',
            note: 'Out of stock',
            actor: {
              id: '00000000-0000-4000-8000-0000000000cc',
              email: 'sara@shop.example',
              firstName: 'Sara',
              lastName: 'Khan',
            },
            createdAt: new Date('2026-12-15T11:00:00Z'),
          },
        ],
      }),
    );
    expect(detail.history.map((h) => h.actor)).toEqual([
      null,
      {
        id: '00000000-0000-4000-8000-0000000000cc',
        email: 'sara@shop.example',
        name: 'Sara Khan',
      },
    ]);
  });

  it('shows the refund button only when a refund can be made now', () => {
    // PAID with a captured payment: cancel first.
    expect(toAdminDetail(row()).refundable).toBe(false);
    expect(toAdminDetail(row({ status: 'CANCELLED' })).refundable).toBe(true);
    expect(toAdminDetail(row({ status: 'DELIVERED' })).refundable).toBe(true);
    expect(
      toAdminDetail(
        row({
          status: 'CANCELLED',
          payments: [{ ...row().payments[0]!, status: 'REFUNDED' }],
        }),
      ).refundable,
    ).toBe(false);
  });

  it('lists payments oldest first, with the provider reference', () => {
    const { payments } = toAdminDetail(row());
    expect(payments.map((p) => p.providerRef)).toEqual(['pi_1', 'pi_2']);
  });

  it('leaves out the raw provider event', () => {
    const detail = toAdminDetail(
      row({
        payments: [
          {
            ...row().payments[0]!,
            rawEvent: { secret: 'x' },
          } as never,
        ],
      }),
    );
    expect(JSON.stringify(detail)).not.toContain('rawEvent');
    expect(JSON.stringify(detail)).not.toContain('secret');
  });

  it('has no coupon code when no coupon was used', () => {
    expect(toAdminDetail(row({ coupon: null })).couponCode).toBeNull();
  });

  describe('needsRefund', () => {
    it('is true for a cancelled order that was charged', () => {
      expect(needsRefund('CANCELLED', [{ status: 'CAPTURED' }])).toBe(true);
    });

    it('is false when nothing was charged, or it is already refunded', () => {
      expect(needsRefund('CANCELLED', [{ status: 'FAILED' }])).toBe(false);
      expect(needsRefund('CANCELLED', [{ status: 'REFUNDED' }])).toBe(false);
      expect(needsRefund('CANCELLED', [])).toBe(false);
    });

    it('is false for an order that is still going ahead', () => {
      expect(needsRefund('PAID', [{ status: 'CAPTURED' }])).toBe(false);
    });
  });
});
