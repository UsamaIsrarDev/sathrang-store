import { ApiError } from '@/lib/api/api-error';
import type { ProfileValues } from './schemas';
import type { Profile, ProfilePatch } from './types';

/** The form starts from the saved profile. A part that is not set is an empty input. */
export function valuesFromProfile(profile: Profile): ProfileValues {
  return {
    firstName: profile.firstName,
    lastName: profile.lastName,
    phone: profile.phone ?? '',
    country: profile.country ?? '',
  };
}

/**
 * Only what changed, or `null` when nothing did (the API answers `422` to an empty body, so
 * nothing is sent). A blank phone or country is `null`, which clears it, but only when
 * there was something to clear.
 */
export function toProfilePatch(values: ProfileValues, current: Profile): ProfilePatch | null {
  const patch: ProfilePatch = {};
  const firstName = values.firstName.trim();
  const lastName = values.lastName.trim();
  const phone = values.phone.trim() || null;
  const country = values.country.trim().toUpperCase() || null;

  if (firstName !== current.firstName) patch.firstName = firstName;
  if (lastName !== current.lastName) patch.lastName = lastName;
  if (phone !== current.phone) patch.phone = phone;
  if (country !== current.country) patch.country = country;

  return Object.keys(patch).length > 0 ? patch : null;
}

/** Say how long to wait, when the API told us. */
function waitSentence(retryAfter?: number): string {
  if (!retryAfter) return 'Too many attempts. Please wait a minute and try again.';
  const seconds = Math.max(1, Math.ceil(retryAfter));
  return `Too many attempts. Please try again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`;
}

/**
 * The sentence to show when a profile request fails: saving the details, changing the
 * password, or logging out of every device.
 */
export function profileErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.';
  if (error.statusCode === 0) return 'We could not reach the server. Check your connection and try again.';
  if (error.statusCode === 429) return waitSentence(error.retryAfter);
  return error.message;
}
