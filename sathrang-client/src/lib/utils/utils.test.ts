import { describe, expect, it } from 'vitest';
import { cn } from './cn';
import { formatPrice } from './format-price';

describe('formatPrice', () => {
  it('formats cents', () => {
    expect(formatPrice(123456, 'EUR')).toBe('€1,234.56');
    expect(formatPrice(0, 'USD')).toBe('$0.00');
  });
});

describe('cn', () => {
  it('drops falsy values and lets the later class win', () => {
    expect(cn('px-2', false, 'px-4')).toBe('px-4');
  });
});
