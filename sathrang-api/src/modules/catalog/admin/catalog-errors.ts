import { ConflictException } from '@nestjs/common';
import { FieldValidationException } from '../../../common/exceptions/field-validation.exception';
import { slugify } from '../slug';

/**
 * Turns the two Prisma errors an admin can cause into HTTP errors: a taken
 * unique value (409) and a record that no longer exists (404).
 */
export function toCatalogError(
  error: unknown,
  conflict: string,
  notFound: Error,
): unknown {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === 'P2002') return new ConflictException(conflict);
  if (code === 'P2025') return notFound;
  return error;
}

/** The slug that was sent, or one made from the name. */
export function slugFor(name: string, slug?: string): string {
  const result = slug ?? slugify(name);
  if (!result) {
    throw new FieldValidationException(
      'slug',
      'Cannot make a slug from this name, send one',
    );
  }
  return result;
}

/** A PATCH with no fields is a client mistake, not a successful no-op. */
export function assertHasChanges(dto: object): void {
  if (Object.values(dto).every((value) => value === undefined)) {
    throw new FieldValidationException(
      'body',
      'Send at least one field to update',
    );
  }
}
