import { describe, expect, it } from 'vitest';
import {
  parseOrderNumber,
  paymentOutcome,
  POLL_INTERVAL_MS,
  POLL_LIMIT_MS,
  PROCESSING_PATH,
  SUCCESS_PATH,
} from './order-state';

describe('parseOrderNumber', () => {
  it('reads a whole number', () => {
    expect(parseOrderNumber('1042')).toBe(1042);
  });
  it.each([null, '', '0', '-5', '12.5', '12abc', 'abc', '2147483648'])('refuses %s', (value) => {
    expect(parseOrderNumber(value)).toBeNull();
  });
  it('accepts the largest number the API stores', () => {
    expect(parseOrderNumber('2147483647')).toBe(2147483647);
  });
});

describe('paymentOutcome', () => {
  it('waits while the payment is pending', () => {
    expect(paymentOutcome('PENDING_PAYMENT')).toBe('waiting');
  });
  it.each(['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'] as const)('counts %s as paid', (status) => {
    expect(paymentOutcome(status)).toBe('paid');
  });
  it.each(['CANCELLED', 'REFUNDED'] as const)('counts %s as closed', (status) => {
    expect(paymentOutcome(status)).toBe('closed');
  });
});

describe('polling and paths', () => {
  it('asks every 2 seconds for up to a minute', () => {
    expect(POLL_INTERVAL_MS).toBe(2000);
    expect(POLL_LIMIT_MS).toBe(60000);
  });
  it('builds the result page addresses', () => {
    expect(PROCESSING_PATH(7)).toBe('/checkout/processing?order=7');
    expect(SUCCESS_PATH(7)).toBe('/checkout/success?order=7');
  });
});
