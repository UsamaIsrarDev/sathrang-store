import { UnprocessableEntityException } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import { validationExceptionFactory } from './validation-exception.factory';

describe('validationExceptionFactory', () => {
  it('returns a 422 VALIDATION_ERROR with one detail per broken rule', () => {
    const errors: ValidationError[] = [
      {
        property: 'email',
        constraints: { isEmail: 'email must be an email' },
      },
      {
        property: 'password',
        constraints: {
          minLength: 'password must be longer than or equal to 10 characters',
          isString: 'password must be a string',
        },
      },
    ];

    const exception = validationExceptionFactory(errors);

    expect(exception).toBeInstanceOf(UnprocessableEntityException);
    expect(exception.getStatus()).toBe(422);
    expect(exception.getResponse()).toEqual({
      error: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details: [
        { field: 'email', message: 'email must be an email' },
        {
          field: 'password',
          message: 'password must be longer than or equal to 10 characters',
        },
        { field: 'password', message: 'password must be a string' },
      ],
    });
  });

  it('names nested fields with a dotted path', () => {
    const errors: ValidationError[] = [
      {
        property: 'items',
        children: [
          {
            property: '0',
            children: [
              {
                property: 'quantity',
                constraints: { min: 'quantity must not be less than 1' },
              },
            ],
          },
        ],
      },
    ];

    const response = validationExceptionFactory(errors).getResponse();

    expect(response).toMatchObject({
      details: [
        {
          field: 'items.0.quantity',
          message: 'quantity must not be less than 1',
        },
      ],
    });
  });
});
