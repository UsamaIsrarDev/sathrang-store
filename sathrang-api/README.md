# Sathrang API

NestJS + TypeScript REST API for the Sathrang store, backed by PostgreSQL through Prisma.

> **Status:** planned. This file is the blueprint; sections are updated as each module is merged.

Backend docs: [API contract](docs/API.md), [database model](docs/DATABASE.md), [architecture](docs/ARCHITECTURE.md), [old project reference](../docs/OLD_PROJECT.md). Project-level map: [../docs/PROJECT_DOCUMENTATION.md](../docs/PROJECT_DOCUMENTATION.md).

## Stack

| Concern | Choice |
| --- | --- |
| Framework | NestJS (Node.js 22 LTS+) |
| Language | TypeScript (strict mode) |
| Database | PostgreSQL 16 |
| ORM | Prisma 6 |
| Validation | class-validator and class-transformer, global `ValidationPipe` |
| Auth | JWT access token (15 min) + rotating refresh token in an httpOnly cookie |
| Docs | Swagger at `/api/docs` |
| Jobs | BullMQ + Redis (emails, releasing unpaid orders) |
| Payments | Stripe, PayPal (webhooks) |
| Tests | Jest (unit), Supertest (e2e) |

## Folder structure

```text
sathrang-api/
  prisma/
    schema.prisma
    migrations/
    seed.ts
  src/
    main.ts
    app.module.ts
    config/                env validation, typed config
    common/
      decorators/          @Roles(), @CurrentUser(), @Public()
      guards/              JwtAuthGuard, RolesGuard
      filters/             AllExceptionsFilter (one error format)
      interceptors/        response wrapper, logging
      dto/                 PaginationDto and shared DTOs
    prisma/                PrismaModule, PrismaService
    modules/
      auth/  users/  brands/  categories/  products/  variants/
      media/  cart/  wishlist/  orders/  payments/  coupons/
      reviews/  content/  inventory/  mail/  health/
  test/                    e2e tests
  .env.example
```

Each module contains `*.controller.ts`, `*.service.ts`, `*.module.ts` and a `dto/` folder.

## Architecture rules

1. **Controllers only handle HTTP.** Business rules live in services. Only services use `PrismaService`.
2. **DTOs for every input and output.** Never return a Prisma model with `passwordHash` or internal fields.
3. **Money is integer cents** plus a currency code. No floats.
4. **Order placement is one transaction:** verify stock, decrement stock, create order items as a price snapshot, create the payment record.
5. **Payment status changes only from verified webhooks** (Stripe signature, PayPal verification), never from the browser.
6. **Every write endpoint is role-guarded.** Default is protected; public routes use `@Public()`.
7. **Every list endpoint is paginated** (`page`, `limit`) and has a sort whitelist.
8. **One error format:** `{ statusCode, error, message, details? }`.
9. **Environment variables are validated at boot.** The app refuses to start with a missing secret.
10. Schema changes go through migrations only: `prisma migrate dev` locally, `prisma migrate deploy` in CI and production.

## Database

The schema lives in `prisma/schema.prisma`.

| Group | Models |
| --- | --- |
| Users and auth | `User`, `Session`, `PasswordResetToken`, `Address` |
| Catalog | `Brand`, `Category` (tree through `parentId`), `Product`, `ProductVariant`, `ProductImage` |
| Inventory | `StockMovement` |
| Cart | `Cart`, `CartItem`, `WishlistItem` |
| Orders | `Order`, `OrderItem`, `OrderStatusHistory`, `Payment`, `Coupon` |
| Content | `Review`, `Banner`, `BlogPost`, `NewsletterSubscriber`, `ContactMessage`, `Setting` |

Notes:

- Every product has at least one variant. SKU, price and stock live on the variant.
- `OrderItem` copies product title, SKU and price at purchase time, so later edits never change past orders.
- Add by hand in the first migration: a CHECK that `Review.rating` is between 1 and 5, and a CHECK that `ProductVariant.stock >= 0`.

## API overview

Base path: `/api/v1`. Access levels: **Public**, **Customer** (logged in), **Staff** (manager or admin), **Admin**.

| Module | Main endpoints | Access |
| --- | --- | --- |
| Auth | `POST /auth/register`, `/login`, `/refresh`, `/logout`, `/forgot-password`, `/reset-password` | Public |
| Users | `GET /me`, `PATCH /me`, `/me/addresses`; `GET /admin/users` | Customer; Admin |
| Catalog (read) | `GET /products`, `/products/:slug`, `/categories`, `/brands` | Public |
| Catalog (write) | `/admin/products`, `/admin/variants`, `/admin/categories`, `/admin/brands`, `POST /admin/media` | Staff |
| Cart | `GET/POST/PATCH/DELETE /cart/items`, `POST /cart/merge` | Public (guest token) or Customer |
| Wishlist | `GET /wishlist`, `PUT/DELETE /wishlist/:productId` | Customer |
| Checkout | `POST /checkout`, `POST /coupons/validate` | Customer |
| Webhooks | `POST /webhooks/stripe`, `POST /webhooks/paypal` | Provider signature |
| Orders | `GET /orders`, `/orders/:number`; `GET /admin/orders`, `PATCH /admin/orders/:id/status` | Customer; Staff |
| Reviews | `GET /products/:id/reviews`, `POST /reviews`, `PATCH /admin/reviews/:id` | Public; Customer; Staff |
| Inventory | `GET /admin/inventory`, `POST /admin/inventory/adjust` | Staff |
| Content | `GET /banners`, `/blog`; `POST /newsletter`, `/contact` | Public |
| Stats | `GET /admin/stats/sales`, `/customers`, `/categories` | Staff |
| Health | `GET /health` | Public |

Product list query: `?search=&brand=&category=&minPrice=&maxPrice=&sort=&page=&limit=`.

## Environment variables

Copy `.env.example` to `.env`. Never commit `.env`.

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | `development`, `test` or `production` |
| `PORT` | API port (default `4000`) |
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_URL` | Redis connection string |
| `JWT_ACCESS_SECRET` | Access token secret (long random string) |
| `JWT_REFRESH_SECRET` | Refresh token secret (different from access) |
| `CLIENT_URL` | Allowed CORS origin and redirect base |
| `STRIPE_SECRET_KEY` | Stripe server key |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret |
| `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` | PayPal credentials |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Image storage (or S3 variables) |
| `MAIL_HOST`, `MAIL_USER`, `MAIL_PASSWORD`, `MAIL_FROM` | Transactional email |

Generate secrets with: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

## Scripts

| Command | Action |
| --- | --- |
| `pnpm start:dev` | Run with watch mode |
| `pnpm build` | Compile to `dist/` |
| `pnpm start:prod` | Run compiled app |
| `pnpm lint` | ESLint |
| `pnpm test` | Unit tests |
| `pnpm test:e2e` | End-to-end tests |
| `pnpm prisma migrate dev` | Create and apply a migration locally |
| `pnpm prisma migrate deploy` | Apply migrations in CI and production |
| `pnpm prisma db seed` | Load categories, brands, sample products, admin user |
| `pnpm prisma studio` | Browse data |

## Testing

- Unit tests for services with business rules: pricing, stock, coupons, order transaction.
- E2E tests for auth, role guards and checkout against a test database.
- A feature is not merged without tests for its rules.

## Branches and commits

Follow the Git workflow in the root [README](../README.md#git-workflow). Examples: `feature/auth`, `feat(api): add refresh token rotation`.