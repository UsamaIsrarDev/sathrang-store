import { ProductCard } from '@/features/catalog/components/ProductCard';
import type { ProductListItem } from '@/features/catalog/types';

type Props = { id: string; title: string; products: ProductListItem[] };

/**
 * A row of products. On a phone the cards scroll sideways, from `lg` they are a grid of four.
 * An empty list shows nothing at all, not an empty heading.
 */
export function ProductRow({ id, title, products }: Props) {
  if (products.length === 0) return null;
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="text-3xl">
        {title}
      </h2>
      <ul className="-mx-4 mt-6 flex snap-x gap-4 overflow-x-auto px-4 pb-2 md:-mx-6 md:px-6 lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-x-6 lg:gap-y-8 lg:overflow-visible lg:px-0 lg:pb-0">
        {products.map((product) => (
          <li key={product.id} className="w-44 shrink-0 snap-start sm:w-52 lg:w-auto">
            <ProductCard product={product} />
          </li>
        ))}
      </ul>
    </section>
  );
}
