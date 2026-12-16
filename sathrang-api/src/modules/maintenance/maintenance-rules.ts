const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * How long a row is kept after it can no longer be used.
 *
 * A retired refresh token is kept until it has expired (and a week more),
 * not until it was retired: when someone replays a retired token,
 * `SessionsService.rotate` finds the row and revokes the whole login family.
 * Without the row the replay is only an anonymous 401, and the stolen family
 * keeps working.
 */
export const SESSION_KEPT_AFTER_EXPIRY_DAYS = 7;

/**
 * A reset link that is expired, used or replaced is refused with the same
 * error as a link that never existed, so nothing is lost by deleting it.
 */
export const RESET_TOKEN_KEPT_AFTER_EXPIRY_DAYS = 1;

/**
 * A guest cart that nobody has touched for this long is abandoned. Its owner
 * holds a token the API made, so the cart cannot be found without it, and a
 * customer who logs in has already moved its lines with `POST /cart/merge`.
 */
export const GUEST_CART_UNTOUCHED_DAYS = 30;

/** Rows deleted by one statement, so a big backlog never locks a table. */
export const BATCH_SIZE = 1000;

/**
 * One run deletes at most this many batches per kind of row, so a long
 * backlog cannot keep the database busy; the next run continues.
 */
export const MAX_BATCHES = 20;

/** The moment before which a row that expired is old enough to delete. */
export function cutoffBefore(now: Date, keptDays: number): Date {
  return new Date(now.getTime() - keptDays * DAY_MS);
}
