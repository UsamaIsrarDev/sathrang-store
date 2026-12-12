import type { ProductStatus } from '../src/generated/prisma/enums';

// Sample data for local development, modelled on the categories of
// naturaliimport.com. The brands are made up. Image URLs are placeholders
// until the image storage (Cloudinary or S3) is decided.

export interface BrandSeed {
  name: string;
  slug: string;
  description: string;
}

export interface CategorySeed {
  name: string;
  slug: string;
  description: string;
  position: number;
  // Top-level categories have no parent. A parent must be listed before its children.
  parentSlug?: string;
}

export interface VariantSeed {
  sku: string;
  title: string;
  options?: Record<string, string>;
  priceCents: number;
  compareAtCents?: number;
  weightGrams: number;
  stock: number;
}

export interface ProductSeed {
  slug: string;
  title: string;
  description: string;
  origin?: string;
  status: ProductStatus;
  isFeatured: boolean;
  isNew: boolean;
  brandSlug?: string;
  categorySlug: string;
  images: { url: string; alt: string }[];
  variants: VariantSeed[];
}

const placeholder = (text: string) =>
  `https://placehold.co/800x800/png?text=${encodeURIComponent(text)}`;

export const brands: BrandSeed[] = [
  {
    name: 'Sathrang Naturals',
    slug: 'sathrang-naturals',
    description: 'Hand-rolled incense and natural wellness products.',
  },
  {
    name: 'Stone & Sage',
    slug: 'stone-and-sage',
    description: 'Ethically sourced minerals, crystals and tumbled stones.',
  },
  {
    name: 'Ganga Craft',
    slug: 'ganga-craft',
    description: 'Ceramic and brass pieces made by small workshops.',
  },
  {
    name: 'Aroma Atelier',
    slug: 'aroma-atelier',
    description: 'Soaps, essential oils and bath care.',
  },
];

export const categories: CategorySeed[] = [
  {
    name: 'Incense and Perfumes',
    slug: 'incense-and-perfumes',
    description: 'Incense, resins and herbs for the home.',
    position: 1,
  },
  {
    name: 'Minerals and Jewelry',
    slug: 'minerals-and-jewelry',
    description: 'Crystals, stones and jewelry.',
    position: 2,
  },
  {
    name: 'Crafts and Decoration',
    slug: 'crafts-and-decoration',
    description: 'Handmade objects for the home.',
    position: 3,
  },
  {
    name: 'Bath and Cosmetics',
    slug: 'bath-and-cosmetics',
    description: 'Natural soaps, oils and body care.',
    position: 4,
  },
  {
    name: 'Incense Sticks',
    slug: 'incense-sticks',
    description: 'Hand-rolled incense sticks.',
    position: 1,
    parentSlug: 'incense-and-perfumes',
  },
  {
    name: 'Resins and Herbs',
    slug: 'resins-and-herbs',
    description: 'Natural resins and dried herbs for burning.',
    position: 2,
    parentSlug: 'incense-and-perfumes',
  },
  {
    name: 'Raw Crystals',
    slug: 'raw-crystals',
    description: 'Uncut crystals and clusters.',
    position: 1,
    parentSlug: 'minerals-and-jewelry',
  },
  {
    name: 'Tumbled Stones',
    slug: 'tumbled-stones',
    description: 'Polished stones, sold by weight.',
    position: 2,
    parentSlug: 'minerals-and-jewelry',
  },
  {
    name: 'Incense Burners',
    slug: 'incense-burners',
    description: 'Holders and burners for sticks and cones.',
    position: 1,
    parentSlug: 'crafts-and-decoration',
  },
  {
    name: 'Soaps',
    slug: 'soaps',
    description: 'Handmade natural soaps.',
    position: 1,
    parentSlug: 'bath-and-cosmetics',
  },
  {
    name: 'Essential Oils',
    slug: 'essential-oils',
    description: 'Pure essential oils.',
    position: 2,
    parentSlug: 'bath-and-cosmetics',
  },
];

