import Link from 'next/link';
import { Suspense } from 'react';
import { SearchForm } from '@/components/layout/SearchForm';
import { getMenuCategories } from '@/features/catalog/api';

/** The content of the 404 page: a friendly line, a search box and the main categories. */
export function NotFoundView() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-16 md:px-6 lg:px-8">
      <h1 className="text-4xl">Page not found</h1>
      <p className="mt-4 text-muted">
        We could not find that page. It may have moved, or the address may have a typing mistake.
        Try a search, or pick a category.
      </p>
      <SearchForm className="mt-6 max-w-xl" />
      <Suspense fallback={null}>
        <PopularCategories />
      </Suspense>
      <Link href="/" className="mt-8 inline-block text-primary underline">
        Back to the shop
      </Link>
    </main>
  );
}

async function PopularCategories() {
  const categories = await getMenuCategories();
  if (categories.length === 0) return null;
  return (
    <section aria-labelledby="not-found-categories" className="mt-10">
      <h2 id="not-found-categories" className="text-2xl">
        Popular categories
      </h2>
      <ul className="mt-4 flex flex-wrap gap-2">
        {categories.map((category) => (
          <li key={category.id}>
            <Link
              href={`/category/${category.slug}`}
              className="inline-flex min-h-11 items-center rounded-md border border-border-strong px-4 text-sm hover:bg-surface"
            >
              {category.name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
