import { getBrands, getCategoryTree, getHomeProducts } from '@/features/catalog/api';
import { BrandsStrip } from './BrandsStrip';
import { CategoryTiles } from './CategoryTiles';
import { ProductRow } from './ProductRow';

/**
 * The parts of the home page that come from the API, loaded together. If one call fails the
 * whole page shows the error page (docs/PAGES.md, 1.1); an empty list only hides its section.
 */
export async function HomeSections() {
  const [categories, featured, brands, arrivals] = await Promise.all([
    getCategoryTree(),
    getHomeProducts('isFeatured'),
    getBrands(),
    getHomeProducts('isNew'),
  ]);

  return (
    <>
      {categories.length > 0 && <CategoryTiles categories={categories} />}
      <ProductRow id="home-featured" title="Featured" products={featured} />
      <BrandsStrip brands={brands} />
      <ProductRow id="home-new" title="New arrivals" products={arrivals} />
    </>
  );
}
