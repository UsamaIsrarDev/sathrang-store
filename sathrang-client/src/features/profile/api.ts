import { api } from '@/lib/api/client';
import type { PasswordChange, Profile, ProfilePatch } from './types';

/** `['profile', ownerId]`: logging out removes the cache, and each customer has their own. */
export const profileKeys = {
  all: ['profile'] as const,
  of: (owner: string) => ['profile', owner] as const,
};

/** The whole profile. The user kept for the session holds less (no phone, no country). */
export const fetchProfile = () => api<Profile>('/me');

/** Changes only the fields in `body`. An empty body is `422`, so the form never sends one. */
export const updateProfile = (body: ProfilePatch) => api<Profile>('/me', { method: 'PATCH', body });

/**
 * A wrong current password is `422` on `currentPassword`. On success the API logs every
 * other device out and starts a new session for this one.
 */
export const changePassword = (body: PasswordChange) =>
  api<void>('/auth/change-password', { method: 'POST', body });
