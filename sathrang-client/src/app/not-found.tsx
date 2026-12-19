import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { NotFoundView } from '@/features/static/NotFoundView';

/** An address that matches no page at all. It is outside the shop layout, so it adds the shell itself. */
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <NotFoundView />
      <SiteFooter />
    </>
  );
}
