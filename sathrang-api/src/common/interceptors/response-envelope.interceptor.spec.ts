import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { lastValueFrom, of } from 'rxjs';
import { RAW_RESPONSE_KEY } from '../decorators/raw-response.decorator';
import { Paginated } from '../pagination';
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

  it('puts the page numbers of a Paginated result next to data', async () => {
    const result = new Paginated([1, 2], { page: 2, limit: 2, total: 5 });

    await expect(run(result)).resolves.toEqual({
      data: [1, 2],
      meta: { page: 2, limit: 2, total: 5, totalPages: 3 },
    });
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
