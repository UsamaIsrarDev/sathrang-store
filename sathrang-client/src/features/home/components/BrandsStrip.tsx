import Image from 'next/image';
import Link from 'next/link';
import type { Brand } from '@/features/catalog/types';

/** The brands as a row of logos (a name where there is no logo), each linking to its page. */
export function BrandsStrip({ brands }: { brands: Brand[] }) {
  if (brands.length === 0) return null;
  return (
    <section aria-labelledby="home-brands">
      <h2 id="home-brands" className="text-3xl">
        Our brands
      </h2>
      <ul className="mt-6 flex flex-wrap items-center gap-4">
        {brands.map((brand) => (
          <li key={brand.id}>
            <Link
              href={`/brand/${brand.slug}`}
              className="flex h-20 min-w-32 items-center justify-center rounded-md border border-border bg-surface-raised px-4 hover:shadow-sm"
            >
              {brand.logoUrl ? (
                <>
                  <Image
                    src={brand.logoUrl}
                    alt=""
                    width={120}
                    height={48}
                    className="h-12 w-auto object-contain"
                  />
                  <span className="sr-only">{brand.name}</span>
                </>
              ) : (
                <span className="text-sm font-medium">{brand.name}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
