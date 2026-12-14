import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { Paginated } from '../../common/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { buildCategoryTree, type CategoryNode } from './category-tree';
import type { ListProductsQueryDto } from './dto/list-products-query.dto';
import { searchProducts } from './product-search';
import {
  toDetail,
  toListItem,
  type ProductDetail,
  type ProductListItem,
} from './product-view';

const RELATIONS = {
  brand: true,
  category: true,
  variants: {
    where: { isActive: true },
    orderBy: [{ position: 'asc' }, { priceCents: 'asc' }, { sku: 'asc' }],
  },
  images: { orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] },
} satisfies Prisma.ProductInclude;

/** The ids of these categories and of everything below them. */
function idsOf(nodes: CategoryNode[]): string[] {
  return nodes.flatMap((node) => [node.id, ...idsOf(node.children)]);
}

function findNode(
  nodes: CategoryNode[],
  slug: string,
): CategoryNode | undefined {
  for (const node of nodes) {
    const found = node.slug === slug ? node : findNode(node.children, slug);
    if (found) return found;
  }
  return undefined;
}

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Published products. An unknown category or brand gives an empty list. */
  async list(query: ListProductsQueryDto): Promise<Paginated<ProductListItem>> {
    const tree = await this.visibleTree();
    let roots = tree;
    if (query.category !== undefined) {
      const node = findNode(tree, query.category);
      roots = node ? [node] : [];
    }
    const categoryIds = idsOf(roots);
    const { page, limit } = query;
    if (categoryIds.length === 0) {
      return new Paginated<ProductListItem>([], { page, limit, total: 0 });
    }

    const { ids, total } = await searchProducts(
      this.prisma,
      query,
      categoryIds,
    );
    const products = await this.prisma.product.findMany({
      where: { id: { in: ids } },
      include: RELATIONS,
    });
    // `IN` returns any order, so put the products back in the searched order.
    const byId = new Map(products.map((p) => [p.id, p]));
    const items = ids.flatMap((id) => {
      const product = byId.get(id);
      // Skips a product whose last active variant was switched off meanwhile.
      return product?.variants.length ? [toListItem(product)] : [];
    });
    return new Paginated(items, { page, limit, total });
  }

  /** Anything the list would hide is "not found" here too. */
  async getBySlug(slug: string): Promise<ProductDetail> {
    const categoryIds = idsOf(await this.visibleTree());
    const product = await this.prisma.product.findFirst({
      where: {
        slug,
        status: 'PUBLISHED',
        categoryId: { in: categoryIds },
        variants: { some: { isActive: true } },
      },
      include: RELATIONS,
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }
    return toDetail(product);
  }

  /**
   * The products among `ids` that a visitor can see, in the order of `ids`.
   * Anything the public list would hide (draft, archived, hidden category, no
   * active variant) is left out. Other modules (the wishlist) use this, so
   * they never read the catalog tables themselves.
   */
  async listVisible(ids: string[]): Promise<ProductListItem[]> {
    if (ids.length === 0) return [];
    const categoryIds = idsOf(await this.visibleTree());
    const products = await this.prisma.product.findMany({
      where: {
        id: { in: ids },
        status: 'PUBLISHED',
        categoryId: { in: categoryIds },
        variants: { some: { isActive: true } },
      },
      include: RELATIONS,
    });
    const byId = new Map(products.map((p) => [p.id, p]));
    return ids.flatMap((id) => {
      const product = byId.get(id);
      return product ? [toListItem(product)] : [];
    });
  }

  private async visibleTree(): Promise<CategoryNode[]> {
    return buildCategoryTree(
      await this.prisma.category.findMany({ where: { isActive: true } }),
    );
  }
}
