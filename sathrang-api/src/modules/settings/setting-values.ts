import {
  SETTING_AMOUNT_MAX,
  TAX_RATE_MAX,
  type SettingKey,
  type SettingValues,
} from './settings.types';

/** Used until an admin saves a value: free shipping and no tax. */
export const DEFAULT_SETTINGS: SettingValues = {
  shipping: { flatRateCents: 0, freeOverCents: null },
  tax: { rateBasisPoints: 0 },
};

function isWholeNumber(value: unknown, max: number): value is number {
  return Number.isInteger(value) && Number(value) >= 0 && Number(value) <= max;
}

type Parsers = {
  [K in SettingKey]: (
    stored: Record<string, unknown>,
  ) => SettingValues[K] | null;
};

const PARSERS: Parsers = {
  shipping: ({ flatRateCents, freeOverCents }) =>
    isWholeNumber(flatRateCents, SETTING_AMOUNT_MAX) &&
    (freeOverCents === null || isWholeNumber(freeOverCents, SETTING_AMOUNT_MAX))
      ? { flatRateCents, freeOverCents }
      : null,
  tax: ({ rateBasisPoints }) =>
    isWholeNumber(rateBasisPoints, TAX_RATE_MAX) ? { rateBasisPoints } : null,
};

/**
 * Reads a stored value. A row that was changed by hand and no longer fits is an
 * error: falling back to the default would silently sell without tax.
 */
export function parseSetting<K extends SettingKey>(
  key: K,
  stored: unknown,
): SettingValues[K] {
  const parsed =
    stored && typeof stored === 'object'
      ? PARSERS[key](stored as Record<string, unknown>)
      : null;
  if (!parsed) {
    throw new Error(`The stored "${key}" setting is invalid`);
  }
  return parsed;
}
