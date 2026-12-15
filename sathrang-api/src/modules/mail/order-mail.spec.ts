import {
  buildOrderMail,
  formatMoney,
  shouldSend,
  type OrderMailData,
} from './order-mail';

const order: OrderMailData = {
  number: 1042,
  status: 'PAID',
  currency: 'EUR',
  subtotalCents: 2000,
  discountCents: 0,
  shippingCents: 500,
  taxCents: 550,
  totalCents: 3050,
  shippingAddress: {
    fullName: 'Anna Owner',
    phone: null,
    line1: '1 Main Street',
    line2: null,
    city: 'Berlin',
    region: null,
    postalCode: '10115',
    country: 'DE',
  },
  carrier: 'DHL',
  trackingNumber: 'JD01',
  items: [
    {
      productTitle: 'Cedar soap',
      variantTitle: '50 g',
      unitPriceCents: 1000,
      quantity: 2,
      totalCents: 2000,
    },
  ],
};

describe('formatMoney', () => {
  it('writes cents as a currency amount', () => {
    expect(formatMoney(3050, 'EUR')).toBe('€30.50');
    expect(formatMoney(5, 'USD')).toBe('$0.05');
  });
});

describe('shouldSend', () => {
  it('confirms an order that is paid or further along', () => {
    for (const status of [
      'PAID',
      'PROCESSING',
      'SHIPPED',
      'DELIVERED',
    ] as const) {
      expect(shouldSend('order-paid', status)).toBe(true);
    }
  });

  it('does not confirm an order that was cancelled or refunded meanwhile', () => {
    for (const status of [
      'PENDING_PAYMENT',
      'CANCELLED',
      'REFUNDED',
    ] as const) {
      expect(shouldSend('order-paid', status)).toBe(false);
    }
  });

  it('sends shipping news only for a shipped or delivered order', () => {
    for (const type of ['order-shipped', 'tracking-corrected'] as const) {
      expect(shouldSend(type, 'SHIPPED')).toBe(true);
      expect(shouldSend(type, 'DELIVERED')).toBe(true);
      expect(shouldSend(type, 'PAID')).toBe(false);
      expect(shouldSend(type, 'REFUNDED')).toBe(false);
    }
  });
});

describe('buildOrderMail', () => {
  describe('order-paid', () => {
    const mail = buildOrderMail('order-paid', order);

    it('puts only the order number in the subject', () => {
      expect(mail.subject).toBe('Your Sathrang order #1042 is confirmed');
    });

    it('lists the items, the totals and where it goes', () => {
      expect(mail.text).toContain('Hello Anna Owner,');
      expect(mail.text).toContain('- 2 x Cedar soap (50 g): €20.00');
      expect(mail.text).toContain('Shipping: €5.00');
      expect(mail.text).toContain('Tax: €5.50');
      expect(mail.text).toContain('Total: €30.50');
      expect(mail.text).toContain('1 Main Street');
      expect(mail.text).toContain('10115 Berlin');
    });

    it('shows a discount and tax only when there are some', () => {
      expect(mail.text).not.toContain('Discount');
      const discounted = buildOrderMail('order-paid', {
        ...order,
        discountCents: 300,
        taxCents: 0,
      });
      expect(discounted.text).toContain('Discount: -€3.00');
      expect(discounted.text).not.toContain('Tax:');
    });

    it('adds the region and the second address line when there are any', () => {
      const text = buildOrderMail('order-paid', {
        ...order,
        shippingAddress: {
          ...order.shippingAddress,
          line2: 'Flat 4',
          region: 'Berlin',
        },
      }).text;
      expect(text).toContain('Flat 4');
      expect(text).toContain('10115 Berlin, Berlin');
    });

    it('does not mention tracking, which does not exist yet', () => {
      expect(mail.text).not.toContain('Tracking number');
    });
  });

  describe('order-shipped', () => {
    it('gives the carrier and the tracking number', () => {
      const mail = buildOrderMail('order-shipped', order);
      expect(mail.subject).toBe('Your Sathrang order #1042 has shipped');
      expect(mail.text).toContain('Carrier: DHL');
      expect(mail.text).toContain('Tracking number: JD01');
      expect(mail.text).not.toContain('Total:');
    });
  });

  describe('tracking-corrected', () => {
    it('says the new details replace the old ones', () => {
      const mail = buildOrderMail('tracking-corrected', {
        ...order,
        trackingNumber: 'JD02',
      });
      expect(mail.subject).toBe('New tracking details for order #1042');
      expect(mail.text).toContain('instead of the ones we sent before');
      expect(mail.text).toContain('Tracking number: JD02');
    });

    it('leaves out a detail the order does not have', () => {
      const mail = buildOrderMail('tracking-corrected', {
        ...order,
        carrier: null,
      });
      expect(mail.text).not.toContain('Carrier:');
    });
  });

  it('keeps what a customer typed out of the subject', () => {
    const mail = buildOrderMail('order-paid', {
      ...order,
      shippingAddress: {
        ...order.shippingAddress,
        fullName: 'Eve\r\nBcc: spy@example.com',
      },
    });
    expect(mail.subject).not.toMatch(/[\r\n]|Eve|Bcc/);
  });
});
