import { ApiError } from '@/lib/api/api-error';

/**
 * True when the link cannot be used: the API says so with `INVALID_RESET_TOKEN` (unknown,
 * expired or used already, always the same answer), or it rejects the token field itself.
 * The page then offers a new link instead of asking for another password.
 */
export function isInvalidResetToken(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.error === 'INVALID_RESET_TOKEN' || error.details.some((detail) => detail.field === 'token'))
  );
}

function waitSentence(retryAfter?: number): string {
  if (!retryAfter) return 'Too many attempts. Please wait a minute and try again.';
  const seconds = Math.max(1, Math.ceil(retryAfter));
  return `Too many attempts. Please try again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`;
}

/** The sentence to show when asking for a link or setting the new password fails. */
export function passwordResetErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.';
  if (error.statusCode === 0) return 'We could not reach the server. Check your connection and try again.';
  if (error.statusCode === 429) return waitSentence(error.retryAfter);
  return error.message;
}
