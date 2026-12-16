import {
  cutoffBefore,
  RESET_TOKEN_KEPT_AFTER_EXPIRY_DAYS,
  SESSION_KEPT_AFTER_EXPIRY_DAYS,
} from './maintenance-rules';

describe('cutoffBefore', () => {
  const now = new Date('2026-12-17T12:00:00Z');

  it('goes back by whole days', () => {
    expect(cutoffBefore(now, 7).toISOString()).toBe('2026-12-10T12:00:00.000Z');
    expect(cutoffBefore(now, 1).toISOString()).toBe('2026-12-16T12:00:00.000Z');
  });

  it('does not change the date it was given', () => {
    cutoffBefore(now, 7);

    expect(now.toISOString()).toBe('2026-12-17T12:00:00.000Z');
  });
});

describe('retention', () => {
  it('keeps a session a week past its expiry, a reset token a day', () => {
    expect(SESSION_KEPT_AFTER_EXPIRY_DAYS).toBe(7);
    expect(RESET_TOKEN_KEPT_AFTER_EXPIRY_DAYS).toBe(1);
  });
});
