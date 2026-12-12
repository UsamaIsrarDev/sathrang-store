import { SetMetadata } from '@nestjs/common';
import type { Role } from '../../../generated/prisma/client';

export const ROLES_KEY = 'roles';

/**
 * Limits a route to the listed roles. List every allowed role: there is no
 * hierarchy, so staff routes use `@Roles('MANAGER', 'ADMIN')`.
 * A route without `@Roles()` is open to any logged-in user.
 */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
