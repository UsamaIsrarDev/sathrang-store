import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { lastValueFrom, of } from 'rxjs';
import { RAW_RESPONSE_KEY } from '../decorators/raw-response.decorator';
import { ResponseEnvelopeInterceptor } from './response-envelope.interceptor';

function run(body: unknown, raw?: boolean) {
  const reflector = new Reflector();
  jest
    .spyOn(reflector, 'getAllAndOverride')
    .mockImplementation((key) => (key === RAW_RESPONSE_KEY ? raw : undefined));
  const context = {
    getHandler: () => undefined,
    getClass: () => undefined,
  } as unknown as ExecutionContext;
  const next: CallHandler = { handle: () => of(body) };

  return lastValueFrom(
    new ResponseEnvelopeInterceptor(reflector).intercept(context, next),
  );
}

describe('ResponseEnvelopeInterceptor', () => {
  it('wraps a response as { data }', async () => {
    await expect(run({ id: '1' })).resolves.toEqual({ data: { id: '1' } });
  });

  it('wraps lists and null too', async () => {
    await expect(run([1, 2])).resolves.toEqual({ data: [1, 2] });
    await expect(run(null)).resolves.toEqual({ data: null });
  });

  it('leaves an empty response (204) empty', async () => {
    await expect(run(undefined)).resolves.toBeUndefined();
  });

  it('leaves @RawResponse() handlers alone', async () => {
    await expect(run({ status: 'ok' }, true)).resolves.toEqual({
      status: 'ok',
    });
  });
});
