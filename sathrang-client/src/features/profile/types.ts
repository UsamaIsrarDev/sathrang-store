/** The profile, as `GET /me` and `PATCH /me` return it. */
export type Profile = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  country: string | null;
  role: 'CUSTOMER' | 'MANAGER' | 'ADMIN';
  emailVerified: boolean;
  createdAt: string;
};

/**
 * The body of `PATCH /me`: only what changes. `phone` and `country` are `null` to clear
 * them; the names cannot be cleared. The email is not accepted.
 */
export type ProfilePatch = Partial<{
  firstName: string;
  lastName: string;
  phone: string | null;
  country: string | null;
}>;

/** The body of `POST /auth/change-password`. */
export type PasswordChange = { currentPassword: string; newPassword: string };
