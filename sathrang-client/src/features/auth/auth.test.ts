import { describe, expect, it } from 'vitest';
import { safeNext } from './safe-next';
import { registerSchema } from './schemas';

describe('safeNext', () => {
  it('keeps a local path and rejects everything else', () => {
    expect(safeNext('/account/orders?page=2')).toBe('/account/orders?page=2');
    for (const bad of [null, 'https://evil.com', '//evil.com', '/\\evil.com', '/\t/evil.com']) {
      expect(safeNext(bad)).toBe('/');
    }
  });
});

describe('registerSchema', () => {
  it('trims the email and needs a long enough password', () => {
    const base = { firstName: 'A', lastName: 'B', email: ' a@b.com ' };
    expect(registerSchema.parse({ ...base, password: '1234567890' }).email).toBe('a@b.com');
    expect(registerSchema.safeParse({ ...base, password: 'short' }).success).toBe(false);
  });
});
