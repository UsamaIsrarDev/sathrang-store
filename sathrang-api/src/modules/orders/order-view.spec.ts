import {
  isCancellable,
  statusTimeline,
  toDetail,
  toSummary,
  toTracking,
  type OrderRow,
} from './order-view';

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

const row = (over: Partial<OrderRow> = {}): OrderRow => ({
  number: 1042,
  status: 'PENDING_PAYMENT',
  currency: 'EUR',
  totalCents: 2696,
  placedAt: new Date('2026-12-15T10:00:00Z'),
  email: 'anna@example.com',
  subtotalCents: 2000,
  discountCents: 200,
  shippingCents: 500,
  taxCents: 396,
  shippingAddress: address,
  billingAddress: address,
  note: null,
  carrier: null,
  trackingNumber: null,
  items: [
    {
      productTitle: 'White Sage',
      variantTitle: '50 g',
      sku: 'SAGE-50',
      unitPriceCents: 1000,
      quantity: 2,
      totalCents: 2000,
    },
    {
      productTitle: 'Palo Santo',
      variantTitle: '3 sticks',
      sku: 'PALO-3',
      unitPriceCents: 800,
      quantity: 1,
      totalCents: 800,
    },
  ],
  payments: [
    {
      provider: 'STRIPE',
      status: 'FAILED',
      createdAt: new Date('2026-12-15T10:00:00Z'),
    },
    {
      provider: 'STRIPE',
      status: 'PENDING',
      createdAt: new Date('2026-12-15T10:05:00Z'),
    },
  ],
  statusHistory: [
    { status: 'PENDING_PAYMENT', createdAt: new Date('2026-12-15T10:00:00Z') },
  ],
  ...over,
});

describe('toSummary', () => {
  it('counts units, not lines', () => {
    expect(toSummary({ ...row(), items: row().items })).toEqual({
      number: 1042,
      status: 'PENDING_PAYMENT',
      currency: 'EUR',
      totalCents: 2696,
      itemCount: 3,
      placedAt: new Date('2026-12-15T10:00:00Z'),
    });
  });
});

describe('toDetail', () => {
  it('shows the newest payment attempt, with nothing to pay with', () => {
    const detail = toDetail(row());
    expect(detail.payment).toEqual({ provider: 'STRIPE', status: 'PENDING' });
    expect(JSON.stringify(detail)).not.toMatch(
      /providerRef|clientSecret|rawEvent/,
    );
  });

  it('has no payment when there is none', () => {
    expect(toDetail(row({ payments: [] })).payment).toBeNull();
  });

  it('keeps the totals, the items and the addresses', () => {
    const detail = toDetail(row());
    expect(detail).toMatchObject({
      subtotalCents: 2000,
      discountCents: 200,
      shippingCents: 500,
      taxCents: 396,
      email: 'anna@example.com',
      shippingAddress: address,
      billingAddress: address,
    });
    expect(detail.items).toHaveLength(2);
  });

  it('gives each status and when it was reached, without notes', () => {
    const detail = toDetail(
      row({
        statusHistory: [
          {
            status: 'PENDING_PAYMENT',
            createdAt: new Date('2026-12-15T10:00:00Z'),
            note: 'internal',
          } as OrderRow['statusHistory'][number],
        ],
      }),
    );
    expect(detail.history).toEqual([
      {
        status: 'PENDING_PAYMENT',
        createdAt: new Date('2026-12-15T10:00:00Z'),
      },
    ]);
  });

  it('says whether the customer can still cancel', () => {
    expect(toDetail(row()).cancellable).toBe(true);
    expect(toDetail(row({ status: 'PAID' })).cancellable).toBe(false);
  });
});

describe('isCancellable', () => {
  it.each([
    ['PENDING_PAYMENT', true],
    ['PAID', false],
    ['PROCESSING', false],
    ['SHIPPED', false],
    ['DELIVERED', false],
    ['CANCELLED', false],
    ['REFUNDED', false],
  ] as const)('%s: %s', (status, expected) => {
    expect(isCancellable(status)).toBe(expected);
  });
});

describe('toTracking', () => {
  it('shows where the order is and what is in it, and nothing personal', () => {
    const tracked = toTracking(
      row({ status: 'SHIPPED', carrier: 'DHL', trackingNumber: 'JD014600' }),
    );
    expect(tracked).toMatchObject({
      number: 1042,
      status: 'SHIPPED',
      itemCount: 3,
      carrier: 'DHL',
      trackingNumber: 'JD014600',
      items: [
        { productTitle: 'White Sage', variantTitle: '50 g', quantity: 2 },
        { productTitle: 'Palo Santo', variantTitle: '3 sticks', quantity: 1 },
      ],
    });
    const text = JSON.stringify(tracked);
    expect(text).not.toMatch(/anna@example|Main Street|Berlin|SAGE-50/);
    expect(tracked).not.toHaveProperty('email');
    expect(tracked).not.toHaveProperty('shippingAddress');
    expect(tracked).not.toHaveProperty('payment');
    expect(tracked).not.toHaveProperty('note');
  });
});

describe('statusTimeline', () => {
  const at = (minute: number) => new Date(Date.UTC(2026, 11, 15, 10, minute));

  it('keeps each status once, with when it was reached', () => {
    expect(
      statusTimeline([
        { status: 'PENDING_PAYMENT', createdAt: at(0) },
        { status: 'PAID', createdAt: at(1) },
        { status: 'CANCELLED', createdAt: at(2) },
      ]),
    ).toEqual([
      { status: 'PENDING_PAYMENT', createdAt: at(0) },
      { status: 'PAID', createdAt: at(1) },
      { status: 'CANCELLED', createdAt: at(2) },
    ]);
  });

  it('hides the row that only records a refund of a cancelled order', () => {
    expect(
      statusTimeline([
        { status: 'PAID', createdAt: at(1) },
        { status: 'CANCELLED', createdAt: at(2) },
        { status: 'CANCELLED', createdAt: at(3) },
      ]),
    ).toEqual([
      { status: 'PAID', createdAt: at(1) },
      { status: 'CANCELLED', createdAt: at(2) },
    ]);
  });

  it('is empty for an empty history', () => {
    expect(statusTimeline([])).toEqual([]);
  });
});
