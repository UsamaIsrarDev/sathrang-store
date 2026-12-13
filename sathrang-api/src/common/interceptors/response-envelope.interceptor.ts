import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { map, type Observable } from 'rxjs';
import { RAW_RESPONSE_KEY } from '../decorators/raw-response.decorator';
import { Paginated } from '../pagination';

/**
 * Wraps every successful response as `{ data: ... }`, the shape the API
 * contract promises (`{ data, meta }` for a `Paginated` result). Handlers marked `@RawResponse()` and empty responses
 * (204) are left alone.
 */
@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const raw = this.reflector.getAllAndOverride<boolean | undefined>(
      RAW_RESPONSE_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (raw) {
      return next.handle();
    }
    return next.handle().pipe(
      map((body: unknown) => {
        if (body === undefined) {
          return body;
        }
        if (body instanceof Paginated) {
          return { data: body.data as unknown[], meta: body.meta };
        }
        return { data: body };
      }),
    );
  }
}
