import { ApiError } from '@/lib/api/api-error';
import { serverApi, serverApiList } from '@/lib/api/server';
import type { CategoryDetail, PageMeta, ProductDetail, ProductListItem } from './types';

const CATALOG_SECONDS = 60;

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
