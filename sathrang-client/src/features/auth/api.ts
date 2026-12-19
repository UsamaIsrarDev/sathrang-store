import { api } from '@/lib/api/client';
import type { ForgotPasswordValues, LoginValues, RegisterValues } from './schemas';

export type AuthUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: 'CUSTOMER' | 'MANAGER' | 'ADMIN';
};

type AuthResult = { user: AuthUser; accessToken: string };

export const authKeys = {
  me: ['auth', 'me'] as const,
  /** True after the customer chose Log out, so a page can tell that from an expired session. */
  signedOut: ['auth', 'signed-out'] as const,
};

export const login = (body: LoginValues) => api<AuthResult>('/auth/login', { method: 'POST', body });
export const register = (body: RegisterValues) =>
  api<AuthResult>('/auth/register', { method: 'POST', body });
export const logout = () => api<void>('/auth/logout', { method: 'POST' });
export const logoutAll = () => api<void>('/auth/logout-all', { method: 'POST' });
export const fetchMe = () => api<AuthUser>('/me');

/** Always `204`, for an unknown email too, so the form cannot be used to find out who has an account. */
export const forgotPassword = (body: ForgotPasswordValues) =>
  api<void>('/auth/forgot-password', { method: 'POST', body });

/**
 * `204` on success. A token that is unknown, expired or used already is `400` with the code
 * `INVALID_RESET_TOKEN`. The API ends every session of the user, and logs nobody in.
 */
export const resetPassword = (body: { token: string; newPassword: string }) =>
  api<void>('/auth/reset-password', { method: 'POST', body });
