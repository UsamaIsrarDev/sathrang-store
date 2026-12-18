'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ACCOUNT_LINKS, isActiveLink } from '../account-state';

/** A column on a large screen, a row that scrolls on a phone. */
export function AccountNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Account">
      <ul className="flex gap-2 overflow-x-auto md:flex-col">
        {ACCOUNT_LINKS.map((link) => {
          const active = isActiveLink(pathname, link.href);
          return (
            <li key={link.href} className="shrink-0">
              <Link
                href={link.href}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex min-h-11 w-full items-center rounded-md px-3 text-sm hover:bg-surface ${
                  active ? 'bg-surface font-medium' : ''
                }`}
              >
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
