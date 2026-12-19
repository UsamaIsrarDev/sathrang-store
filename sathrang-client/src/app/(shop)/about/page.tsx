import type { Metadata } from 'next';
import Link from 'next/link';
import { ABOUT } from '@/config/site';

export const metadata: Metadata = {
  title: ABOUT.title,
  description: ABOUT.intro[0],
  alternates: { canonical: '/about' },
};

/** A static page: the words are in `config/site.ts`, nothing is read from the API. */
export default function AboutPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 md:px-6 lg:px-8">
      <h1 className="text-4xl">{ABOUT.title}</h1>
      <div className="mt-6 space-y-4">
        {ABOUT.intro.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>

      <h2 className="mt-12 text-3xl">What we care about</h2>
      <ul className="mt-6 space-y-6">
        {ABOUT.values.map((value) => (
          <li key={value.title}>
            <h3 className="text-xl">{value.title}</h3>
            <p className="mt-1 text-muted">{value.text}</p>
          </li>
        ))}
      </ul>

      <Link
        href="/"
        className="mt-12 inline-flex min-h-11 items-center rounded-md bg-primary px-6 text-sm font-medium text-on-primary hover:bg-primary-hover"
      >
        Back to the shop
      </Link>
    </main>
  );
}
