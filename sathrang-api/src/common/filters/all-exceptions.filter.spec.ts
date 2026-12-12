import {
  BadRequestException,
  ConflictException,
  HttpStatus,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
  type ArgumentsHost,
} from '@nestjs/common';
import { RawResponseException } from '../exceptions/raw-response.exception';
import { AllExceptionsFilter } from './all-exceptions.filter';

function run(exception: unknown, requestId: string | null = 'req-1') {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const res = { status, locals: requestId ? { requestId } : {} };
  const req = { method: 'GET', originalUrl: '/api/v1/x' };
  const host = {
    switchToHttp: () => ({ getResponse: () => res, getRequest: () => req }),
  } as unknown as ArgumentsHost;

  new AllExceptionsFilter().catch(exception, host);

  return {
    statusCode: status.mock.calls[0]?.[0] as number,
    body: json.mock.calls[0]?.[0] as Record<string, unknown>,
  };
}

describe('AllExceptionsFilter', () => {
  let logError: jest.SpyInstance;

  beforeEach(() => {
    logError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('maps a standard HTTP exception to the error shape', () => {
    const { statusCode, body } = run(new NotFoundException('No such product'));

    expect(statusCode).toBe(404);
    expect(body).toEqual({
      statusCode: 404,
      error: 'NOT_FOUND',
      message: 'No such product',
      requestId: 'req-1',
    });
    expect(logError).not.toHaveBeenCalled();
  });

  it('uses VALIDATION_ERROR and passes details through for 422', () => {
    const { body } = run(
      new UnprocessableEntityException({
        error: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: [{ field: 'email', message: 'email must be an email' }],
      }),
    );

    expect(body).toMatchObject({
      statusCode: 422,
      error: 'VALIDATION_ERROR',
      details: [{ field: 'email', message: 'email must be an email' }],
    });
  });

  it('keeps a business error code such as OUT_OF_STOCK', () => {
    const { statusCode, body } = run(
      new ConflictException({ error: 'OUT_OF_STOCK', message: 'Sold out' }),
    );

    expect(statusCode).toBe(409);
    expect(body).toMatchObject({ error: 'OUT_OF_STOCK', message: 'Sold out' });
  });

  it('joins a list of messages into one text', () => {
    const { body } = run(new BadRequestException(['a is wrong', 'b is wrong']));

    expect(body).toMatchObject({
      error: 'BAD_REQUEST',
      message: 'a is wrong; b is wrong',
    });
  });

  it('hides the details of an unexpected error and logs it', () => {
    const { statusCode, body } = run(new Error('connect ECONNREFUSED db:5432'));

    expect(statusCode).toBe(500);
    expect(body).toEqual({
      statusCode: 500,
      error: 'INTERNAL_ERROR',
      message: 'Internal server error',
      requestId: 'req-1',
    });
    expect(logError).toHaveBeenCalledTimes(1);
    expect(String(logError.mock.calls[0]?.[0])).toContain('req-1');
  });

  it('handles non-Error values that are thrown', () => {
    const { statusCode, body } = run('boom');

    expect(statusCode).toBe(500);
    expect(body['error']).toBe('INTERNAL_ERROR');
  });

  it('sends a RawResponseException body untouched', () => {
    const { statusCode, body } = run(
      new RawResponseException(
        { status: 'error', db: 'down' },
        HttpStatus.SERVICE_UNAVAILABLE,
      ),
    );

    expect(statusCode).toBe(503);
    expect(body).toEqual({ status: 'error', db: 'down' });
  });

  it('still answers when the request has no id', () => {
    const { body } = run(new NotFoundException(), null);

    expect(body['requestId']).toMatch(/^[0-9a-f-]{36}$/);
  });
});
