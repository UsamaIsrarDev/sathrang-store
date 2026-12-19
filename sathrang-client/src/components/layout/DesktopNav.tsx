import Link from 'next/link';
import { HEADER_LINKS } from '@/config/site';
import { getMenuCategories } from '@/features/catalog/api';

/**
 * The row of categories under the header, from `lg`. A category with children opens a list
 * of them on hover and when the focus is inside it, so the menu also works from the keyboard.
 * The hidden list is `invisible`, which keeps its links out of the tab order until then.
 */
export async function DesktopNav() {
  const categories = await getMenuCategories();

  return (
    <nav aria-label="Categories" className="hidden border-t border-border lg:block">
      <ul className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 px-8">
        {categories.map((category) => (
          <li key={category.id} className="group relative">
            <Link
              href={`/category/${category.slug}`}
              className="inline-flex min-h-11 items-center text-sm font-medium hover:underline"
            >
              {category.name}
            </Link>
            {category.children.length > 0 && (
              <ul className="invisible absolute start-0 top-full z-40 min-w-56 rounded-md border border-border bg-surface-raised p-2 shadow-md group-focus-within:visible group-hover:visible">
                {category.children.map((child) => (
                  <li key={child.id}>
                    <Link
                      href={`/category/${child.slug}`}
                      className="flex min-h-11 items-center rounded-sm px-3 text-sm hover:bg-surface"
                    >
                      {child.name}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
        {HEADER_LINKS.map((link) => (
          <li key={link.href} className="ms-auto first:ms-0">
            <Link
              href={link.href}
              className="inline-flex min-h-11 items-center text-sm hover:underline"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
