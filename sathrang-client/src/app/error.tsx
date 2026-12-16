'use client';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-7xl px-4 py-16">
      <h1 className="text-3xl">Something went wrong</h1>
      <button
        type="button"
        onClick={reset}
        className="mt-4 rounded-md bg-primary px-4 py-3 text-on-primary hover:bg-primary-hover"
      >
        Try again
      </button>
    </main>
  );
}