export const products: ProductSeed[] = [
  {
    slug: 'white-sage-incense-sticks',
    title: 'White Sage Incense Sticks',
    description:
      'Hand-rolled incense sticks with a clean, herbal scent. Burns for about 40 minutes.',
    origin: 'India',
    status: 'PUBLISHED',
    isFeatured: true,
    isNew: false,
    brandSlug: 'sathrang-naturals',
    categorySlug: 'incense-sticks',
    images: [
      {
        url: placeholder('White Sage'),
        alt: 'White sage incense sticks in a box',
      },
    ],
    variants: [
      {
        sku: 'INC-SAGE-15',
        title: '15 sticks',
        options: { quantity: '15 sticks' },
        priceCents: 390,
        weightGrams: 40,
        stock: 120,
      },
      {
        sku: 'INC-SAGE-50',
        title: '50 sticks',
        options: { quantity: '50 sticks' },
        priceCents: 990,
        compareAtCents: 1190,
        weightGrams: 120,
        stock: 60,
      },
    ],
  },
  {
    slug: 'sandalwood-incense-sticks',
    title: 'Sandalwood Incense Sticks',
    description:
      'Warm, woody sandalwood incense. A classic for meditation and evenings.',
    origin: 'India',
    status: 'PUBLISHED',
    isFeatured: true,
    isNew: true,
    brandSlug: 'sathrang-naturals',
    categorySlug: 'incense-sticks',
    images: [
      {
        url: placeholder('Sandalwood'),
        alt: 'Sandalwood incense sticks',
      },
    ],
    variants: [
      {
        sku: 'INC-SANDAL-15',
        title: '15 sticks',
        options: { quantity: '15 sticks' },
        priceCents: 450,
        weightGrams: 45,
        stock: 90,
      },
    ],
  },
  {
    slug: 'frankincense-resin',
    title: 'Frankincense Resin',
    description:
      'Natural frankincense tears, to burn on charcoal. Fresh, citrus and pine notes.',
    origin: 'Oman',
    status: 'PUBLISHED',
    isFeatured: false,
    isNew: false,
    brandSlug: 'sathrang-naturals',
    categorySlug: 'resins-and-herbs',
    images: [
      {
        url: placeholder('Frankincense'),
        alt: 'Frankincense resin tears in a bowl',
      },
    ],
    variants: [
      {
        sku: 'RES-FRANK-25',
        title: '25 g',
        options: { weight: '25 g' },
        priceCents: 590,
        weightGrams: 25,
        stock: 70,
      },
      {
        sku: 'RES-FRANK-100',
        title: '100 g',
        options: { weight: '100 g' },
        priceCents: 1890,
        compareAtCents: 2190,
        weightGrams: 100,
        stock: 30,
      },
    ],
  },
  {
    slug: 'amethyst-raw-crystal',
    title: 'Amethyst Raw Crystal',
    description:
      'Natural amethyst, uncut. Each piece is unique, so shape and shade vary.',
    origin: 'Brazil',
    status: 'PUBLISHED',
    isFeatured: true,
    isNew: false,
    brandSlug: 'stone-and-sage',
    categorySlug: 'raw-crystals',
    images: [
      {
        url: placeholder('Amethyst'),
        alt: 'Raw amethyst crystal',
      },
    ],
    variants: [
      {
        sku: 'MIN-AMETHYST-S',
        title: 'Small',
        options: { size: 'Small' },
        priceCents: 790,
        weightGrams: 80,
        stock: 40,
      },
      {
        sku: 'MIN-AMETHYST-M',
        title: 'Medium',
        options: { size: 'Medium' },
        priceCents: 1590,
        weightGrams: 200,
        stock: 25,
      },
      {
        sku: 'MIN-AMETHYST-L',
        title: 'Large',
        options: { size: 'Large' },
        priceCents: 3490,
        weightGrams: 500,
        stock: 4,
      },
    ],
  },
  {
    slug: 'rose-quartz-tumbled-stones',
    title: 'Rose Quartz Tumbled Stones',
    description: 'Smooth, polished rose quartz stones, sold by weight.',
    origin: 'Madagascar',
    status: 'PUBLISHED',
    isFeatured: false,
    isNew: true,
    brandSlug: 'stone-and-sage',
    categorySlug: 'tumbled-stones',
    images: [
      {
        url: placeholder('Rose Quartz'),
        alt: 'Tumbled rose quartz stones',
      },
    ],
    variants: [
      {
        sku: 'MIN-ROSEQ-100',
        title: '100 g',
        options: { weight: '100 g' },
        priceCents: 690,
        weightGrams: 100,
        stock: 80,
      },
      {
        sku: 'MIN-ROSEQ-250',
        title: '250 g',
        options: { weight: '250 g' },
        priceCents: 1490,
        weightGrams: 250,
        stock: 45,
      },
    ],
  },
  {
    slug: 'ceramic-incense-burner',
    title: 'Ceramic Incense Burner',
    description:
      'Handmade ceramic holder for incense sticks, with a tray for the ash.',
    origin: 'India',
    status: 'PUBLISHED',
    isFeatured: false,
    isNew: false,
    brandSlug: 'ganga-craft',
    categorySlug: 'incense-burners',
    images: [
      {
        url: placeholder('Incense Burner'),
        alt: 'Ceramic incense burner',
      },
    ],
    variants: [
      {
        sku: 'CRF-BURNER-BLUE',
        title: 'Blue',
        options: { colour: 'Blue' },
        priceCents: 1290,
        weightGrams: 220,
        stock: 35,
      },
      {
        sku: 'CRF-BURNER-TERRA',
        title: 'Terracotta',
        options: { colour: 'Terracotta' },
        priceCents: 1290,
        weightGrams: 220,
        stock: 0,
      },
    ],
  },
  {
    slug: 'lavender-soap',
    title: 'Lavender Soap',
    description: 'Handmade soap with lavender oil. 100 g bar.',
    origin: 'France',
    status: 'PUBLISHED',
    isFeatured: false,
    isNew: false,
    brandSlug: 'aroma-atelier',
    categorySlug: 'soaps',
    images: [
      {
        url: placeholder('Lavender Soap'),
        alt: 'Lavender soap bar',
      },
    ],
    variants: [
      {
        sku: 'BTH-SOAP-LAV',
        title: '100 g bar',
        options: { weight: '100 g' },
        priceCents: 450,
        weightGrams: 100,
        stock: 150,
      },
    ],
  },
  {
    slug: 'lavender-essential-oil',
    title: 'Lavender Essential Oil',
    description: 'Pure lavender essential oil in a dark glass bottle.',
    origin: 'France',
    status: 'PUBLISHED',
    isFeatured: true,
    isNew: false,
    brandSlug: 'aroma-atelier',
    categorySlug: 'essential-oils',
    images: [
      {
        url: placeholder('Lavender Oil'),
        alt: 'Lavender essential oil bottle',
      },
    ],
    variants: [
      {
        sku: 'BTH-OIL-LAV-10',
        title: '10 ml',
        options: { volume: '10 ml' },
        priceCents: 790,
        weightGrams: 40,
        stock: 100,
      },
      {
        sku: 'BTH-OIL-LAV-30',
        title: '30 ml',
        options: { volume: '30 ml' },
        priceCents: 1890,
        compareAtCents: 2190,
        weightGrams: 90,
        stock: 50,
      },
    ],
  },
  {
    // A draft, so the storefront has something it must not show.
    slug: 'palo-santo-sticks',
    title: 'Palo Santo Sticks',
    description: 'Draft product, not published yet.',
    origin: 'Peru',
    status: 'DRAFT',
    isFeatured: false,
    isNew: false,
    brandSlug: 'sathrang-naturals',
    categorySlug: 'resins-and-herbs',
    images: [
      {
        url: placeholder('Palo Santo'),
        alt: 'Palo santo sticks',
      },
    ],
    variants: [
      {
        sku: 'RES-PALO-6',
        title: '6 sticks',
        options: { quantity: '6 sticks' },
        priceCents: 690,
        weightGrams: 30,
        stock: 20,
      },
    ],
  },
];
