/** Digits, spaces, brackets and dashes, with an optional leading plus. */
export const PHONE_PATTERN = /^\+?[0-9 ()-]{6,20}$/;

export const PHONE_MESSAGE =
  'phone must be a valid phone number, for example +39 333 1234567';
