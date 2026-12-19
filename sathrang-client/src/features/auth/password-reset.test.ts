import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { isInvalidResetToken, passwordResetErrorMessage } from './password-reset';
import { forgotPasswordSchema, resetPasswordSchema } from './schemas';

describe('forgotPasswordSchema', () => {
  it('trims the email and needs a real one', () => {
    expect(forgotPasswordSchema.parse({ email: ' anna@example.com ' }).email).toBe('anna@example.com');
    expect(forgotPasswordSchema.safeParse({ email: 'anna' }).success).toBe(false);
    expect(forgotPasswordSchema.safeParse({ email: '' }).success).toBe(false);
  });
});

describe('resetPasswordSchema', () => {
  const ok = { newPassword: '1234567890', confirmPassword: '1234567890' };

  it('accepts a long enough password that is repeated', () => {
    expect(resetPasswordSchema.safeParse(ok).success).toBe(true);
  });
  it('needs at least 10 characters, like the API', () => {
    expect(resetPasswordSchema.safeParse({ newPassword: 'short', confirmPassword: 'short' }).success).toBe(false);
  });
  it('needs the same password twice, and says so on the second field', () => {
    const result = resetPasswordSchema.safeParse({ ...ok, confirmPassword: '123456789' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['confirmPassword']);
  });
  it('keeps spaces: they are part of a password', () => {
    expect(resetPasswordSchema.parse({ newPassword: ' spaced out ', confirmPassword: ' spaced out ' }).newPassword).toBe(
      ' spaced out ',
    );
  });
});

describe('isInvalidResetToken', () => {
  it('is true for the code the API uses for an unknown, expired or used token', () => {
    expect(isInvalidResetToken(new ApiError(400, 'INVALID_RESET_TOKEN', 'Invalid or expired reset token'))).toBe(true);
  });
  it('is true when the API rejects the token field itself', () => {
    const error = new ApiError(422, 'VALIDATION_ERROR', 'Validation failed', [{ field: 'token', message: 'Required' }]);
    expect(isInvalidResetToken(error)).toBe(true);
  });
  it('is false for a weak password and for anything that is not an API error', () => {
    const weak = new ApiError(422, 'VALIDATION_ERROR', 'Validation failed', [{ field: 'newPassword', message: 'Too short' }]);
    expect(isInvalidResetToken(weak)).toBe(false);
    expect(isInvalidResetToken(new Error('boom'))).toBe(false);
  });
});

describe('passwordResetErrorMessage', () => {
  it('says when the server cannot be reached', () => {
    expect(passwordResetErrorMessage(new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server'))).toMatch(/could not reach/i);
  });
  it('says how long to wait when the API tells', () => {
    const error = new ApiError(429, 'TOO_MANY_REQUESTS', 'ThrottlerException', [], undefined, 30);
    expect(passwordResetErrorMessage(error)).toBe('Too many attempts. Please try again in 30 seconds.');
    expect(passwordResetErrorMessage(new ApiError(429, 'TOO_MANY_REQUESTS', 'x'))).toMatch(/wait a minute/i);
  });
  it('shows the message of any other API error, and a plain one for the rest', () => {
    expect(passwordResetErrorMessage(new ApiError(500, 'INTERNAL', 'Server error'))).toBe('Server error');
    expect(passwordResetErrorMessage(new Error('boom'))).toBe('Something went wrong. Please try again.');
  });
});
