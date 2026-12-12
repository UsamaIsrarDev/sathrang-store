import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { JwtService } from '@nestjs/jwt';
import type { UsersService } from '../../users/users.service';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { JwtAuthGuard } from './jwt-auth.guard';

function contextFor(req: Record<string, unknown>): ExecutionContext {
  return {
    getHandler: () => 'handler',
    getClass: () => 'class',
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  const reflector = new Reflector();
  const jwt = { verifyAsync: jest.fn() };
  const users = { findById: jest.fn() };
  const guard = new JwtAuthGuard(
    reflector,
    jwt as unknown as JwtService,
    users as unknown as UsersService,
  );
  const activeUser = {
    id: 'user-1',
    email: 'anna@example.com',
    role: 'CUSTOMER',
    status: 'ACTIVE',
  };

  function markPublic(isPublic: boolean) {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockImplementation((key) =>
        key === IS_PUBLIC_KEY ? isPublic : undefined,
      );
  }

  beforeEach(() => {
    jest.resetAllMocks();
    markPublic(false);
    jwt.verifyAsync.mockResolvedValue({ sub: 'user-1' });
    users.findById.mockResolvedValue(activeUser);
  });

  afterEach(() => jest.restoreAllMocks());

  it('skips every check on a public route', async () => {
    markPublic(true);

    await expect(guard.canActivate(contextFor({ headers: {} }))).resolves.toBe(
      true,
    );
    expect(jwt.verifyAsync).not.toHaveBeenCalled();
  });

  it('sets req.user (without the status) for a valid token', async () => {
    const req: Record<string, unknown> = {
      headers: { authorization: 'Bearer good.token.here' },
    };

    await expect(guard.canActivate(contextFor(req))).resolves.toBe(true);

    expect(req['user']).toEqual({
      id: 'user-1',
      email: 'anna@example.com',
      role: 'CUSTOMER',
    });
    expect(jwt.verifyAsync).toHaveBeenCalledWith('good.token.here', {
      algorithms: ['HS256'],
    });
  });

  it('accepts the scheme in any letter case', async () => {
    const req = { headers: { authorization: 'bearer good.token.here' } };
    await expect(guard.canActivate(contextFor(req))).resolves.toBe(true);
  });

  it.each([
    ['no header', {}],
    ['another scheme', { authorization: 'Basic abc' }],
    ['no token after the scheme', { authorization: 'Bearer' }],
  ])('rejects %s', async (_name, headers) => {
    await expect(
      guard.canActivate(contextFor({ headers })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a token that does not verify', async () => {
    jwt.verifyAsync.mockRejectedValue(new Error('jwt expired'));

    await expect(
      guard.canActivate(
        contextFor({ headers: { authorization: 'Bearer x.y.z' } }),
      ),
    ).rejects.toThrow('Invalid or expired access token');
    expect(users.findById).not.toHaveBeenCalled();
  });

  it('rejects a payload without a string subject', async () => {
    jwt.verifyAsync.mockResolvedValue({ sub: 42 });

    await expect(
      guard.canActivate(
        contextFor({ headers: { authorization: 'Bearer x.y.z' } }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(users.findById).not.toHaveBeenCalled();
  });

  it.each([
    ['a deleted user', null],
    ['a suspended user', { ...activeUser, status: 'SUSPENDED' }],
  ])('rejects %s', async (_name, user) => {
    users.findById.mockResolvedValue(user);

    await expect(
      guard.canActivate(
        contextFor({ headers: { authorization: 'Bearer x.y.z' } }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
