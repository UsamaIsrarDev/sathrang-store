import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { trackOrder } from './api';
import { trackOrderSchema } from './schemas';
import { parseTypedOrderNumber, trackErrorMessage } from './track-order';

afterEach(() => vi.unstubAllGlobals());

describe('parseTypedOrderNumber', () => {
  it('reads the number, with spaces around it or the # from the email', () => {
    expect(parseTypedOrderNumber('1042')).toBe(1042);
    expect(parseTypedOrderNumber('  #1042 ')).toBe(1042);
  });
  it.each(['', '#', '0', '-5', '12.5', '12abc', 'abc', '##1042', '# 1042', '2147483648'])('refuses "%s"', (text) => {
    expect(parseTypedOrderNumber(text)).toBeNull();
  });
  it('accepts the largest number the API stores', () => {
    expect(parseTypedOrderNumber('2147483647')).toBe(2147483647);
  });
});

describe('trackOrderSchema', () => {
  it('trims both fields', () => {
    const parsed = trackOrderSchema.parse({ number: ' #1042 ', email: ' anna@example.com ' });
    expect(parsed.email).toBe('anna@example.com');
    expect(parseTypedOrderNumber(parsed.number)).toBe(1042);
  });
  it('asks for a real number and a real email', () => {
    const result = trackOrderSchema.safeParse({ number: 'abc', email: 'anna' });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path[0]).sort()).toEqual(['email', 'number']);
  });
});

describe('trackErrorMessage', () => {
  it('uses one sentence for a wrong email and an unknown number', () => {
    const message = trackErrorMessage(new ApiError(404, 'NOT_FOUND', 'Order not found'));
    expect(message).toBe('We could not find an order with that number and email. Check both and try again.');
  });
  it('says how long to wait when the API tells', () => {
    expect(trackErrorMessage(new ApiError(429, 'TOO_MANY_REQUESTS', 'x', [], undefined, 20))).toBe(
      'Too many attempts. Please try again in 20 seconds.',
    );
    expect(trackErrorMessage(new ApiError(429, 'TOO_MANY_REQUESTS', 'x'))).toMatch(/wait a minute/i);
  });
  it('says when the server cannot be reached, and keeps the message of any other API error', () => {
    expect(trackErrorMessage(new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server'))).toMatch(/could not reach/i);
    expect(trackErrorMessage(new ApiError(500, 'INTERNAL', 'Server error'))).toBe('Server error');
    expect(trackErrorMessage(new Error('boom'))).toBe('Something went wrong. Please try again.');
  });
});

describe('trackOrder', () => {
  it('returns carrier, tracking and the history of the order', async () => {
    const body = {
      data: {
        number: 1042,
        status: 'SHIPPED',
        currency: 'EUR',
        totalCents: 2696,
        itemCount: 3,
        placedAt: '2026-12-15T10:00:00.000Z',
        items: [{ productTitle: 'White Sage', variantTitle: '50 g', quantity: 2 }],
        carrier: 'DHL',
        trackingNumber: 'JD0146000012345',
        history: [{ status: 'PENDING_PAYMENT', createdAt: '2026-12-15T10:00:00.000Z' }],
      },
    };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status: 200 })));

    const order = await trackOrder(1042, 'anna@example.com');

    expect(order.carrier).toBe('DHL');
    expect(order.trackingNumber).toBe('JD0146000012345');
    expect(order.history).toHaveLength(1);
  });

  it('rejects a wrong email and an unknown number in the same way', async () => {
    const body = { statusCode: 404, error: 'NOT_FOUND', message: 'Order not found' };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status: 404 })));

    const failure = await trackOrder(1, 'x@example.com').catch((e: unknown) => e);

    expect(failure).toBeInstanceOf(ApiError);
    expect((failure as ApiError).statusCode).toBe(404);
  });
});
