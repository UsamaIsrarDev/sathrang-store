import {
  ForbiddenException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '../../../generated/prisma/client';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { RolesGuard } from './roles.guard';

function contextFor(user: { role: Role } | undefined): ExecutionContext {
  return {
    getHandler: () => 'handler',
    getClass: () => 'class',
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const reflector = new Reflector();
  const guard = new RolesGuard(reflector);

  function requireRoles(roles: Role[] | undefined) {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockImplementation((key) => (key === ROLES_KEY ? roles : undefined));
  }

  afterEach(() => jest.restoreAllMocks());

  it('allows any user when the route has no @Roles()', () => {
    requireRoles(undefined);
    expect(guard.canActivate(contextFor({ role: 'CUSTOMER' }))).toBe(true);
  });

  it('allows a listed role', () => {
    requireRoles(['MANAGER', 'ADMIN']);
    expect(guard.canActivate(contextFor({ role: 'MANAGER' }))).toBe(true);
  });

  it('refuses a role that is not listed with 403', () => {
    requireRoles(['ADMIN']);
    expect(() => guard.canActivate(contextFor({ role: 'MANAGER' }))).toThrow(
      ForbiddenException,
    );
  });

  it('answers 401 when a @Roles() route has no logged-in user', () => {
    requireRoles(['ADMIN']);
    expect(() => guard.canActivate(contextFor(undefined))).toThrow(
      UnauthorizedException,
    );
  });
});
