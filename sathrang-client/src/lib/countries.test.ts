import { describe, expect, it } from 'vitest';
import { COUNTRIES, countryName, isCountryCode } from './countries';

describe('COUNTRIES', () => {
  it('has the 249 codes of the API, each once, in capitals', () => {
    expect(COUNTRIES).toHaveLength(249);
    const codes = COUNTRIES.map((country) => country.code);
    expect(new Set(codes).size).toBe(249);
    expect(codes.every((code) => /^[A-Z]{2}$/.test(code))).toBe(true);
  });
  it('gives every country a name that is not just its code', () => {
    expect(COUNTRIES.every((country) => country.name.length > 2 && country.name !== country.code)).toBe(true);
  });
  it('is sorted by name, so the list is easy to scan', () => {
    const names = COUNTRIES.map((country) => country.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en')));
  });
  it('holds the countries the shop is likely to ship to', () => {
    const byCode = Object.fromEntries(COUNTRIES.map((country) => [country.code, country.name]));
    expect(byCode).toMatchObject({ IT: 'Italy', PK: 'Pakistan', GB: 'United Kingdom', US: 'United States', DE: 'Germany' });
  });
});

describe('isCountryCode', () => {
  it('accepts a real code in either case, and ignores spaces', () => {
    expect(isCountryCode('IT')).toBe(true);
    expect(isCountryCode('it')).toBe(true);
    expect(isCountryCode(' pk ')).toBe(true);
  });
  it('refuses nothing, two letters that are no country, and a name or a longer code', () => {
    expect(isCountryCode('')).toBe(false);
    expect(isCountryCode('ZZ')).toBe(false);
    expect(isCountryCode('Italy')).toBe(false);
    expect(isCountryCode('ITA')).toBe(false);
  });
});

describe('countryName', () => {
  it('writes the name of a code, in either case', () => {
    expect(countryName('IT')).toBe('Italy');
    expect(countryName('pk')).toBe('Pakistan');
  });
  it('keeps a code it does not know as it was written', () => {
    expect(countryName('ZZ')).toBe('ZZ');
    expect(countryName('')).toBe('');
  });
});
