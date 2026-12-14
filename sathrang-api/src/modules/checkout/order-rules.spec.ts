import { FieldValidationException } from '../../common/exceptions/field-validation.exception';
import { chooseAddress, orderEmail, snapshotOf } from './order-rules';

const typed = {
  fullName: 'Anna Owner',
  line1: '1 Main Street',
  city: 'Berlin',
  postalCode: '10115',
  country: 'DE',
};

describe('snapshotOf', () => {
  it('fills missing optional fields with null', () => {
    expect(snapshotOf(typed)).toEqual({
      ...typed,
      phone: null,
      line2: null,
      region: null,
    });
  });

  it('copies only the fields of an order address', () => {
    const saved = { ...typed, id: 'x', userId: 'u', isDefaultShipping: true };

    expect(Object.keys(snapshotOf(saved)).sort()).toEqual(
      [
        'city',
        'country',
        'fullName',
        'line1',
        'line2',
        'phone',
        'postalCode',
        'region',
      ].sort(),
    );
  });
});

describe('chooseAddress', () => {
  it('takes a saved id', () => {
    expect(chooseAddress('shippingAddress', 'abc', undefined)).toEqual({
      kind: 'saved',
      id: 'abc',
    });
  });

  it('takes a typed address', () => {
    expect(chooseAddress('billingAddress', undefined, typed)).toEqual({
      kind: 'new',
      address: typed,
    });
  });

  it('returns null when neither is sent', () => {
    expect(chooseAddress('billingAddress', undefined, undefined)).toBeNull();
  });

  it('refuses both, naming the field', () => {
    expect(() => chooseAddress('shippingAddress', 'abc', typed)).toThrow(
      FieldValidationException,
    );
  });
});

describe('orderEmail', () => {
  it('prefers the email in the request', () => {
    expect(orderEmail('me@example.com', 'other@example.com')).toBe(
      'other@example.com',
    );
  });

  it('falls back to the account email', () => {
    expect(orderEmail('me@example.com', undefined)).toBe('me@example.com');
  });

  it('is required for a guest', () => {
    expect(() => orderEmail(undefined, undefined)).toThrow(
      FieldValidationException,
    );
  });
});
