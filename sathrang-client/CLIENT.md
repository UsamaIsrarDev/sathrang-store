# Sathrang Client

Next.js + TypeScript frontend for the Sathrang store: the public storefront, the customer account area and the admin panel.

> **Status:** planned. This file is the blueprint; sections are updated as each feature is merged.

## Stack

| Concern | Choice |
| --- | --- |
| Framework | Next.js (App Router), React, TypeScript (strict) |
| Styling | Tailwind CSS with centralised design tokens |
| Server data | TanStack React Query |
| Client state | A small store of our own (cart drawer, notices; UI only) |
| Forms | React Hook Form + Zod |
| HTTP | One typed fetch wrapper in `src/lib/api` |
| Payments | `@stripe/stripe-js`, PayPal JS SDK |
| Tables and charts | TanStack Table, Recharts (admin) |
| Tests | Vitest + Testing Library, Playwright (e2e) |

## Route map

| Route group | Path | Page | Access |
| --- | --- | --- | --- |
| `(shop)` | `/` | Home: banners, categories, brands, featured products, newsletter | Public |
| | `/category/[slug]` | Product listing with filters and sorting | Public |
| | `/brand/[slug]` | Brand products | Public |
| | `/product/[slug]` | Product details, variants, reviews | Public |
| | `/search` | Search results | Public |
| | `/cart` | Cart | Public |
| | `/checkout`, `/checkout/processing`, `/checkout/success` | Checkout and payment result | Customer |
| | `/blog`, `/blog/[slug]` | Journal | Public |
| | `/about`, `/contact`, `/track-order` | Static pages | Public |
| `(auth)` | `/login`, `/register`, `/forgot-password`, `/reset-password` | Authentication | Public |
| `(account)` | `/account`, `/account/orders`, `/account/orders/[number]`, `/account/addresses`, `/account/wishlist`, `/account/reviews`, `/account/profile` | Customer area | Customer |
| `admin` | `/admin` | Dashboard with charts | Staff |
| | `/admin/products`, `/admin/products/new`, `/admin/products/[id]`, `/admin/brands`, `/admin/categories`, `/admin/banners` | Catalog management | Staff |
| | `/admin/orders`, `/admin/orders/[id]`, `/admin/inventory`, `/admin/reviews`, `/admin/blog`, `/admin/messages` | Operations | Staff |
| | `/admin/customers`, `/admin/settings` | Users and settings | Admin |

Access is guarded by the `(account)` and `admin` layouts (redirect) **and** by the API (the real security).

What each page shows and which endpoints it calls: [docs/PAGES.md](docs/PAGES.md). How rendering, data and auth work: [docs/FRONTEND.md](docs/FRONTEND.md). Colours, fonts and components: [docs/UI_DESIGN.md](docs/UI_DESIGN.md).

## Folder structure

```text
sathrang-client/
  public/                      static files, favicon
  src/
    app/
      (shop)/ (auth)/ (account)/ admin/
      layout.tsx  not-found.tsx  error.tsx
    features/                  one folder per feature
      catalog/   cart/   checkout/   orders/   reviews/   auth/   admin/
        components/            presentational components (props in, JSX out)
        hooks/                 data and logic (React Query, form logic)
        api.ts                 calls to the API for this feature
        types.ts
    components/
      ui/                      Button, Input, Select, CountrySelect, Modal, Badge, Skeleton ...
      layout/                  Header, Navbar, Footer, AnnouncementBar, AdminSidebar
    lib/
      api/                     fetch wrapper, error handling
      auth/                    session helpers
      utils/                   formatPrice, slugify, cn
    styles/
      globals.css
      tokens                   colours, spacing, typography (single source)
    config/                    site config, navigation
  .env.example
```

## Conventions

1. **Hook and presentational separation.** Components render; hooks fetch and compute. A component file does not call the API directly.
2. **Colocation.** A feature keeps its components, hooks, API calls and types together under `features/<name>/`.
3. **Centralised design tokens.** Colours, spacing, fonts and radii are defined once in the Tailwind theme / `styles`. No hard-coded hex values in components.
4. **Server Components by default.** Add `"use client"` only for interactivity. Product, category and brand pages are server-rendered for SEO.
5. **Types come from the API contract.** No `any`. Validate untrusted data at the boundary with Zod.
6. **No hard-coded content.** Banners, categories, brands and menus come from the API (the old project hard-coded them).
7. **Accessibility.** Semantic HTML, labels on inputs, keyboard navigation, visible focus, alt text on images.
8. **Prices** arrive as integer cents. Format only at the edge with `formatPrice()`.
9. **Images** use `next/image` with explicit sizes and remote patterns for the image host.
10. **Naming.** Components `PascalCase.tsx`, hooks `useThing.ts`, everything else `kebab-case.ts`.

## Auth handling

- Login calls the API; the refresh token is an httpOnly cookie set by the API, the access token lives in memory.
- A guest cart token is stored in a cookie and merged into the customer cart after login.
- Never store tokens in `localStorage` or `sessionStorage` (the old project used `sessionStorage`).

## Environment variables

Copy `.env.example` to `.env.local`. Never commit `.env.local`.

| Variable | Purpose |
| --- | --- |
| `API_ORIGIN` | Where the Next.js server reaches the API (rewrite target) |
| `NEXT_PUBLIC_API_URL` | API base URL, normally `/api/v1` |
| `NEXT_PUBLIC_SITE_URL` | Public site URL (metadata, sitemap) |
| `IMAGE_HOSTNAME` | Host name that serves product images (the S3 bucket or its CDN), without `https://`. Without it `next/image` refuses every remote image, so product cards show no picture |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe publishable key (`pk_test_...` in development). Without it the payment step says that card payments are not set up |
| `NEXT_PUBLIC_PAYPAL_CLIENT_ID` | PayPal client id |

Only `NEXT_PUBLIC_*` values reach the browser. Secret keys never belong here.

## Scripts

| Command | Action |
| --- | --- |
| `pnpm dev` | Dev server on http://localhost:3000 |
| `pnpm build` | Production build |
| `pnpm start` | Run the production build |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm test` | Unit tests |
| `pnpm test:e2e` | Playwright tests |

## Reusing assets from the old project

Hero, collection and product images, and the five locale files (`en`, `it`, `fr`, `de`, `es`) from the old project may be reused. Check image rights first: some old placeholders were taken from another shop's template. Details in [../docs/OLD_PROJECT.md](../docs/OLD_PROJECT.md).

## Branches and commits

Follow the Git workflow in the root [README](../README.md#git-workflow). Examples: `feature/storefront-catalog`, `feat(client): add product filters`.