# Sathrang API

NestJS + TypeScript REST API for the Sathrang store, backed by PostgreSQL through Prisma.

> **Status:** foundation in progress. The project started as the untouched Nest CLI scaffold (see [Bootstrap](#bootstrap)) and now has validated config, the `/api/v1` prefix, CORS, validation, an info endpoint, a Prisma database client and a health endpoint that checks the database. The rest of this file is still the blueprint and is updated as each module is merged.

Backend docs: [API contract](docs/API.md), [database model](docs/DATABASE.md), [architecture](docs/ARCHITECTURE.md), [old project reference](../docs/OLD_PROJECT.md). Project-level map: [../docs/PROJECT_DOCUMENTATION.md](../docs/PROJECT_DOCUMENTATION.md).

## Stack

| Concern | Choice |
| --- | --- |
| Framework | NestJS 12 (Node.js 24+) |
| Language | TypeScript (strict mode) |
| Database | PostgreSQL 16 |
| ORM | Prisma 7 (with the `@prisma/adapter-pg` driver adapter) |
| Validation | class-validator and class-transformer, global `ValidationPipe` |
| Auth | JWT access token (15 min) + rotating refresh token in an httpOnly cookie; passwords hashed with argon2id (`@node-rs/argon2`) |
| Docs | Swagger at `/api/docs` |
| Jobs | BullMQ + Redis (order emails: paid, shipped, corrected tracking). Unpaid orders are released by a sweep inside the API, and old sessions, reset tokens and guest carts are deleted by a timer in the API |
| Payments | Stripe, PayPal (webhooks) |
| Tests | Jest 30 (unit), Supertest (e2e) |
| Lint and format | oxlint (type-aware), Prettier |

## Bootstrap

The project was generated with the Nest CLI, and the first commit holds exactly what the CLI produced, with no manual changes. That keeps `git diff` honest: generated code in one commit, our changes in the next.

```bash
cd sathrang-api
npx @nestjs/cli new . --package-manager pnpm --strict --skip-git --type cjs --no-observe --skip-skills --no-interactive
pnpm approve-builds @parcel/watcher
pnpm install
pnpm test
pnpm test:e2e
```

| Flag | Why |
| --- | --- |
| `.` | Generate inside the existing `sathrang-api/` folder |
| `--package-manager pnpm` | Use pnpm, the same as the rest of the project |
| `--strict` | TypeScript strict mode |
| `--skip-git` | The repository root already has Git |
| `--type cjs` | CommonJS output (Nest packages are ESM only and are loaded through `require(esm)`) |

`pnpm approve-builds @parcel/watcher`: pnpm does not run install scripts of dependencies unless you allow them. `@parcel/watcher` (used by `nest start --watch`) has one, so the first install stops with `ERR_PNPM_IGNORED_BUILDS`. The approval is saved in `pnpm-workspace.yaml` (`allowBuilds`), which must be committed, otherwise `pnpm install` fails again on a fresh clone.

The scaffold has been cleaned up: the sample `Hello World!` controller now serves `GET /api/v1` (API info), `GET /api/v1/health` exists, and `AGENTS.md`, `@nestjs/mau` and the `deploy` script are removed because this project does not use them.

## Foundation progress

What has been built so far on the way to roadmap step 1. Each row is one branch (or part of one) merged into `main`.

| Item | Branch | Status |
| --- | --- | --- |
| Nest CLI scaffold, committed untouched | `chore/backend-project-setup` | done |
| Docs for the scaffold (command, `@parcel/watcher`, tooling) | `chore/api-foundation` | done |
| Validated environment config (`NODE_ENV`, `PORT`, `CLIENT_URL`) and `.env.example` | `chore/api-config-health` | done |
| `/api/v1` prefix, CORS and global `ValidationPipe` (422) | `chore/api-app-setup` | done |
| `GET /api/v1` info and `GET /api/v1/health` | `chore/api-info-health` | done |
| Remove `AGENTS.md`, `@nestjs/mau` and the `deploy` script | `chore/api-info-health` | done on the branch |
| `docker-compose.yml` with PostgreSQL 16 and Redis | `chore/docker-compose` | done |
| Prisma 7 with the PostgreSQL adapter and `prisma.config.ts` | `chore/prisma-setup` | done on the branch |
| Required and validated `DATABASE_URL` | `chore/prisma-setup` | done on the branch |
| `PrismaService` and `PrismaModule` (global, connects on the first query) | `chore/prisma-setup` | done on the branch |
| Health `db` check (`200` with `db: up`, `503` with `db: down`; `redis` comes with Redis) | `chore/prisma-setup` | done on the branch |
| Cookie parser, rate limit (100 requests a minute per IP) and validated auth settings | `chore/auth-config` | done on the branch |
| Prisma schema for auth and catalog models, first migration (`init_auth_catalog`) | `chore/prisma-schema` | done on the branch |
| Seed data: admin user, brands, categories, sample products (`pnpm prisma db seed`) | `chore/prisma-seed` | done on the branch |
| Users module, `POST /auth/register` and `/auth/login` (5 a minute per IP), global `JwtAuthGuard` with `@Public()`, `RolesGuard` with `@Roles()`, `@CurrentUser()` | `feat/auth-register-login` | done |
| Refresh cookie and sessions: `/auth/refresh` with rotation and reuse detection, `/auth/logout`, `/auth/logout-all` (migration `add_session_family`) | `feat/auth-refresh-sessions` | done |
| Passwords: `/auth/forgot-password`, `/auth/reset-password`, `/auth/change-password` (5 a minute per IP), `mail` module (SMTP, log-only in development) | `feat/auth-password` | done |
| Profile: `GET /me`, `PATCH /me` (name, phone, country) | `feat/users-me` | done |
| Addresses: `GET`, `POST`, `PATCH`, `DELETE /me/addresses` with default shipping and billing rules | `feat/users-addresses` | done |
| Public brands and categories: `GET /brands`, `/brands/:slug`, `/categories` (tree), `/categories/:slug` (breadcrumb) | `feat/catalog-taxonomy` | done |
| Public products: `GET /products` (search, filters, sorting, pagination) and `/products/:slug` | `feat/catalog-products` | done |
| Admin brands and categories: `/admin/brands`, `/admin/categories` (create, update, move, delete; staff only) | `feat/admin-brands-categories` | done |
| Admin products and variants: `/admin/products` (list, create, update, delete), `POST /admin/products/:id/variants`, `PATCH` and `DELETE /admin/variants/:id` (staff only) | `feat/admin-products` | done |
| Admin media: `POST /admin/media` (image upload to S3), `POST /admin/products/:id/images`, `PATCH /admin/products/:id/images/reorder`, `DELETE /admin/images/:id` (staff only) | `feat/admin-media` | done |
| Admin inventory: `GET /admin/inventory` (stock list, low-stock filter), `POST /admin/inventory/adjust` (never below 0, always with a stock movement), `GET /admin/inventory/:variantId/movements` (staff only) | `feat/admin-inventory` | done |
| Cart: `GET /cart`, `POST /cart/items`, `PATCH` and `DELETE /cart/items/:itemId`, `DELETE /cart`, `POST /cart/merge` (guest token, migration `add_cart_wishlist`) | `feat/cart` | done on the branch |
| Wishlist: `GET /wishlist`, `PUT` and `DELETE /wishlist/:productId` | `feat/cart` | done on the branch |
| Coupons (`/admin/coupons`), shipping and tax settings (`/admin/settings/shipping`, `/tax`), `POST /checkout/quote` and `/coupons/validate` for guests and customers | `feat/checkout-quote` | done on the branch |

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
      filters/             AllExceptionsFilter (one error format)
      interceptors/        response wrapper, logging
      dto/                 PaginationDto and shared DTOs
    prisma/                PrismaModule, PrismaService
    modules/
      auth/                controller, service, DTOs, JwtAuthGuard, RolesGuard,
                           @Public(), @Roles(), @CurrentUser()
      users/  brands/  categories/  products/  variants/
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
| Auth | `POST /auth/register`, `/login`, `/refresh`, `/logout`, `/logout-all`, `/forgot-password`, `/reset-password`, `/change-password` | Public or Customer, see [API.md](docs/API.md#2-auth) |
| Users | `GET /me`, `PATCH /me`, `/me/addresses`; `GET /admin/users` | Customer; Admin |
| Catalog (read) | `GET /products`, `/products/:slug`, `/categories`, `/brands` | Public |
| Catalog (write) | `/admin/products`, `/admin/variants`, `/admin/categories`, `/admin/brands`, `POST /admin/media` | Staff |
| Cart | `GET/POST/PATCH/DELETE /cart/items`, `POST /cart/merge` | Public (guest token) or Customer |
| Wishlist | `GET /wishlist`, `PUT/DELETE /wishlist/:productId` | Customer |
| Checkout | `POST /checkout/quote`, `POST /coupons/validate`, `POST /checkout` (planned) | Public (token) / Customer |
| Webhooks | `POST /webhooks/stripe`, `POST /webhooks/paypal` | Provider signature |
| Orders | `GET /orders`, `/orders/:number`; `GET /admin/orders`, `PATCH /admin/orders/:id/status`, `PATCH /admin/orders/:id/tracking`, `POST /admin/orders/:id/refund` | Customer; Staff; Admin (refund) |
| Reviews | `GET /products/:id/reviews`, `POST /reviews`, `PATCH /admin/reviews/:id` | Public; Customer; Staff |
| Inventory | `GET /admin/inventory`, `POST /admin/inventory/adjust` | Staff |
| Content | `GET /banners`, `/blog`; `POST /newsletter`, `/contact` | Public |
| Stats | `GET /admin/stats/sales`, `/customers`, `/categories` | Staff |
| Health | `GET /health` | Public |

Product list query: `?search=&brand=&category=&minPrice=&maxPrice=&sort=&page=&limit=`.

## Environment variables

Copy `.env.example` to `.env`. Never commit `.env`.

Today the API reads and validates `NODE_ENV`, `PORT`, `CLIENT_URL`, `DATABASE_URL` and the authentication settings in the table (see `src/config/env.validation.ts`); the app stops at boot if one is missing or invalid. The other variables below are added to that file when the module that needs them is built.

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | `development`, `test` or `production` |
| `PORT` | API port (default `4000`) |
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_URL` | Redis connection string (`redis://host:6379`, `rediss://` for TLS), for the email queue. Empty in development: order emails are sent at once, once, with no retry. **Required in production** |
| `JWT_ACCESS_SECRET` | Access token secret: required, at least 32 characters, no spaces, no default |
| `JWT_ACCESS_TTL_SECONDS` | Access token lifetime, 60 to 3600 (default `900`) |
| `REFRESH_TOKEN_TTL_DAYS` | Login session lifetime, 1 to 90 (default `30`). Refresh tokens are random values stored hashed, not JWTs, so they need no secret |
| `COOKIE_SAME_SITE` | `lax` (default), `strict` or `none` for the refresh cookie. `none` is only accepted in production, because the cookie must be Secure |
| `TRUST_PROXY_HOPS` | Reverse proxies in front of the API, 0 to 5 (default `0`). Set it behind a proxy so the rate limiter sees real visitor IPs |
| `CLIENT_URL` | Allowed CORS origin and redirect base (default `http://localhost:3000`; required when `NODE_ENV=production`) |
| `ORDER_EXPIRY_MINUTES` | Minutes an order may wait for its payment before it is cancelled and its stock returned, 5 to 1440 (default `30`) |
| `STRIPE_SECRET_KEY` | Stripe secret key (`sk_test_...`). Empty in development: placing an order answers `503`. **Required in production.** A live key (`sk_live_...`) is refused outside production |
| `STRIPE_WEBHOOK_SECRET` | Signing secret of the webhook endpoint (`whsec_...`), not the API key. Empty in development: the webhook answers `503`. **Required in production.** Locally, `stripe listen --forward-to localhost:4000/api/v1/webhooks/stripe` prints one |
| `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` | PayPal credentials |
| `S3_BUCKET` | Bucket for product images. Empty in development: an upload answers `503`. **Required in production** |
| `S3_REGION` | Bucket region (default `us-east-1`) |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Set both or neither. Without them the AWS default credentials are used (an IAM role in production, which is safer) |
| `S3_PUBLIC_URL` | Address that serves the bucket, for example a CloudFront domain. Default: the bucket's own address. The bucket (or the CDN) must allow public reads of `images/*`; the API sends no ACL |
| `S3_ENDPOINT` | Only for an S3-compatible service such as MinIO or Cloudflare R2. Leave it out for AWS |
| `PASSWORD_RESET_TTL_MINUTES` | Password reset link lifetime, 5 to 1440 (default `60`) |
| `MAIL_HOST` | SMTP host name only (no protocol or port). Empty in development: emails are written to the log, not sent. **Required in production** |
| `MAIL_PORT` | SMTP port (default `587`; `465` uses TLS from the start) |
| `MAIL_USER`, `MAIL_PASSWORD` | SMTP login. Set both or neither |
| `MAIL_FROM` | Sender, one line, for example `Sathrang <no-reply@example.com>`. **Required in production** (default for development) |

Generate secrets with: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

## Scripts

| Command | Action |
| --- | --- |
| `pnpm start:dev` | Run with watch mode |
| `pnpm build` | Compile to `dist/` |
| `pnpm start:prod` | Run compiled app |
| `pnpm lint` | oxlint (type-aware) |
| `pnpm format` | Prettier |
| `pnpm test` | Unit tests |
| `pnpm test:e2e` | End-to-end tests |
| `pnpm test:int` | Integration tests on real PostgreSQL and Redis (need both running; PostgreSQL uses a private schema, Redis database 15) |
| `pnpm prisma migrate dev` | Create and apply a migration locally |
| `pnpm prisma migrate deploy` | Apply migrations in CI and production |
| `pnpm prisma db seed` | Load categories, brands, sample products, admin user |
| `pnpm prisma studio` | Browse data |

## Testing

- Unit tests for services with business rules: pricing, stock, coupons, order transaction.
- E2E tests (`pnpm test:e2e`) call the real app through HTTP with an **in-memory fake** of the database (`test/helpers/fake-prisma.ts`). They are fast and cover validation, guards, status codes and the response format. They cannot prove that a SQL query is right.
- Integration tests (`pnpm test:int`, files `test/*.int-spec.ts`) use **real PostgreSQL**. Use them for what a fake cannot show: row locks and concurrent requests, query filters, sorting and pagination, CHECK constraints, foreign keys and cascades. They need PostgreSQL and Redis running (`docker compose up -d`; the email queue test uses Redis database 15 and empties it, `REDIS_TEST_URL` points it elsewhere). Each test file creates a private schema (`it_<time>_<random>`) in the database that `DATABASE_URL` points to (or `TEST_DATABASE_URL`), applies every migration into it, and drops it afterwards. **Your data in the `public` schema, including the seed, is never read or changed.** Schemas left by a crashed run are removed by the next run after an hour.
- Hand-written SQL (`$queryRaw`) in a test database runs in the private schema, because the helper sets the connection's `search_path`. Without that it would silently run against `public`.
- A feature is not merged without tests for its rules.
- E2E tests call `configureApp()` (`src/app.setup.ts`), the same prefix, CORS and validation settings as `main.ts`, and load fixed values from `test/setup-env.ts`, so a local `.env` never changes the result.
- Tests need **Node.js 24 or newer**: Jest loads the ESM-only Nest packages through native `require(esm)`, which fails on Node 22.

## Branches and commits

Follow the Git workflow in the root [README](../README.md#git-workflow). Examples: `feature/auth`, `feat(api): add refresh token rotation`.