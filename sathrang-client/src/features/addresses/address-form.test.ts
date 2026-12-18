import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import {
  ADDRESS_LIMIT,
  addressErrorMessage,
  addressName,
  canAddAddress,
  deleteBlockedReason,
  emptyAccountValues,
  toCreateBody,
  toUpdateBody,
  valuesFromAddress,
} from './address-form';
import type { Address } from './types';

const saved: Address = {
  id: 'a1',
  label: 'Home',
  fullName: 'Anna Rossi',
  phone: '+39 333 1234567',
  line1: 'Via Roma 1',
  line2: null,
  city: 'Papozze',
  region: null,
  postalCode: '45010',
  country: 'IT',
  isDefaultShipping: true,
  isDefaultBilling: false,
};

const typed = {
  ...emptyAccountValues,
  fullName: ' Anna Rossi ',
  line1: 'Via Roma 1',
  city: 'Papozze',
  postalCode: '45010',
  country: 'it',
};

describe('valuesFromAddress', () => {
  it('fills the form, with an empty input for what the address does not have', () => {
    const values = valuesFromAddress(saved);
    expect(values.label).toBe('Home');
    expect(values.line2).toBe('');
    expect(values.region).toBe('');
    expect(values.isDefaultShipping).toBe(true);
    expect(values.isDefaultBilling).toBe(false);
  });
});

describe('toCreateBody', () => {
  it('trims, capitalises the country and leaves out what is blank', () => {
    const body = toCreateBody(typed);
    expect(body).toEqual({
      fullName: 'Anna Rossi',
      line1: 'Via Roma 1',
      city: 'Papozze',
      postalCode: '45010',
      country: 'IT',
    });
    expect('label' in body && body.label !== undefined).toBe(false);
  });

  it('sends a default flag only when it is ticked', () => {
    expect(toCreateBody({ ...typed, isDefaultBilling: true })).toMatchObject({ isDefaultBilling: true });
    expect(toCreateBody(typed)).not.toHaveProperty('isDefaultShipping');
  });
});

describe('toUpdateBody', () => {
  it('clears a part that was emptied with null', () => {
    const body = toUpdateBody({ ...valuesFromAddress(saved), label: '  ', phone: '' }, saved);
    expect(body.label).toBeNull();
    expect(body.phone).toBeNull();
    expect(body.line2).toBeNull();
    expect(body.line1).toBe('Via Roma 1');
  });

  it('never sends false, and does not send a flag the address already has', () => {
    const body = toUpdateBody(valuesFromAddress(saved), saved);
    expect(body).not.toHaveProperty('isDefaultShipping');
    expect(body).not.toHaveProperty('isDefaultBilling');
  });

  it('sends a default that is newly ticked', () => {
    const body = toUpdateBody({ ...valuesFromAddress(saved), isDefaultBilling: true }, saved);
    expect(body.isDefaultBilling).toBe(true);
  });

  it('copes with a disabled checkbox that gives no value', () => {
    const body = toUpdateBody({ ...valuesFromAddress(saved), isDefaultShipping: undefined }, saved);
    expect(body).not.toHaveProperty('isDefaultShipping');
  });
});

describe('deleteBlockedReason', () => {
  it('blocks a default address while there are others', () => {
    expect(deleteBlockedReason(saved, 2)).toMatch(/another address the default/);
  });
  it('lets the only address go, and an address that is no default', () => {
    expect(deleteBlockedReason(saved, 1)).toBeNull();
    expect(deleteBlockedReason({ ...saved, isDefaultShipping: false }, 3)).toBeNull();
  });
});

describe('the limit', () => {
  it('stops at the 20th address', () => {
    expect(canAddAddress(ADDRESS_LIMIT - 1)).toBe(true);
    expect(canAddAddress(ADDRESS_LIMIT)).toBe(false);
  });
});

describe('addressName', () => {
  it('uses the label, or else the street and the city', () => {
    expect(addressName(saved)).toBe('Home');
    expect(addressName({ ...saved, label: null })).toBe('Via Roma 1, Papozze');
    expect(addressName({ ...saved, label: '  ' })).toBe('Via Roma 1, Papozze');
  });
});

describe('addressErrorMessage', () => {
  const fail = (status: number, code: string, message = 'API text') => new ApiError(status, code, message);

  it('has a sentence for the limit, a default and a missing address', () => {
    expect(addressErrorMessage(fail(409, 'ADDRESS_LIMIT_REACHED'))).toMatch(/up to 20 addresses/);
    expect(addressErrorMessage(fail(409, 'ADDRESS_IS_DEFAULT'))).toMatch(/another address the default/);
    expect(addressErrorMessage(fail(404, 'NOT_FOUND'))).toMatch(/no longer exists/);
  });
  it('falls back to the API text, or a general sentence', () => {
    expect(addressErrorMessage(fail(422, 'VALIDATION', 'Bad value'))).toBe('Bad value');
    expect(addressErrorMessage(new Error('x'))).toBe('Something went wrong. Please try again.');
  });
});
