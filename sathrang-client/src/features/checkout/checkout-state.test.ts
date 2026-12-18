import { describe, expect, it } from 'vitest';
import type { Address } from '@/features/addresses/types';
import type { AddressValues } from '@/features/addresses/schemas';
import {
  addressLines,
  billingFor,
  cleanNote,
  initialSelection,
  NEW_ADDRESS,
  resolveSelection,
  toOrderAddress,
} from './checkout-state';

const address = (patch: Partial<Address> = {}): Address => ({
  id: 'a1',
  label: null,
  fullName: 'Anna Rossi',
  phone: null,
  line1: 'Via Roma 1',
  line2: null,
  city: 'Papozze',
  region: 'RO',
  postalCode: '45010',
  country: 'IT',
  isDefaultShipping: false,
  isDefaultBilling: false,
  ...patch,
});

const values = (patch: Partial<AddressValues> = {}): AddressValues => ({
  fullName: ' Anna Rossi ',
  phone: '',
  line1: 'Via Roma 1',
  line2: '',
  city: 'Papozze',
  region: '',
  postalCode: '45010',
  country: 'it',
  ...patch,
});

describe('initialSelection', () => {
  it('picks the default shipping address', () => {
    const list = [address({ id: 'a1' }), address({ id: 'a2', isDefaultShipping: true })];
    expect(initialSelection(list)).toBe('a2');
  });
  it('falls back to the first address when none is the default', () => {
    expect(initialSelection([address({ id: 'a1' }), address({ id: 'a2' })])).toBe('a1');
  });
  it('asks for a new address when none is saved', () => {
    expect(initialSelection([])).toBe(NEW_ADDRESS);
  });
});

describe('initialSelection for billing', () => {
  it('picks the default billing address, not the default shipping one', () => {
    const list = [
      address({ id: 'a1', isDefaultShipping: true }),
      address({ id: 'a2', isDefaultBilling: true }),
    ];
    expect(initialSelection(list, 'billing')).toBe('a2');
    expect(initialSelection(list, 'shipping')).toBe('a1');
  });
  it('falls back to the first address, and to a new one when none is saved', () => {
    expect(initialSelection([address({ id: 'a1' }), address({ id: 'a2' })], 'billing')).toBe('a1');
    expect(initialSelection([], 'billing')).toBe(NEW_ADDRESS);
  });
});

describe('resolveSelection for billing', () => {
  const list = [address({ id: 'a1', isDefaultShipping: true }), address({ id: 'a2', isDefaultBilling: true })];
  it('starts at the default billing address', () => {
    expect(resolveSelection(null, list, 'billing')).toBe('a2');
  });
  it('does not keep a billing id that is gone', () => {
    expect(resolveSelection('deleted', list, 'billing')).toBe('a2');
  });
  it('keeps what the customer picked', () => {
    expect(resolveSelection('a1', list, 'billing')).toBe('a1');
    expect(resolveSelection(NEW_ADDRESS, list, 'billing')).toBe(NEW_ADDRESS);
  });
});

describe('billingFor', () => {
  const saved1 = { kind: 'saved', addressId: 'a1' } as const;
  const saved2 = { kind: 'saved', addressId: 'a2' } as const;
  const typed = {
    kind: 'inline',
    address: { fullName: 'Anna Rossi', line1: 'Via Roma 1', city: 'Papozze', postalCode: '45010', country: 'IT' },
  } as const;

  it('sends nothing when the customer did not choose a billing address', () => {
    expect(billingFor(saved1, undefined)).toBeUndefined();
  });
  it('sends nothing when billing is the same saved address as the delivery', () => {
    expect(billingFor(saved1, saved1)).toBeUndefined();
  });
  it('keeps a different saved address', () => {
    expect(billingFor(saved1, saved2)).toEqual(saved2);
  });
  it('keeps a typed address, even when the delivery address is typed too', () => {
    expect(billingFor(typed, typed)).toEqual(typed);
    expect(billingFor(saved1, typed)).toEqual(typed);
  });
});

describe('resolveSelection', () => {
  const list = [address({ id: 'a1', isDefaultShipping: true }), address({ id: 'a2' })];
  it('keeps a saved address that still exists', () => {
    expect(resolveSelection('a2', list)).toBe('a2');
  });
  it('keeps "new address"', () => {
    expect(resolveSelection(NEW_ADDRESS, list)).toBe(NEW_ADDRESS);
  });
  it('uses the first choice before the customer picked anything', () => {
    expect(resolveSelection(null, list)).toBe('a1');
  });
  it('does not keep an id that is gone', () => {
    expect(resolveSelection('deleted', list)).toBe('a1');
  });
});

describe('toOrderAddress', () => {
  it('trims, and writes the country in capitals', () => {
    expect(toOrderAddress(values())).toEqual({
      fullName: 'Anna Rossi',
      line1: 'Via Roma 1',
      city: 'Papozze',
      postalCode: '45010',
      country: 'IT',
    });
  });
  it('leaves out blank optional fields, because the API refuses empty strings', () => {
    const body = toOrderAddress(values({ phone: '  ', line2: '', region: '' }));
    expect(body).not.toHaveProperty('phone');
    expect(body).not.toHaveProperty('line2');
    expect(body).not.toHaveProperty('region');
  });
  it('keeps optional fields that were filled in', () => {
    const body = toOrderAddress(values({ phone: '+39 333 1234567', line2: 'Floor 2', region: 'RO' }));
    expect(body).toMatchObject({ phone: '+39 333 1234567', line2: 'Floor 2', region: 'RO' });
  });
  it('never sends a label or default flags: the order address has none', () => {
    const body = toOrderAddress(values());
    expect(Object.keys(body).sort()).toEqual(['city', 'country', 'fullName', 'line1', 'postalCode']);
  });
});

describe('addressLines', () => {
  it('lists the name, street, place and country', () => {
    expect(addressLines(address())).toEqual([
      'Anna Rossi',
      'Via Roma 1',
      '45010 Papozze, RO',
      'Italy',
    ]);
  });
  it('includes the second line and skips a missing region', () => {
    expect(addressLines(address({ line2: 'Floor 2', region: null }))).toEqual([
      'Anna Rossi',
      'Via Roma 1',
      'Floor 2',
      '45010 Papozze',
      'Italy',
    ]);
  });
  it('writes the country out, and keeps a code it does not know as it is', () => {
    expect(addressLines(address({ country: 'pk' })).at(-1)).toBe('Pakistan');
    expect(addressLines(address({ country: 'ZZ' })).at(-1)).toBe('ZZ');
  });
});

describe('cleanNote', () => {
  it('treats a blank note as no note', () => {
    expect(cleanNote('   ')).toBeUndefined();
  });
  it('trims a real note', () => {
    expect(cleanNote('  Ring the bell ')).toBe('Ring the bell');
  });
});
