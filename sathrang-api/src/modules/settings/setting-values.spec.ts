import { DEFAULT_SETTINGS, parseSetting } from './setting-values';

describe('parseSetting', () => {
  it('reads the defaults', () => {
    expect(parseSetting('shipping', DEFAULT_SETTINGS.shipping)).toEqual(
      DEFAULT_SETTINGS.shipping,
    );
    expect(parseSetting('tax', DEFAULT_SETTINGS.tax)).toEqual(
      DEFAULT_SETTINGS.tax,
    );
  });

  it('drops fields that do not belong to the key', () => {
    expect(parseSetting('tax', { rateBasisPoints: 2200, extra: true })).toEqual(
      { rateBasisPoints: 2200 },
    );
  });

  it.each([
    ['nothing', null],
    ['a number', 5],
    ['a missing field', {}],
    ['text', { rateBasisPoints: '2200' }],
    ['a fraction', { rateBasisPoints: 22.5 }],
    ['a negative rate', { rateBasisPoints: -1 }],
    ['more than 100%', { rateBasisPoints: 10_001 }],
  ])('refuses a tax value that is %s', (_, stored) => {
    expect(() => parseSetting('tax', stored)).toThrow('invalid');
  });

  it('refuses shipping without a free-over value', () => {
    expect(() => parseSetting('shipping', { flatRateCents: 500 })).toThrow(
      'invalid',
    );
  });
});
