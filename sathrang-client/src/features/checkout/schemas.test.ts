import { describe, expect, it } from 'vitest';
import { emptyAddressValues } from '@/features/addresses/schemas';
import {
  guestStepSchema,
  newAddressStepSchema,
  savedAddressStepSchema,
  stepSchemaFor,
} from './schemas';

const filled = {
  ...emptyAddressValues,
  fullName: 'Anna Rossi',
  line1: 'Via Roma 1',
  city: 'Papozze',
  postalCode: '45010',
  country: 'IT',
  note: '',
};

const fieldsWithErrors = (result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
  (result.error?.issues ?? []).map((issue) => String(issue.path[0])).sort();

describe('savedAddressStepSchema', () => {
  it('checks nothing but the note, because the address is already saved', () => {
    expect(savedAddressStepSchema.safeParse({ ...emptyAddressValues, note: '' }).success).toBe(true);
  });
  it('refuses a note longer than the API accepts', () => {
    expect(savedAddressStepSchema.safeParse({ note: 'x'.repeat(501) }).success).toBe(false);
  });
});

describe('newAddressStepSchema', () => {
  it('accepts a complete address', () => {
    expect(newAddressStepSchema.safeParse(filled).success).toBe(true);
  });
  it('asks for every required field', () => {
    const result = newAddressStepSchema.safeParse({ ...emptyAddressValues, note: '' });
    expect(fieldsWithErrors(result)).toEqual(['city', 'country', 'fullName', 'line1', 'postalCode']);
  });
  it('does not ask for the optional fields', () => {
    const result = newAddressStepSchema.safeParse({ ...filled, phone: '', line2: '', region: '' });
    expect(result.success).toBe(true);
  });
  it('accepts a country in either case, because it is written in capitals later', () => {
    expect(newAddressStepSchema.safeParse({ ...filled, country: 'it' }).success).toBe(true);
  });
  it('refuses a country that is not two letters', () => {
    expect(newAddressStepSchema.safeParse({ ...filled, country: 'ITA' }).success).toBe(false);
    expect(newAddressStepSchema.safeParse({ ...filled, country: '1T' }).success).toBe(false);
  });
  it('refuses two letters that are not a country, as the API does', () => {
    expect(newAddressStepSchema.safeParse({ ...filled, country: 'ZZ' }).success).toBe(false);
  });
  it('asks to choose a country when the dropdown is still empty', () => {
    const result = newAddressStepSchema.safeParse({ ...filled, country: '' });
    expect(result.error?.issues[0]?.message).toBe('Choose a country');
  });
  it('uses the same phone rule as the API', () => {
    expect(newAddressStepSchema.safeParse({ ...filled, phone: '+39 333 1234567' }).success).toBe(true);
    expect(newAddressStepSchema.safeParse({ ...filled, phone: 'call me' }).success).toBe(false);
    expect(newAddressStepSchema.safeParse({ ...filled, phone: '12345' }).success).toBe(false);
  });
  it('uses the same length limits as the API', () => {
    expect(newAddressStepSchema.safeParse({ ...filled, postalCode: '1'.repeat(21) }).success).toBe(false);
    expect(newAddressStepSchema.safeParse({ ...filled, fullName: 'x'.repeat(101) }).success).toBe(false);
  });
});

describe('guestStepSchema', () => {
  it('also needs a valid email', () => {
    expect(guestStepSchema.safeParse({ ...filled, email: '' }).success).toBe(false);
    expect(guestStepSchema.safeParse({ ...filled, email: 'not-an-email' }).success).toBe(false);
    expect(guestStepSchema.safeParse({ ...filled, email: 'anna@example.com' }).success).toBe(true);
  });
  it('trims the email', () => {
    const result = guestStepSchema.safeParse({ ...filled, email: '  anna@example.com ' });
    expect(result.success && result.data.email).toBe('anna@example.com');
  });
});

describe('stepSchemaFor', () => {
  const billingFilled = { ...filled };
  const withBilling = (extra: object) => ({ ...filled, ...extra });
  const emptyBilling = { ...emptyAddressValues };

  it('is the same as before when no billing address is typed', () => {
    const typedBilling = false;
    expect(stepSchemaFor({ isGuest: false, newShipping: false, typedBilling })).toBe(savedAddressStepSchema);
    expect(stepSchemaFor({ isGuest: false, newShipping: true, typedBilling })).toBe(newAddressStepSchema);
    expect(stepSchemaFor({ isGuest: true, newShipping: true, typedBilling })).toBe(guestStepSchema);
  });

  it('does not look at the billing fields when none is typed', () => {
    const schema = stepSchemaFor({ isGuest: false, newShipping: true, typedBilling: false });
    expect(schema.safeParse(withBilling({ billing: emptyBilling })).success).toBe(true);
  });

  it('asks for every required field of a typed billing address, under billing', () => {
    const schema = stepSchemaFor({ isGuest: false, newShipping: true, typedBilling: true });
    const result = schema.safeParse(withBilling({ billing: emptyBilling }));
    expect(result.success).toBe(false);
    const paths = (result.error?.issues ?? []).map((issue) => issue.path.join('.')).sort();
    expect(paths).toEqual([
      'billing.city',
      'billing.country',
      'billing.fullName',
      'billing.line1',
      'billing.postalCode',
    ]);
  });

  it('accepts a complete billing address next to a saved delivery address', () => {
    const schema = stepSchemaFor({ isGuest: false, newShipping: false, typedBilling: true });
    expect(schema.safeParse({ note: '', billing: billingFilled }).success).toBe(true);
    expect(schema.safeParse({ note: '', billing: emptyBilling }).success).toBe(false);
  });

  it('still needs the guest email', () => {
    const schema = stepSchemaFor({ isGuest: true, newShipping: true, typedBilling: true });
    expect(schema.safeParse(withBilling({ email: '', billing: billingFilled })).success).toBe(false);
    expect(schema.safeParse(withBilling({ email: 'anna@example.com', billing: billingFilled })).success).toBe(true);
  });
});
