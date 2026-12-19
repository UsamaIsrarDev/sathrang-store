import Image from 'next/image';
import Link from 'next/link';
import type { CategoryNode } from '@/features/catalog/types';

/** The top level of the category tree as tiles. A category without a picture shows its name only. */
export function CategoryTiles({ categories }: { categories: CategoryNode[] }) {
  return (
    <section id="categories" aria-labelledby="home-categories" className="scroll-mt-20">
      <h2 id="home-categories" className="text-3xl">
        Shop by category
      </h2>
      <ul className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        {categories.map((category) => (
          <li key={category.id}>
            <Link
              href={`/category/${category.slug}`}
              className="group flex h-full flex-col overflow-hidden rounded-lg border border-border bg-surface hover:shadow-sm"
            >
              <span className="relative block aspect-4/3 bg-surface">
                {category.imageUrl && (
                  <Image
                    src={category.imageUrl}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
                    className="object-cover transition-transform group-hover:scale-105"
                  />
                )}
              </span>
              <span className="px-4 py-3 text-base font-medium">{category.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
