export interface ShippingSettings {
  /** Charged once per order, in cents. */
  flatRateCents: number;
  /** Shipping is free from this subtotal up. `null` means never free. */
  freeOverCents: number | null;
}

export interface TaxSettings {
  /** Hundredths of a percent, so 2200 is 22%. An integer avoids rounding errors. */
  rateBasisPoints: number;
}

/** The value stored under each key. */
export interface SettingValues {
  shipping: ShippingSettings;
  tax: TaxSettings;
}

export type SettingKey = keyof SettingValues;

export const SETTING_AMOUNT_MAX = 100_000_000;
export const TAX_RATE_MAX = 10_000;
