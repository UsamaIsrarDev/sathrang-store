export type CartLine = {
  id: string;
  variantId: string;
  productId: string;
  productSlug: string;
  productTitle: string;
  variantTitle: string;
  image: string | null;
  /** The current price: a cart keeps no price of its own. */
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  /** The variant can be bought now and the stock covers the quantity. */
  available: boolean;
  /** How many units can be bought now. The API reports at most 10, meaning "10 or more". */
  availableQuantity: number;
};

export type Cart = {
  items: CartLine[];
  /** Units in all lines, available or not. */
  itemCount: number;
  /** Only the available lines: those are what checkout can buy. */
  subtotalCents: number;
  currency: string;
  /** Only a guest cart has one: the token to send as `X-Cart-Token`. */
  guestToken: string | null;
};

export type MergeAdjustment = { variantId: string; requested: number; added: number };

export type MergeResult = Cart & { adjustments: MergeAdjustment[] };
