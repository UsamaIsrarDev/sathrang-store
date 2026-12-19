import Link from 'next/link';
import { Suspense } from 'react';
import { FOOTER_ABOUT, FOOTER_HELP_LINKS, SITE_NAME } from '@/config/site';
import { getMenuCategories } from '@/features/catalog/api';

const linkClass = 'inline-flex min-h-11 items-center hover:underline';

/** The bottom of the storefront: what the shop is, its categories and the customer links. */
export function SiteFooter() {
  return (
    <footer className="mt-16 bg-footer-bg text-bg">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 md:grid-cols-3 md:px-6 lg:px-8">
        <div>
          <p className="font-heading text-2xl font-semibold">{SITE_NAME}</p>
          <p className="mt-2 max-w-xs text-sm text-bg/70">{FOOTER_ABOUT}</p>
        </div>
        <Suspense fallback={null}>
          <FooterShop />
        </Suspense>
        <nav aria-label="Customer links">
          <h2 className="text-lg text-bg">Your orders</h2>
          <ul className="mt-2 text-sm">
            {FOOTER_HELP_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={linkClass}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="border-t border-bg/20">
        <p className="mx-auto max-w-7xl px-4 py-4 text-sm text-bg/70 md:px-6 lg:px-8">
          © {SITE_NAME}. All rights reserved.
        </p>
      </div>
    </footer>
  );
}

async function FooterShop() {
  const categories = await getMenuCategories();
  if (categories.length === 0) return null;
  return (
    <nav aria-label="Shop">
      <h2 className="text-lg text-bg">Shop</h2>
      <ul className="mt-2 text-sm">
        {categories.map((category) => (
          <li key={category.id}>
            <Link href={`/category/${category.slug}`} className={linkClass}>
              {category.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
