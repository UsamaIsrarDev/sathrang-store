import { AuthStatus } from '@/features/auth/components/AuthStatus';

export default function HomePage() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-16">
      <h1 className="text-4xl">Sathrang</h1>
      <p className="mt-4 text-muted">The storefront is being built.</p>
      <div className="mt-6">
        <AuthStatus />
      </div>
    </main>
  );
}
