import { describe, expect, it } from 'vitest';
import { formatDate } from './format-date';

describe('formatDate', () => {
  it('writes a short date', () => {
    expect(formatDate('2026-12-19T10:00:00.000Z', 'en-GB', 'UTC')).toBe('19 Dec 2026');
  });
  it('uses the day in the given zone, not in UTC', () => {
    expect(formatDate('2026-12-19T23:30:00.000Z', 'en-GB', 'Asia/Karachi')).toBe('20 Dec 2026');
  });
});
