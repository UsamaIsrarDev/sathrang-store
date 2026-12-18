import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { buildTimeline, cancelErrorMessage, separateBilling, trackingLabel } from './detail-state';

const at = (day: number) => `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`;

describe('buildTimeline', () => {
  it('shows the whole road for an open order, with what is still to come', () => {
    const steps = buildTimeline('PAID', [
      { status: 'PENDING_PAYMENT', createdAt: at(15) },
      { status: 'PAID', createdAt: at(16) },
    ]);

    expect(steps.map((s) => [s.status, s.state])).toEqual([
      ['PENDING_PAYMENT', 'done'],
      ['PAID', 'current'],
      ['PROCESSING', 'upcoming'],
      ['SHIPPED', 'upcoming'],
      ['DELIVERED', 'upcoming'],
    ]);
    expect(steps[1]?.date).toBe(at(16));
    expect(steps[2]?.date).toBeUndefined();
  });

  it('marks a delivered order as having reached every step', () => {
    const steps = buildTimeline('DELIVERED', []);
    expect(steps.map((s) => s.state)).toEqual(['done', 'done', 'done', 'done', 'current']);
  });

  it('shows only what happened for a cancelled order', () => {
    const steps = buildTimeline('CANCELLED', [
      { status: 'PENDING_PAYMENT', createdAt: at(15) },
      { status: 'CANCELLED', createdAt: at(15) },
    ]);

    expect(steps.map((s) => [s.label, s.state])).toEqual([
      ['Awaiting payment', 'done'],
      ['Cancelled', 'current'],
    ]);
  });

  it('keeps the history in time order whatever order it arrives in', () => {
    const steps = buildTimeline('CANCELLED', [
      { status: 'CANCELLED', createdAt: at(17) },
      { status: 'PAID', createdAt: at(16) },
      { status: 'PENDING_PAYMENT', createdAt: at(15) },
    ]);
    expect(steps.map((s) => s.status)).toEqual(['PENDING_PAYMENT', 'PAID', 'CANCELLED']);
  });

  it('still ends on the current status when the history does not list it', () => {
    const steps = buildTimeline('REFUNDED', [{ status: 'PAID', createdAt: at(16) }]);
    expect(steps.map((s) => s.status)).toEqual(['PAID', 'REFUNDED']);
    expect(steps[1]?.date).toBeUndefined();
  });
});

describe('trackingLabel', () => {
  it('joins the carrier and the number', () => {
    expect(trackingLabel('DHL', 'JD01')).toBe('DHL · JD01');
  });
  it('shows what exists, and nothing when there is nothing', () => {
    expect(trackingLabel(null, 'JD01')).toBe('JD01');
    expect(trackingLabel('DHL', null)).toBe('DHL');
    expect(trackingLabel(null, null)).toBeNull();
    expect(trackingLabel('', '')).toBeNull();
  });
});

describe('separateBilling', () => {
  const shipping = { fullName: 'Anna Rossi', line1: 'Via Roma 1', city: 'Milano', postalCode: '20121', country: 'IT' };

  it('hides a billing address that is the same place, however it is typed', () => {
    expect(separateBilling(shipping, { ...shipping, fullName: ' anna rossi ' })).toBeNull();
  });
  it('hides a missing billing address', () => {
    expect(separateBilling(shipping, null)).toBeNull();
  });
  it('returns a billing address that is somewhere else', () => {
    const billing = { ...shipping, line1: 'Via Torino 9' };
    expect(separateBilling(shipping, billing)).toBe(billing);
  });
});

describe('cancelErrorMessage', () => {
  const fail = (status: number, code: string, message = 'API text') => new ApiError(status, code, message);

  it('explains a payment that is being taken right now', () => {
    expect(cancelErrorMessage(fail(409, 'PAYMENT_IN_PROGRESS'))).toMatch(/being processed right now/);
  });
  it('says when the order can no longer be cancelled', () => {
    expect(cancelErrorMessage(fail(422, 'INVALID_STATUS_TRANSITION'))).toBe('This order can no longer be cancelled.');
  });
  it('has a sentence for a missing order, too many tries and no network', () => {
    expect(cancelErrorMessage(fail(404, 'NOT_FOUND'))).toBe('We could not find that order.');
    expect(cancelErrorMessage(fail(429, 'TOO_MANY_REQUESTS'))).toMatch(/Too many attempts/);
    expect(cancelErrorMessage(fail(0, 'NETWORK_ERROR'))).toMatch(/could not reach the server/);
  });
  it('falls back to the API text, or a general sentence for anything else', () => {
    expect(cancelErrorMessage(fail(500, 'INTERNAL', 'Server error'))).toBe('Server error');
    expect(cancelErrorMessage(new Error('boom'))).toBe('Something went wrong. Please try again.');
  });
});
