import { UnprocessableEntityException } from '@nestjs/common';
import { FieldValidationException } from './field-validation.exception';

describe('FieldValidationException', () => {
  it('is a 422 with the same body as a failed DTO rule', () => {
    const exception = new FieldValidationException('email', 'is taken');

    expect(exception).toBeInstanceOf(UnprocessableEntityException);
    expect(exception.getStatus()).toBe(422);
    expect(exception.getResponse()).toEqual({
      error: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details: [{ field: 'email', message: 'is taken' }],
    });
  });
});
