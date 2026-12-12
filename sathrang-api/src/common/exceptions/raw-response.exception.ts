import { HttpException, type HttpStatus } from '@nestjs/common';

/**
 * An error with a fixed status that keeps its own body, so the global
 * exception filter sends the body untouched instead of the standard error
 * shape. It is the error counterpart of `@RawResponse()`.
 */
export class RawResponseException extends HttpException {
  constructor(body: object, status: HttpStatus) {
    super(body, status);
  }
}
