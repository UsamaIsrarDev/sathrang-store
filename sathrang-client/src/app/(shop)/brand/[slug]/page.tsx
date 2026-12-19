import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { getBrand, getProducts } from '@/features/catalog/api';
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
  const brand = await getBrand(slug);
  if (!brand) return { title: 'Not found' };
  return {
    title: brand.name,
    description: brand.description ?? undefined,
    // The first page is the canonical one: ?page= and ?sort= variants repeat its products.
    alternates: { canonical: `/brand/${brand.slug}` },
  };
}

export default function BrandPage(props: Props) {
  return (
    <main className="mx-auto max-w-7xl px-4 py-8 md:px-6 lg:px-8">
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <BrandContent {...props} />
      </Suspense>
    </main>
  );
}

async function BrandContent({ params, searchParams }: Props) {
  const { slug } = await params;
  const list = parseListParams(await searchParams);
  const [brand, products] = await Promise.all([
    getBrand(slug),
    getProducts(productsQuery({ brand: slug }, list)),
  ]);
  if (!brand) notFound();

  const basePath = `/brand/${brand.slug}`;
  const { total, totalPages } = products.meta;
  // A page past the end (an old link) is a 404, not an empty grid.
  if (list.page > 1 && products.data.length === 0) notFound();

  return (
    <>
      <Breadcrumb items={[{ name: 'Home', href: '/' }, { name: brand.name }]} />
      <div className="mt-4 flex items-center gap-4">
        {brand.logoUrl && (
          <Image
            src={brand.logoUrl}
            alt=""
            width={96}
            height={96}
            className="size-24 shrink-0 rounded-md bg-surface object-contain"
          />
        )}
        <h1 className="text-4xl">{brand.name}</h1>
      </div>
      {brand.description && <p className="mt-2 max-w-2xl text-muted">{brand.description}</p>}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-muted" aria-live="polite">
          {total === 1 ? '1 product' : `${total} products`}
        </p>
        <SortSelect basePath={basePath} params={list} />
      </div>

      {products.data.length === 0 ? (
        <p className="mt-12 text-center text-muted">There are no products from this brand yet.</p>
      ) : (
        <div className="mt-6">
          <ProductGrid products={products.data} />
          <Pagination basePath={basePath} params={list} totalPages={totalPages} />
        </div>
      )}
    </>
  );
}
