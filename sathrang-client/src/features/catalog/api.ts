import { ApiError } from '@/lib/api/api-error';
import { serverApi, serverApiList } from '@/lib/api/server';
import type {
  Brand,
  CategoryDetail,
  CategoryNode,
  PageMeta,
  ProductDetail,
  ProductListItem,
} from './types';

const CATALOG_SECONDS = 60;
/** The home page, the menu and the footer change rarely (docs/FRONTEND.md, section 2). */
const HOME_SECONDS = 300;
/** How many products a home page row holds. */
export const HOME_ROW_SIZE = 8;

/** `null` when the category does not exist (or is hidden): the page answers 404. */
export async function getCategory(slug: string): Promise<CategoryDetail | null> {
  try {
    return await serverApi<CategoryDetail>(`/categories/${encodeURIComponent(slug)}`, {
      revalidate: CATALOG_SECONDS,
    });
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 404) return null;
    throw error;
  }
}

export function getProducts(query: Record<string, string>) {
  return serverApiList<ProductListItem, PageMeta>('/products', {
    query,
    revalidate: CATALOG_SECONDS,
  });
}

/** `null` when the product does not exist or is not published: the page answers 404. */
export async function getProduct(slug: string): Promise<ProductDetail | null> {
  try {
    return await serverApi<ProductDetail>(`/products/${encodeURIComponent(slug)}`, {
      revalidate: CATALOG_SECONDS,
    });
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 404) return null;
    throw error;
  }
}

/** The category tree for the home page tiles. */
export function getCategoryTree(): Promise<CategoryNode[]> {
  return serverApi<CategoryNode[]>('/categories', { revalidate: HOME_SECONDS });
}

/**
 * The tree for the menu and the footer. Both sit on every page, so a broken API must not
 * take the whole site down with it: the menu is empty and the page still opens.
 */
export async function getMenuCategories(): Promise<CategoryNode[]> {
  try {
    return await getCategoryTree();
  } catch {
    return [];
  }
}

/** A home page row: the products the shop marked as featured, or as new. */
export async function getHomeProducts(flag: 'isFeatured' | 'isNew'): Promise<ProductListItem[]> {
  const { data } = await serverApiList<ProductListItem, PageMeta>('/products', {
    query: { [flag]: 'true', limit: String(HOME_ROW_SIZE) },
    revalidate: HOME_SECONDS,
  });
  return data;
}

/** `null` when the brand does not exist or is inactive: the page answers 404. */
export async function getBrand(slug: string): Promise<Brand | null> {
  try {
    return await serverApi<Brand>(`/brands/${encodeURIComponent(slug)}`, {
      revalidate: CATALOG_SECONDS,
    });
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 404) return null;
    throw error;
  }
}

/** The active brands, A to Z, for the strip on the home page. */
export function getBrands(): Promise<Brand[]> {
  return serverApi<Brand[]>('/brands', { revalidate: HOME_SECONDS });
}
