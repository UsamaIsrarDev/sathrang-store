'use client';

import Link from 'next/link';
import { useAuth } from '../hooks/useAuth';

export function AuthStatus() {
  const { user, isLoading, signOut } = useAuth();

  if (isLoading) return <p className="text-muted">Checking your session…</p>;
  if (!user) return <Link href="/login" className="text-primary underline">Log in</Link>;

  return (
    <p>
      Signed in as {user.firstName}.{' '}
      <Link href="/account" className="text-primary underline">
        My account
      </Link>{' '}
      <button type="button" onClick={() => signOut.mutate()} className="text-primary underline">
        Log out
      </button>
    </p>
  );
}
