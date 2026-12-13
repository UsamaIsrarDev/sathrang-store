import { UnprocessableEntityException } from '@nestjs/common';

/**
 * A `422 VALIDATION_ERROR` for a rule that only the service can check, such as
 * "the current password is wrong". It has the same body as a failed DTO rule,
 * so a client shows it next to the field like any other validation error.
 */
export class FieldValidationException extends UnprocessableEntityException {
  constructor(field: string, message: string) {
    super({
      error: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details: [{ field, message }],
    });
  }
}
