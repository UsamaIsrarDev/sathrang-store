import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { RawResponseException } from '../exceptions/raw-response.exception';

export interface ErrorBody {
  statusCode: number;
  error: string;
  message: string;
  details?: unknown[];
  requestId: string;
}

// Business errors can name their own code (OUT_OF_STOCK, INVALID_COUPON, ...)
// by throwing an exception with `{ error: 'OUT_OF_STOCK', message: '...' }`.
// Nest's own default `error` text ("Not Found") does not match this pattern.
const ERROR_CODE = /^[A-Z][A-Z0-9_]*$/;

function codeFor(status: number, custom?: unknown): string {
  if (typeof custom === 'string' && ERROR_CODE.test(custom)) {
    return custom;
  }
  if (status === HttpStatus.UNPROCESSABLE_ENTITY) {
    return 'VALIDATION_ERROR';
  }
  if (status === HttpStatus.INTERNAL_SERVER_ERROR) {
    return 'INTERNAL_ERROR';
  }
  return HttpStatus[status] ?? 'ERROR';
}

function asText(message: unknown, fallback: string): string {
  if (typeof message === 'string') {
    return message;
  }
  if (Array.isArray(message)) {
    return message.map(String).join('; ');
  }
  return fallback;
}

/**
 * The one place that decides how an error looks to the client:
 * `{ statusCode, error, message, details?, requestId }`.
 * Unexpected errors are logged with their stack but never described to the
 * client, so internals do not leak.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const res = http.getResponse<Response>();
    const req = http.getRequest<Request>();

    if (exception instanceof RawResponseException) {
      res.status(exception.getStatus()).json(exception.getResponse());
      return;
    }

    const local: unknown = res.locals?.['requestId'];
    const requestId = typeof local === 'string' ? local : randomUUID();
    const body = this.toBody(exception, requestId);

    if (body.statusCode >= 500) {
      this.logger.error(
        `[${requestId}] ${req.method} ${req.originalUrl} -> ${body.statusCode}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    res.status(body.statusCode).json(body);
  }

  private toBody(exception: unknown, requestId: string): ErrorBody {
    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const response = exception.getResponse();
      const parts =
        typeof response === 'string'
          ? { message: response }
          : (response as Record<string, unknown>);

      const body: ErrorBody = {
        statusCode,
        error: codeFor(statusCode, parts['error']),
        message: asText(parts['message'], exception.message),
        requestId,
      };
      if (Array.isArray(parts['details'])) {
        body.details = parts['details'];
      }
      return body;
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: 'INTERNAL_ERROR',
      message: 'Internal server error',
      requestId,
    };
  }
}
