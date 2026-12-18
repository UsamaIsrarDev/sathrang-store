import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { getCategory, getProduct, getProducts } from '@/features/catalog/api';
import { Breadcrumb } from '@/features/catalog/components/Breadcrumb';
import { ProductGallery } from '@/features/catalog/components/ProductGallery';
import { ProductGrid } from '@/features/catalog/components/ProductGrid';
import { VariantPicker } from '@/features/catalog/components/VariantPicker';
import { AddToCart } from '@/features/cart/components/AddToCart';
import { WishlistButton } from '@/features/wishlist/components/WishlistButton';
import { productJsonLd } from '@/features/catalog/product-json-ld';
import { priceLabels } from '@/features/catalog/product-price';
import type { RawSearchParams } from '@/features/catalog/list-params';
import { selectVariant, stockLabel } from '@/features/catalog/variants';

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<RawSearchParams>;
};

const RELATED_COUNT = 4;

export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) return { title: 'Not found' };
  const description = product.description?.replace(/\s+/g, ' ').trim().slice(0, 160) || undefined;
  const url = `/product/${product.slug}`;
  return {
    title: product.title,
    description,
    // ?variant= addresses show the same product.
    alternates: { canonical: url },
    openGraph: {
      title: product.title,
      description,
      url,
      images: product.image ? [{ url: product.image.url }] : undefined,
    },
  };
}

export default function ProductPage(props: Props) {
  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <ProductContent {...props} />
      </Suspense>
    </main>
  );
}

async function ProductContent({ params, searchParams }: Props) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();

  const variant = selectVariant(product.variants, (await searchParams).variant);
  const [category, sameCategory] = await Promise.all([
    getCategory(product.category.slug),
    // One more than needed, because this product is probably in the answer.
    getProducts({ category: product.category.slug, limit: String(RELATED_COUNT + 1) }),
  ]);
  const related = sameCategory.data.filter((p) => p.id !== product.id).slice(0, RELATED_COUNT);
  const { price, was } = priceLabels({
    priceFromCents: variant.priceCents,
    compareAtFromCents: variant.compareAtCents,
    currency: variant.currency,
  });
  const crumbs = category?.breadcrumb ?? [product.category];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: productJsonLd(product, process.env.NEXT_PUBLIC_SITE_URL),
        }}
      />
      <Breadcrumb
        items={[
          { name: 'Home', href: '/' },
          ...crumbs.map((crumb) => ({ name: crumb.name, href: `/category/${crumb.slug}` })),
          { name: product.title },
        ]}
      />

      <div className="mt-6 grid gap-8 lg:grid-cols-2">
        <ProductGallery key={product.id} images={product.images} title={product.title} />

        <div className="flex flex-col gap-4">
          {product.brand && (
            <Link href={`/brand/${product.brand.slug}`} className="text-sm text-muted underline">
              {product.brand.name}
            </Link>
          )}
          <h1 className="text-4xl">{product.title}</h1>
          <p className="text-2xl">
            <span className={was ? 'font-medium text-danger' : 'font-medium'}>{price}</span>
            {was && (
              <>
                {' '}
                <s className="text-lg text-muted">
                  <span className="sr-only">Was </span>
                  {was}
                </s>
              </>
            )}
          </p>
          <p className={`text-sm font-medium ${variant.inStock ? 'text-success' : 'text-danger'}`}>
            {stockLabel(variant)}
          </p>
          <VariantPicker slug={product.slug} variants={product.variants} selected={variant} />
          <AddToCart
            key={variant.id}
            variant={{ id: variant.id, inStock: variant.inStock, stock: variant.stock }}
          />
          <WishlistButton productId={product.id} slug={product.slug} />

          {product.description && (
            <p className="mt-4 max-w-prose whitespace-pre-line">{product.description}</p>
          )}
          {product.origin && <p className="text-sm text-muted">Origin: {product.origin}</p>}
          <p className="text-sm text-muted">SKU: {variant.sku}</p>
        </div>
      </div>

      {related.length > 0 && (
        <section aria-labelledby="related-heading" className="mt-16">
          <h2 id="related-heading" className="mb-6 text-2xl">
            You may also like
          </h2>
          <ProductGrid products={related} />
        </section>
      )}
    </>
  );
}
