import { calculateTotals, discountFor } from './checkout-totals';

const SHIPPING = { flatRateCents: 500, freeOverCents: 5000 };
const TAX = { rateBasisPoints: 2200 };

describe('discountFor', () => {
  it('rounds a percentage to a whole cent', () => {
    expect(discountFor(999, { type: 'PERCENT', value: 10 })).toBe(100);
  });

  it('never takes more than the subtotal', () => {
    expect(discountFor(300, { type: 'FIXED', value: 500 })).toBe(300);
  });

  it('is zero without a coupon', () => {
    expect(discountFor(1000, null)).toBe(0);
  });
});

describe('calculateTotals', () => {
  it('adds shipping and tax, with tax on the goods only', () => {
    expect(calculateTotals(1000, null, SHIPPING, TAX)).toEqual({
      subtotalCents: 1000,
      discountCents: 0,
      shippingCents: 500,
      taxCents: 220,
      totalCents: 1720,
    });
  });

  it('taxes the discounted amount', () => {
    const totals = calculateTotals(
      1000,
      { type: 'PERCENT', value: 50 },
      SHIPPING,
      TAX,
    );
    expect(totals.taxCents).toBe(110);
    expect(totals.totalCents).toBe(1110);
  });

  it('ships free from the limit up', () => {
    expect(calculateTotals(5000, null, SHIPPING, TAX).shippingCents).toBe(0);
  });

  it('checks the free shipping limit after the discount', () => {
    const totals = calculateTotals(
      5000,
      { type: 'FIXED', value: 1 },
      SHIPPING,
      TAX,
    );
    expect(totals.shippingCents).toBe(500);
  });

  it('charges shipping when free shipping is off', () => {
    const off = { flatRateCents: 500, freeOverCents: null };
    expect(calculateTotals(999_999, null, off, TAX).shippingCents).toBe(500);
  });
});
