import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { SearchForm } from '@/components/layout/SearchForm';
import { getMenuCategories, getProducts } from '@/features/catalog/api';
import { Pagination } from '@/features/catalog/components/Pagination';
import { ProductGrid } from '@/features/catalog/components/ProductGrid';
import { SortSelect } from '@/features/catalog/components/SortSelect';
import { parseListParams, productsQuery, type RawSearchParams } from '@/features/catalog/list-params';
import { parseSearchTerm } from '@/features/catalog/search';

// Search results repeat the catalog under every possible text: search engines skip them.
export const metadata: Metadata = {
  title: 'Search',
  robots: { index: false, follow: true },
};

type Props = { searchParams: Promise<RawSearchParams> };

export default function SearchPage(props: Props) {
  return (
    <main className="mx-auto max-w-7xl px-4 py-8 md:px-6 lg:px-8">
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <SearchContent {...props} />
      </Suspense>
    </main>
  );
}

async function SearchContent({ searchParams }: Props) {
  const raw = await searchParams;
  const term = parseSearchTerm(raw.q);
  const list = parseListParams(raw);

  if (!term) {
    return (
      <>
        <h1 className="text-4xl">Search</h1>
        <SearchForm className="mt-6 max-w-xl" />
        <p className="mt-4 text-muted">Type what you are looking for.</p>
      </>
    );
  }

  const products = await getProducts(productsQuery({ search: term }, list));
  const { total, totalPages } = products.meta;
  // A page past the end (an old link) is a 404, not an empty grid.
  if (list.page > 1 && products.data.length === 0) notFound();

  const query = { q: term };
  return (
    <>
      <h1 className="text-4xl">Search results for “{term}”</h1>
      {/* The key puts the new text in the box when a link or the back button changes it. */}
      <SearchForm key={term} defaultValue={term} className="mt-6 max-w-xl" />

      {products.data.length === 0 ? (
        <NoResults term={term} />
      ) : (
        <>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-muted" aria-live="polite">
              {total === 1 ? '1 product' : `${total} products`}
            </p>
            <SortSelect basePath="/search" params={list} query={query} />
          </div>
          <div className="mt-6">
            <ProductGrid products={products.data} />
            <Pagination basePath="/search" params={list} totalPages={totalPages} query={query} />
          </div>
        </>
      )}
    </>
  );
}

async function NoResults({ term }: { term: string }) {
  const categories = await getMenuCategories();
  return (
    <div className="mt-12">
      <p className="text-lg">We found no products for “{term}”.</p>
      <p className="mt-2 text-muted">Check the spelling or try a shorter word.</p>
      {categories.length > 0 && (
        <>
          <h2 className="mt-8 text-2xl">Popular categories</h2>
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
        </>
      )}
    </div>
  );
}
