# Database

PostgreSQL 16 managed with Prisma 7. The schema file is `sathrang-api/prisma/schema.prisma` (added in roadmap step 1). This document explains the model so you can read the schema quickly and change it safely.

## 1. Principles

| Principle | Meaning |
| --- | --- |
| Money in cents | Prices are integers (`priceCents`) with a 3-letter `currency`. No floats |
| Snapshots | An order copies title, SKU and price of each item. Later product edits never change past orders |
| Audit by rows | Stock changes are `StockMovement` rows. Order status changes are `OrderStatusHistory` rows |
| Soft state, not soft delete | Products are `ARCHIVED`, users are `SUSPENDED`. Rows referenced by orders are not deleted |
| UUID primary keys | Safe to expose in URLs. Orders also have a sequential `number` for people |
| Timestamps | `createdAt` on every table, `updatedAt` where rows change |
| Hash only | Passwords and refresh/reset tokens are stored as hashes |

## 2. Entity relationship diagram

```mermaid
erDiagram
  User ||--o{ Session : has
  User ||--o{ Address : has
  User ||--o| Cart : owns
  User ||--o{ WishlistItem : saves
  User ||--o{ Order : places
  User ||--o{ OrderStatusHistory : changes
  User ||--o{ Review : writes
  Brand ||--o{ Product : groups
  Category ||--o{ Product : contains
  Category ||--o{ Category : parent_of
  Product ||--|{ ProductVariant : has
  Product ||--o{ ProductImage : shows
  Product ||--o{ Review : receives
  Product ||--o{ WishlistItem : in
  ProductVariant ||--o{ CartItem : added_as
  ProductVariant ||--o{ OrderItem : sold_as
  ProductVariant ||--o{ StockMovement : tracks
  Cart ||--o{ CartItem : contains
  Order ||--|{ OrderItem : contains
  Order ||--o{ Payment : paid_by
  Order ||--o{ OrderStatusHistory : logs
  Coupon ||--o{ Order : applied_to
```

## 3. Models

Type notation: `?` optional, `[]` list. All ids are `String` UUIDs unless stated.

Models are added to `schema.prisma` in small steps, each in its own migration, together with the roadmap step that needs them. Sections 3.1 and 3.2 describe the first migration; the other sections are the blueprint for the later ones.

| Migration | Models | Roadmap step | Status |
| --- | --- | --- | --- |
| `init_auth_catalog` | User, Session, PasswordResetToken, Address, Brand, Category, Product, ProductVariant, ProductImage, StockMovement | 1 (schema), used from 2 and 3 | done |
| `add_session_family` | `Session.familyId` and its index, for refresh token reuse detection | 2 | done on the branch |
| `add_cart_wishlist` | Cart, CartItem, WishlistItem | 4 and 5 | done on the branch |
| `add_coupons` | Coupon | 5 | done |
| `add_settings` | Setting | 5 | done |
| `add_orders` | Order, OrderItem, OrderStatusHistory, Payment (and the foreign key from `StockMovement.orderId` to Order) | 5 and 6 | done on the branch |
| `add_status_history_actor` | `OrderStatusHistory.actorId` and its foreign key to User (`SET NULL`) | 6 | done on the branch |
| content | Review (with its rating CHECK), Banner, BlogPost, NewsletterSubscriber, ContactMessage | 7 | planned |

### 3.1 Users and authentication

**User**

| Field | Type | Notes |
| --- | --- | --- |
| `email` | String | Unique, stored lowercase |
| `passwordHash` | String | argon2id hash (`@node-rs/argon2`, library defaults) |
| `firstName`, `lastName` | String | |
| `phone` | String? | |
| `country` | Char(2)? | ISO 3166-1 alpha-2 |
| `role` | Role | `CUSTOMER` (default), `MANAGER`, `ADMIN` |
| `status` | UserStatus | `ACTIVE` (default), `SUSPENDED` |
| `emailVerifiedAt` | DateTime? | |

**Session** (refresh tokens): `userId`, `familyId`, `refreshTokenHash` (unique), `userAgent?`, `ip?`, `expiresAt`, `revokedAt?`. One row per refresh token: a refresh retires the row and adds a new one with the same `familyId`, so one login is one family. Deleted with the user. A retired row stays until it expires, because replaying a retired token is how a stolen login is detected, and `MaintenanceService` deletes a row 7 days after `expiresAt`, never because of `revokedAt` (decision 79).

**PasswordResetToken**: `userId`, `tokenHash` (unique), `expiresAt`, `usedAt?`. `usedAt` is set when the link is used, and also when a newer link replaces it or a password reset uses up the others, so an unused, unexpired row is a link that still works. `MaintenanceService` deletes a row 1 day after `expiresAt` (decision 79).

