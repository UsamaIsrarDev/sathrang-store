import type { NextFunction, Request, Response } from 'express';
import { requestIdMiddleware } from './request-id.middleware';

function run(incoming?: string) {
  const req = {
    header: jest.fn().mockReturnValue(incoming),
  } as unknown as Request;
  const setHeader = jest.fn();
  const res = {
    locals: {} as Record<string, unknown>,
    setHeader,
  } as unknown as Response;
  const next = jest.fn() as NextFunction;

  requestIdMiddleware(req, res, next);

  return { res, next, setHeader };
}

describe('requestIdMiddleware', () => {
  it('creates an id, stores it and returns it in the header', () => {
    const { res, next, setHeader } = run();

    const id = res.locals['requestId'] as string;
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(setHeader).toHaveBeenCalledWith('X-Request-Id', id);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('keeps a safe id sent by the caller', () => {
    const { res } = run('trace-abc_123.4');

    expect(res.locals['requestId']).toBe('trace-abc_123.4');
  });

  it('replaces an id with unsafe characters or a huge length', () => {
    const unsafe = run('bad id\r\nSet-Cookie: x=1');
    const huge = run('a'.repeat(65));

    expect(unsafe.res.locals['requestId']).toMatch(/^[0-9a-f-]{36}$/);
    expect(huge.res.locals['requestId']).toMatch(/^[0-9a-f-]{36}$/);
  });
});
