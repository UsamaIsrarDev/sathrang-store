import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { getCategory, getProducts } from '@/features/catalog/api';
import { Breadcrumb } from '@/features/catalog/components/Breadcrumb';
import { Pagination } from '@/features/catalog/components/Pagination';
import { ProductGrid } from '@/features/catalog/components/ProductGrid';
import { SortSelect } from '@/features/catalog/components/SortSelect';
import { parseListParams, productsQuery, type RawSearchParams } from '@/features/catalog/list-params';

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<RawSearchParams>;
};

export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategory(slug);
  if (!category) return { title: 'Not found' };
  return {
    title: category.name,
    description: category.description ?? undefined,
    // The first page is the canonical one: ?page= and ?sort= variants repeat its products.
    alternates: { canonical: `/category/${category.slug}` },
  };
}

export default function CategoryPage(props: Props) {
  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <CategoryContent {...props} />
      </Suspense>
    </main>
  );
}

async function CategoryContent({ params, searchParams }: Props) {
  const { slug } = await params;
  const list = parseListParams(await searchParams);
  const [category, products] = await Promise.all([
    getCategory(slug),
    getProducts(productsQuery({ category: slug }, list)),
  ]);
  if (!category) notFound();

  const basePath = `/category/${category.slug}`;
  const { total, totalPages } = products.meta;
  // A page past the end (an old link) is a 404, not an empty grid.
  if (list.page > 1 && products.data.length === 0) notFound();

  return (
    <>
      <Breadcrumb
        items={[
          { name: 'Home', href: '/' },
          ...category.breadcrumb.map((crumb, index, all) =>
            index === all.length - 1
              ? { name: crumb.name }
              : { name: crumb.name, href: `/category/${crumb.slug}` },
          ),
        ]}
      />
      <h1 className="mt-4 text-4xl">{category.name}</h1>
      {category.description && <p className="mt-2 max-w-2xl text-muted">{category.description}</p>}

      {category.children.length > 0 && (
        <ul className="mt-6 flex flex-wrap gap-2">
          {category.children.map((child) => (
            <li key={child.id}>
              <a
                href={`/category/${child.slug}`}
                className="inline-flex min-h-11 items-center rounded-md border border-border-strong px-4 text-sm hover:bg-surface"
              >
                {child.name}
              </a>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-muted" aria-live="polite">
          {total === 1 ? '1 product' : `${total} products`}
        </p>
        <SortSelect basePath={basePath} params={list} />
      </div>

      {products.data.length === 0 ? (
        <p className="mt-12 text-center text-muted">There are no products in this category yet.</p>
      ) : (
        <div className="mt-6">
          <ProductGrid products={products.data} />
          <Pagination basePath={basePath} params={list} totalPages={totalPages} />
        </div>
      )}
    </>
  );
}

