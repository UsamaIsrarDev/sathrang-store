/** Written from sathrang-api/docs/API.md, section 4 (catalog). */

export type PageMeta = { page: number; limit: number; total: number; totalPages: number };

export type ProductListItem = {
  id: string;
  slug: string;
  title: string;
  brand: { name: string; slug: string } | null;
  category: { name: string; slug: string };
  image: { url: string; alt: string | null } | null;
  priceFromCents: number;
  compareAtFromCents: number | null;
  currency: string;
  inStock: boolean;
  rating: { average: number | null; count: number };
};

export type CategorySummary = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
};

export type Brand = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
};

/** One entry of `GET /categories`: the whole tree, in the order to show. */
export type CategoryNode = CategorySummary & { children: CategoryNode[] };

export type CategoryDetail = CategorySummary & {
  breadcrumb: { name: string; slug: string }[];
  children: CategorySummary[];
};

export type ProductImage = { url: string; alt: string | null; position: number };

export type ProductVariant = {
  id: string;
  sku: string;
  title: string;
  priceCents: number;
  compareAtCents: number | null;
  currency: string;
  inStock: boolean;
  /** Capped by the API: 10 means "10 or more". */
  stock: number;
};

export type ProductDetail = ProductListItem & {
  description: string | null;
  origin: string | null;
  images: ProductImage[];
  variants: ProductVariant[];
};
