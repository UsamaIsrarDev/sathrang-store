import type { Brand } from '../../generated/prisma/client';

export type BrandView = Pick<
  Brand,
  'id' | 'name' | 'slug' | 'description' | 'logoUrl'
>;

export function toBrandView(brand: Brand): BrandView {
  return {
    id: brand.id,
    name: brand.name,
    slug: brand.slug,
    description: brand.description,
    logoUrl: brand.logoUrl,
  };
}
