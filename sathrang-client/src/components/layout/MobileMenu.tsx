'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Drawer } from '@/components/ui/Drawer';
import { HEADER_LINKS } from '@/config/site';
import type { CategoryNode } from '@/features/catalog/types';
import { SearchForm } from './SearchForm';

/** The menu of a phone and a tablet: a button that opens a panel with every category. */
export function MobileMenu({ categories }: { categories: CategoryNode[] }) {
  const [open, setOpen] = useState(false);
  // The header stays when the page changes, so a tapped link has to close the panel itself.
  const close = () => setOpen(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="inline-flex min-h-11 items-center px-2 text-sm font-medium lg:hidden"
      >
        Menu
      </button>
      <Drawer open={open} onClose={close} title="Menu">
        <div className="flex-1 overflow-y-auto px-6 py-4">
          <SearchForm onSubmit={close} />
          <nav aria-label="Menu" className="mt-4">
            {categories.length > 0 && <CategoryList categories={categories} onNavigate={close} />}
            <ul className="mt-4 border-t border-border pt-4">
              {HEADER_LINKS.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} onClick={close} className="flex min-h-11 items-center">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </Drawer>
    </>
  );
}

function CategoryList({
  categories,
  onNavigate,
  nested = false,
}: {
  categories: CategoryNode[];
  onNavigate: () => void;
  nested?: boolean;
}) {
  return (
    <ul className={nested ? 'ms-4 border-s border-border ps-4' : undefined}>
      {categories.map((category) => (
        <li key={category.id}>
          <Link
            href={`/category/${category.slug}`}
            onClick={onNavigate}
            className={`flex min-h-11 items-center ${nested ? 'text-sm' : 'font-medium'}`}
          >
            {category.name}
          </Link>
          {category.children.length > 0 && (
            <CategoryList categories={category.children} onNavigate={onNavigate} nested />
          )}
        </li>
      ))}
    </ul>
  );
}
