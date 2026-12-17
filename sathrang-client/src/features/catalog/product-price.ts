import { formatPrice } from '@/lib/utils/format-price';
import type { ProductListItem } from './types';

type Priced = Pick<ProductListItem, 'priceFromCents' | 'compareAtFromCents' | 'currency'>;

/** What a card shows: the price, and the old price when the product is on sale. */
export function priceLabels(product: Priced): { price: string; was: string | null } {
  const onSale =
    product.compareAtFromCents !== null && product.compareAtFromCents > product.priceFromCents;
  return {
    price: formatPrice(product.priceFromCents, product.currency),
    was: onSale ? formatPrice(product.compareAtFromCents!, product.currency) : null,
  };
}
