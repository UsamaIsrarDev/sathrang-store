import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Hero } from '@/features/home/components/Hero';
import { HomeSections } from '@/features/home/components/HomeSections';
import { TrustPoints } from '@/features/home/components/TrustPoints';

// The title and description come from the root layout.
export const metadata: Metadata = { alternates: { canonical: '/' } };

export default function HomePage() {
  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-16 px-4 py-8 md:px-6 lg:px-8">
      <Hero />
      {/* The lists come from the API; the shell around them is prerendered. */}
      <Suspense fallback={<p role="status" className="min-h-96 text-muted">Loading…</p>}>
        <HomeSections />
      </Suspense>
      <TrustPoints />
    </main>
  );
}
