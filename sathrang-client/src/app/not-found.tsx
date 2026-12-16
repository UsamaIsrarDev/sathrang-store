import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-16">
      <h1 className="text-3xl">Page not found</h1>
      <Link href="/" className="mt-4 inline-block text-primary underline">
        Back to the shop
      </Link>
    </main>
  );
}