**Address**: `userId`, `label?`, `fullName`, `phone?`, `line1`, `line2?`, `city`, `region?`, `postalCode`, `country`, `isDefaultShipping`, `isDefaultBilling`. Deleted with the user. A user with addresses has exactly one `isDefaultShipping` and one `isDefaultBilling` address. The database does not enforce this (a partial unique index is not something Prisma's schema can describe without drift); the `addresses` service does, and locks the user's row (`SELECT ... FOR UPDATE`) in every write so that requests at the same time cannot break it. At most 20 addresses per user.

### 3.2 Catalog

**Brand**: `name` (unique), `slug` (unique), `description?`, `logoUrl?`, `isActive`.

**Category**: `name`, `slug` (unique), `description?`, `imageUrl?`, `parentId?` (self relation, tree), `position`, `isActive`. Deleting a parent sets children `parentId` to null.

**Product**

| Field | Type | Notes |
| --- | --- | --- |
| `title`, `slug` | String | `slug` unique |
| `description`, `origin` | String? | |
| `status` | ProductStatus | `DRAFT` (default), `PUBLISHED`, `ARCHIVED` |
| `isFeatured`, `isNew` | Boolean | Home page collections |
| `brandId` | String? | Brand deleted: set null |
| `categoryId` | String | Required; category cannot be deleted while it has products (`Restrict`) |

**ProductVariant** (every product has at least one)

| Field | Type | Notes |
| --- | --- | --- |
| `productId` | String | Deleted with the product |
| `sku` | String | Unique |
| `title` | String | Default `Default` |
| `options` | Json? | For example `{ "size": "50g", "scent": "Rose" }` |
| `priceCents` | Int | Current price |
| `compareAtCents` | Int? | Original price; sale when greater than `priceCents` |
| `currency` | Char(3) | Default `EUR` |
| `weightGrams` | Int | For shipping |
| `stock` | Int | Never below 0 (CHECK) |
| `lowStockAt` | Int | Threshold for low-stock list (default 5) |
| `isActive`, `position` | | |

**ProductImage**: `productId`, `url`, `alt?`, `position`.

**StockMovement**: `variantId`, `type` (`PURCHASE`, `SALE`, `ADJUSTMENT`, `RETURN`, `RESERVATION_RELEASE`), `quantity` (signed), `note?`, `orderId?`, `userId?` (who did it; user deleted: set null). A variant that has stock movements cannot be deleted (`Restrict`), so its product is archived instead. `orderId` is a foreign key to `Order` (`Restrict`): an order that has moved stock cannot be deleted.

### 3.3 Cart and wishlist

**Cart**: `userId?` (unique) or `guestToken?` (unique). A guest cart has no user. `MaintenanceService` deletes a guest cart that neither the cart nor any of its lines changed for 30 days, lines included (decision 79); a customer's cart is never deleted. The age counts the lines because adding or changing an item only changes the `CartItem`, not `Cart.updatedAt`.
**CartItem**: `cartId`, `variantId`, `quantity`. Unique on (`cartId`, `variantId`).
**WishlistItem**: composite key (`userId`, `productId`).

### 3.4 Orders and payments

**Order**

| Field | Type | Notes |
| --- | --- | --- |
| `number` | Int | Unique, auto-increment, shown to people |
| `userId` | String? | Null for guest checkout; user deleted: set null |
| `email` | String | Contact for this order |
| `status` | OrderStatus | `PENDING_PAYMENT` (default), `PAID`, `PROCESSING`, `SHIPPED`, `DELIVERED`, `CANCELLED`, `REFUNDED` |
| `currency` | Char(3) | |
| `subtotalCents`, `shippingCents`, `discountCents`, `taxCents`, `totalCents` | Int | `total = subtotal + shipping + tax - discount` |
| `couponId` | String? | |
| `shippingAddress`, `billingAddress` | Json | Address snapshot at purchase time |
| `carrier`, `trackingNumber`, `note` | String? | |
| `placedAt`, `updatedAt` | DateTime | |

**OrderItem**: `orderId`, `variantId?` (null if variant later removed), `productTitle`, `variantTitle`, `sku`, `unitPriceCents`, `quantity`, `totalCents`. These are snapshots.

**OrderStatusHistory**: `orderId`, `status`, `note?`, `actorId?` (the staff member or customer who made the change; empty for the system, and cleared if that user is deleted), `createdAt`.

**Payment**: `orderId`, `provider` (`STRIPE`, `PAYPAL`), `status` (`PENDING`, `AUTHORIZED`, `CAPTURED`, `FAILED`, `REFUNDED`), `amountCents`, `currency`, `providerRef?` (Stripe PaymentIntent id or PayPal order id), `rawEvent` (last webhook payload). Unique on (`provider`, `providerRef`) which makes webhook handling idempotent.

**Coupon**: `code` (unique), `type` (`PERCENT`, `FIXED`), `value` (percent 0 to 100, or cents), `minSubtotalCents`, `maxUses?`, `usedCount`, `startsAt?`, `expiresAt?`, `isActive`.

### 3.5 Content and engagement

| Model | Fields |
| --- | --- |
| **Review** | `productId`, `userId`, `rating` (1 to 5, CHECK), `title?`, `body?`, `isApproved` (default false). Unique on (`productId`, `userId`) |
| **Banner** | `title?`, `imageUrl`, `linkUrl?`, `position`, `isActive` |
| **BlogPost** | `title`, `slug` (unique), `excerpt?`, `content`, `coverUrl?`, `isPublished`, `publishedAt?` |
| **NewsletterSubscriber** | `email` (unique) |
| **ContactMessage** | `name`, `email`, `subject?`, `message`, `isRead` |
| **Setting** | `key` (primary key), `value` (Json). Keys `shipping` and `tax` today; the API checks the shape of each |

## 4. Indexes and constraints

| Where | Why |
| --- | --- |
| `Product(categoryId)`, `Product(brandId)`, `Product(status, isFeatured)` | Listing and home page queries |
| `ProductVariant(productId)` | Load variants of a product |
| `Order(userId)`, `Order(status, placedAt)` | "My orders" and admin filters |
| `Session(userId)`, `Address(userId)` | Per-user lookups |
| `Session(familyId)` | Revoking a whole family when a token is reused |
| `Review(productId, isApproved)` | Product page reviews |
| `StockMovement(variantId, createdAt)` | Stock history |
| Unique keys | `User.email`, `Product.slug`, `ProductVariant.sku`, `Brand.slug`, `Category.slug`, `Coupon.code`, `Order.number`, `Payment(provider, providerRef)` |

Constraints Prisma cannot express are added by hand at the end of the migration SQL that creates the table (`prisma migrate dev --create-only`, edit the file, then apply). In `init_auth_catalog`:

```sql
ALTER TABLE "ProductVariant" ADD CONSTRAINT variant_stock_non_negative CHECK ("stock" >= 0);
ALTER TABLE "ProductVariant" ADD CONSTRAINT variant_price_non_negative CHECK ("priceCents" >= 0);
```

In `add_coupons`: the value is above 0 (at most 100 for a percentage), the usage numbers are not negative, and `startsAt` is before `expiresAt`.

In `add_orders`: `Order` must add up (`total = subtotal - discount + shipping + tax`, no negative amount, discount not above the subtotal), an `OrderItem` total is price times quantity with a quantity above 0, and a `Payment` amount is not negative.

In the migration that adds `Review`:

```sql
ALTER TABLE "Review" ADD CONSTRAINT review_rating_range CHECK ("rating" BETWEEN 1 AND 5);
```

Later (search): a GIN index on `to_tsvector('simple', title || ' ' || coalesce(description, ''))` for full-text search.

## 5. Business rules that live in services

| Rule | Where |
| --- | --- |
| A product must have at least one variant | `ProductsService` |
| Stock is decremented only inside the checkout transaction, with `UPDATE ... WHERE stock >= qty` so two buyers cannot oversell | `OrdersService` |
| Order status transitions follow the allowed flow (staff cannot set `PAID` or `REFUNDED`) | `order-status-rules`, applied by `OrdersService.advance` |
| Only customers with a delivered order can review the product | `ReviewsService` |
| Guest cart is merged into the user cart on login | `CartService` |
| Unpaid orders are cancelled after 30 minutes and stock is returned | sweep in the API (`OrderExpiryService`) |
| Expired sessions (after 7 days), expired reset tokens (after 1 day) and abandoned guest carts (30 days untouched) are deleted | timer in the API (`MaintenanceService`) |

## 6. Working with the schema

| Task | Command |
| --- | --- |
| Create and apply a migration (local) | `pnpm prisma migrate dev --name add_coupon_table` |
| Apply migrations (CI, production) | `pnpm prisma migrate deploy` |
| Regenerate the client | `pnpm prisma generate` |
| Load seed data | `pnpm prisma db seed` |
| Browse data | `pnpm prisma studio` |
| Reset local database (destroys data) | `pnpm prisma migrate reset` |

Rules:

1. Never edit an applied migration. Create a new one.
2. One migration per change, named clearly.
3. Destructive changes (drop column, change type) are done in two steps: add new, move data, then remove old.
4. Never run `migrate reset` or `db push` against production.
5. Commit the migration folder with the code that needs it, in the same pull request.

## 7. Seed data

`prisma/seed.ts` creates, in this order (the sample data itself is in `prisma/seed-data.ts`):

1. One `ADMIN` user. The credentials come from `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` in `.env` (at least 12 characters), never from the code. The password is stored as an argon2id hash.
2. 4 brands (made up) and 11 categories modelled on naturaliimport.com: the four top-level ones (Incense and Perfumes, Minerals and Jewelry, Crafts and Decoration, Bath and Cosmetics) with subcategories
3. 9 sample products (8 published, 1 draft) with 16 variants and placeholder images. Each variant with stock also gets a `PURCHASE` stock movement, so the stock history starts complete
4. Later, with the migrations that add the models: home banners, one test coupon (`WELCOME10`) and default settings

Run it with `pnpm prisma db seed`. It is safe to run more than once: every row is looked up by its unique key (email, slug or SKU) and only created when missing. Existing rows are never changed, so edits made in the admin area, and the admin password, survive a second run. To start from scratch use `pnpm prisma migrate reset` (development only).

## 8. Backups

| Environment | Backup |
| --- | --- |
| Local | None; recreate from seed |
| Staging | Daily automatic backup, 7 days |
| Production | Daily automatic backup plus point-in-time recovery, 30 days; a restore is tested before launch |