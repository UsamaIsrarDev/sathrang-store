'use client';

import dynamic from 'next/dynamic';
import { useStore } from '@/lib/store/create-store';
import { cartDrawer } from '../cart-ui';
import { MergeNotice } from './MergeNotice';

// The drawer's code is loaded the first time it opens, not with every page.
const CartDrawer = dynamic(() => import('./CartDrawer').then((module) => module.CartDrawer), { ssr: false });

/** What the cart puts on top of any page: the drawer and the notice after a merge. */
export function CartOverlays() {
  const { open, everOpened } = useStore(cartDrawer);

  return (
    <>
      {everOpened && <CartDrawer open={open} />}
      <MergeNotice />
    </>
  );
}
