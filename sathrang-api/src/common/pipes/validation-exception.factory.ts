import { UnprocessableEntityException } from '@nestjs/common';
import type { ValidationError } from 'class-validator';

export interface ValidationDetail {
  field: string;
  message: string;
}

function collect(
  errors: ValidationError[],
  parent: string,
  details: ValidationDetail[],
): void {
  for (const error of errors) {
    const field = parent ? `${parent}.${error.property}` : error.property;
    for (const message of Object.values(error.constraints ?? {})) {
      details.push({ field, message });
    }
    if (error.children?.length) {
      collect(error.children, field, details);
    }
  }
}

/**
 * Turns class-validator errors into the API's `422 VALIDATION_ERROR` with one
 * `{ field, message }` entry per broken rule. Nested fields use a dotted path,
 * for example `address.city` or `items.0.quantity`.
 */
export function validationExceptionFactory(
  errors: ValidationError[],
): UnprocessableEntityException {
  const details: ValidationDetail[] = [];
  collect(errors, '', details);

  return new UnprocessableEntityException({
    error: 'VALIDATION_ERROR',
    message: 'Validation failed',
    details,
  });
}
