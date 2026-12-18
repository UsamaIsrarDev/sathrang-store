import type { ReactNode } from 'react';
import { SiteHeader } from '@/components/layout/SiteHeader';

/** The shell of the public storefront. The full header and footer come with the home page. */
export default function ShopLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      {children}
    </>
  );
}
