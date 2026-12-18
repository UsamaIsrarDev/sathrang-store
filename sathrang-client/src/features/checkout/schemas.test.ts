import { describe, expect, it } from 'vitest';
import { emptyAddressValues } from '@/features/addresses/schemas';
import {
  guestStepSchema,
  newAddressStepSchema,
  savedAddressStepSchema,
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
