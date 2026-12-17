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

export type CategoryDetail = CategorySummary & {
  breadcrumb: { name: string; slug: string }[];
  children: CategorySummary[];
};
