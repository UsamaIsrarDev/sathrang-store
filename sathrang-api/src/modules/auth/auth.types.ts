import type { Request } from 'express';
import type { Role } from '../../generated/prisma/client';

/** What the access token carries. Role and status are read from the database. */
export interface AccessTokenPayload {
  sub: string;
}

/** The logged-in user as handlers see it (`@CurrentUser()`). */
export interface AuthUser {
  id: string;
  email: string;
  role: Role;
}

export interface AuthenticatedRequest extends Request {
  user: AuthUser;
}

/** The user fields that are safe to send to a client. */
export interface PublicUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
}
