import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { profileErrorMessage, toProfilePatch, valuesFromProfile } from './profile-form';
import { passwordSchema, profileSchema } from './schemas';
import type { Profile } from './types';

const saved: Profile = {
  id: 'u1',
  email: 'anna@example.com',
  firstName: 'Anna',
  lastName: 'Rossi',
  phone: '+39 333 1234567',
  country: 'IT',
  role: 'CUSTOMER',
  emailVerified: false,
  createdAt: '2026-12-13T19:12:53.133Z',
};

describe('valuesFromProfile', () => {
  it('fills the form from the profile', () => {
    expect(valuesFromProfile(saved)).toEqual({
      firstName: 'Anna',
      lastName: 'Rossi',
      phone: '+39 333 1234567',
      country: 'IT',
    });
  });
  it('shows a part that is not set as an empty input', () => {
    const values = valuesFromProfile({ ...saved, phone: null, country: null });
    expect(values.phone).toBe('');
    expect(values.country).toBe('');
  });
});

describe('toProfilePatch', () => {
  it('is null when nothing changed, so nothing is sent', () => {
    expect(toProfilePatch(valuesFromProfile(saved), saved)).toBeNull();
  });
  it('is null when only spaces and the case of the country differ', () => {
    const values = { ...valuesFromProfile(saved), firstName: ' Anna ', country: 'it' };
    expect(toProfilePatch(values, saved)).toBeNull();
  });
  it('holds only what changed', () => {
    const values = { ...valuesFromProfile(saved), firstName: ' Anne ', country: 'fr' };
    expect(toProfilePatch(values, saved)).toEqual({ firstName: 'Anne', country: 'FR' });
  });
  it('sends null to clear a phone or a country that was set', () => {
    const values = { ...valuesFromProfile(saved), phone: '  ', country: '' };
    expect(toProfilePatch(values, saved)).toEqual({ phone: null, country: null });
  });
  it('sends nothing for a blank that was already not set', () => {
    const empty = { ...saved, phone: null, country: null };
    expect(toProfilePatch(valuesFromProfile(empty), empty)).toBeNull();
  });
  it('sets a phone that was not set', () => {
    const empty = { ...saved, phone: null };
    expect(toProfilePatch({ ...valuesFromProfile(empty), phone: '+39 333 1' + '234567' }, empty)).toEqual({
      phone: '+39 333 1234567',
    });
  });
});

describe('profileSchema', () => {
  const ok = valuesFromProfile(saved);
  it('accepts the saved profile and a blank phone and country', () => {
    expect(profileSchema.safeParse(ok).success).toBe(true);
    expect(profileSchema.safeParse({ ...ok, phone: '', country: '' }).success).toBe(true);
  });
  it('needs both names', () => {
    expect(profileSchema.safeParse({ ...ok, firstName: '  ' }).success).toBe(false);
    expect(profileSchema.safeParse({ ...ok, lastName: '' }).success).toBe(false);
  });
  it('refuses a phone with letters and a country that is not two letters', () => {
    expect(profileSchema.safeParse({ ...ok, phone: 'call me' }).success).toBe(false);
    expect(profileSchema.safeParse({ ...ok, country: 'ITA' }).success).toBe(false);
    expect(profileSchema.safeParse({ ...ok, country: 'ZZ' }).success).toBe(false);
  });
});

describe('passwordSchema', () => {
  const ok = { currentPassword: 'old-password', newPassword: 'a-new-password', confirmPassword: 'a-new-password' };
  it('accepts a new password that is long enough and repeated', () => {
    expect(passwordSchema.safeParse(ok).success).toBe(true);
  });
  it('needs at least 10 characters, but accepts a short current password', () => {
    expect(passwordSchema.safeParse({ ...ok, currentPassword: 'old', newPassword: 'short', confirmPassword: 'short' }).success).toBe(false);
    expect(passwordSchema.safeParse({ ...ok, currentPassword: 'old' }).success).toBe(true);
  });
  it('says which field when the repeat does not match', () => {
    const result = passwordSchema.safeParse({ ...ok, confirmPassword: 'other-password' });
    expect(result.success).toBe(false);
    expect(!result.success && result.error.issues[0].path).toEqual(['confirmPassword']);
  });
  it('refuses the same password as the current one', () => {
    const same = { currentPassword: 'the-same-password', newPassword: 'the-same-password', confirmPassword: 'the-same-password' };
    const result = passwordSchema.safeParse(same);
    expect(result.success).toBe(false);
    expect(!result.success && result.error.issues[0].path).toEqual(['newPassword']);
  });
});

describe('profileErrorMessage', () => {
  it('has a general sentence for what is not an API error', () => {
    expect(profileErrorMessage(new Error('x'))).toBe('Something went wrong. Please try again.');
  });
  it('tells the customer when the server cannot be reached', () => {
    expect(profileErrorMessage(new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server'))).toMatch(/could not reach/);
  });
  it('says how long to wait when the API asks for it', () => {
    expect(profileErrorMessage(new ApiError(429, 'TOO_MANY_REQUESTS', 'x', [], undefined, 42))).toBe(
      'Too many attempts. Please try again in 42 seconds.',
    );
  });
  it('still answers when the API does not say how long', () => {
    expect(profileErrorMessage(new ApiError(429, 'TOO_MANY_REQUESTS', 'x'))).toMatch(/wait a minute/);
  });
  it('shows the message of any other API error', () => {
    expect(profileErrorMessage(new ApiError(403, 'FORBIDDEN', 'Account suspended'))).toBe('Account suspended');
  });
});
