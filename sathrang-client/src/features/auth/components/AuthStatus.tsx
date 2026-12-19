'use client';

import Link from 'next/link';
import { useAuth } from '../hooks/useAuth';

/**
 * The account link of the header: "Log in" for a visitor, "Account" for a customer.
 * Logging out is on the account pages, so the header stays one short link on a phone.
 */
export function AuthStatus() {
  const { user, isLoading } = useAuth();

  // Keeps the room of the link while the session is being restored, so nothing jumps.
  if (isLoading) return <span aria-hidden="true" className="inline-block min-h-11 w-14" />;

  return (
    <Link
      href={user ? '/account' : '/login'}
      className="inline-flex min-h-11 items-center hover:underline"
    >
      {user ? 'Account' : 'Log in'}
    </Link>
  );
}
