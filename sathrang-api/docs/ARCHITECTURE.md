# Architecture

How the Sathrang Store backend and frontend fit together, and the reasons behind the main decisions. Read this before adding a module.

## 1. System overview

```mermaid
flowchart LR
  U[Visitor / Customer / Staff] --> C[sathrang-client<br/>Next.js]
  C -->|REST /api/v1| A[sathrang-api<br/>NestJS]
  A --> P[(PostgreSQL)]
  A --> R[(Redis)]
  A --> I[Image storage<br/>AWS S3]
  A --> M[Email provider]
  A <-->|webhooks| S[Stripe]
  A <-->|webhooks| PP[PayPal]
  C -->|card form / buttons| S
  C -->|buttons| PP
  W[BullMQ worker] --> P
  W --> M
  R --- W
```

| Part | Responsibility |
| --- | --- |
| `sathrang-client` | Pages, SEO, forms, payment buttons. No business rules |
| `sathrang-api` | All business rules, security, data access |
| PostgreSQL | Source of truth |
| Redis | Job queue (BullMQ), rate-limit counters, short-lived cache |
| Image storage | Product, brand and banner images |
| Stripe / PayPal | Payment processing. Card data never reaches our servers |

Decision: **the API owns the rules.** The storefront and the admin panel use the same endpoints, so a rule written once applies everywhere.

## 2. Backend structure

```mermaid
flowchart TB
  subgraph HTTP
    CT[Controller<br/>routes, DTO validation]
  end
  subgraph Domain
    SV[Service<br/>business rules]
  end
  subgraph Data
    PR[PrismaService]
  end
  G[Guards<br/>JwtAuthGuard, RolesGuard] --> CT
  CT --> SV --> PR --> DB[(PostgreSQL)]
  F[Exception filter<br/>one error format] -.-> CT
```

Layer rules:

| Layer | May do | Must not |
| --- | --- | --- |
| Controller | Route, read params, validate DTO, call a service, return a DTO | Business rules, Prisma calls |
| Service | Business rules, transactions, call other services | Read `req`/`res`, return Prisma models with sensitive fields |
| PrismaService | Queries | Contain rules |
| Guards, pipes, filters (`common/`) | Cross-cutting concerns: auth, roles, validation, errors | Know about one specific module |

Modules (`src/modules/`): `auth`, `users`, `brands`, `categories`, `products`, `variants`, `media`, `cart`, `wishlist`, `orders`, `payments`, `coupons`, `reviews`, `content`, `inventory`, `mail`, `health`. A module exposes a service to other modules only through its `exports`. Modules never reach into another module's database tables directly; they call its service.

### Request lifecycle

1. Request arrives; Helmet, CORS and rate limiter run.
2. A request id is assigned (returned as `requestId` in errors and logged).
3. `JwtAuthGuard` checks the token unless the route is `@Public()`.
4. `RolesGuard` checks `@Roles(...)`.
5. `ValidationPipe` validates and transforms the DTO (`whitelist`, `forbidNonWhitelisted`).
6. Controller calls the service; the service uses Prisma.
7. Interceptor wraps the result in `{ data, meta? }`.
8. Any exception goes to the global filter, which returns the standard error shape.

## 3. Checkout and payment flow

```mermaid
sequenceDiagram
  participant B as Browser
  participant API as API
  participant DB as PostgreSQL
  participant PSP as Stripe / PayPal
  B->>API: POST /checkout (cart, address, provider)
  API->>DB: BEGIN
  API->>DB: verify and decrement stock (WHERE stock >= qty)
  API->>DB: create Order + OrderItems (snapshots) + Payment(PENDING)
  API->>DB: COMMIT
  API->>PSP: create PaymentIntent / PayPal order
  API-->>B: order number + clientSecret
  B->>PSP: confirm payment with provider SDK
  PSP-->>API: webhook (signed)
  API->>API: verify signature, find Payment by providerRef
  API->>DB: Payment CAPTURED, Order PAID, status history
  API-->>PSP: 200
  API-->>B: (email) order confirmation
```

Key points:

- The order exists **before** payment, in `PENDING_PAYMENT`, with stock already reserved.
- Only the webhook can mark an order paid. The browser redirect only shows a "processing" page and polls `GET /orders/:number`.
- The webhook is idempotent: a second delivery finds the payment already `CAPTURED` and does nothing.
- If payment never arrives, a sweep that runs every minute inside the API cancels the order after `ORDER_EXPIRY_MINUTES` (30) and returns the stock (`RESERVATION_RELEASE` movement) and the coupon use. It cancels the Stripe payment first, so the customer cannot pay an order that was already given up.
- Totals are always calculated on the server from database prices.

## 4. Stock consistency

Overselling is prevented in the database, not in application memory:

```sql
UPDATE "ProductVariant"
SET stock = stock - $qty
WHERE id = $variantId AND stock >= $qty;
-- 0 rows updated means out of stock: roll back the transaction
```

Every change also inserts a `StockMovement`, so stock can be audited and rebuilt.

## 5. Authentication design

```mermaid
sequenceDiagram
  participant B as Browser
  participant API as API
  B->>API: POST /auth/login
  API-->>B: accessToken (body, 15 min) + refresh cookie (httpOnly)
  B->>API: request with Authorization Bearer
  API-->>B: 401 when expired
  B->>API: POST /auth/refresh (cookie)
  API-->>B: new accessToken + new refresh cookie (old one revoked)
```

- Access token lives in browser memory only. The refresh token is an `httpOnly`, `Secure`, `SameSite` cookie.
- Refresh tokens are random values stored hashed in `Session`. Rotation on each use; reuse of a rotated token revokes the session family.
- Password reset: the emailed link carries a random single-use token (stored hashed, 60 minutes). Using it sets the password and revokes all sessions. Forgot-password answers `204` in every case.
- The client protects pages with `middleware.ts` for user experience; the API is the real protection.

## 6. Background jobs (BullMQ + Redis)

| Queue | Jobs |
| --- | --- |
| `mail` | Order confirmation (paid), shipping update, corrected tracking: built (decisions 73 to 77). Password reset stays in the API process (decision 74). Welcome: not built |
| `orders` | Not used for now: unpaid orders are cancelled by a sweep in the API (decision 55) |
| `maintenance` | Not used: a timer in the API deletes expired sessions, expired reset tokens and abandoned guest carts (decision 79) |

Jobs are retried with backoff and must be idempotent. The `mail` jobs hold ids only; the worker reads the order when it runs. Five tries, 30 seconds apart at first and doubling. The worker runs inside the API process, and can move to its own process later without changing the jobs.

## 7. Frontend structure

```mermaid
flowchart TB
  PG[app/ page.tsx<br/>Server Component] --> FE[features/catalog<br/>components + hooks + api]
  FE --> UI[components/ui<br/>Button, Input, Modal]
  FE --> LIB[lib/api<br/>typed fetch wrapper]
  LIB --> API[(sathrang-api)]
```

- Public pages (home, category, brand, product) are **server-rendered** with caching for SEO and speed.
- Interactive parts (cart drawer, filters, forms) are client components that use React Query hooks.
- Hooks hold data and logic; components only render. Design tokens are defined once.
- Details and conventions: [../sathrang-client/CLIENT.md](../../sathrang-client/CLIENT.md).

## 8. Cross-cutting concerns

| Concern | Approach |
| --- | --- |
| Config | `@nestjs/config` with schema validation; app does not start with missing variables |
| Validation | class-validator DTOs; Zod on the client |
| Errors | Global exception filter, one JSON shape, `requestId` |
| Logging | Structured JSON logs (pino) with request id; no secrets or payment data |
| Rate limiting | `@nestjs/throttler` with Redis storage |
| API docs | Swagger at `/api/docs` (disabled or protected in production) |
| Testing | Jest unit tests for services, Supertest e2e with a test database, Playwright for key user flows |
| Code quality | oxlint, Prettier, TypeScript strict, Husky + lint-staged on commit |
| CI | GitHub Actions: install, lint, typecheck, test, build on every pull request |

## 9. Environments

| Environment | Purpose | Notes |
| --- | --- | --- |
| Local | Development | `docker compose up -d` for PostgreSQL and Redis |
| Staging | Test releases with Stripe/PayPal test keys | Separate database and secrets |
| Production | Live shop | Own secrets, backups, monitoring |

Hosting is **not decided yet**. Requirements: a long-running Node process (not serverless, because of queues and database connections), managed PostgreSQL with backups, managed Redis, HTTPS. The old project used Vercel serverless for the API, which fit poorly (see [OLD_PROJECT.md](../../docs/OLD_PROJECT.md)).

## 10. Decision log

| # | Decision | Reason |
| --- | --- | --- |
| 1 | PostgreSQL instead of MongoDB | Orders, stock and payments need transactions and relations |
| 2 | NestJS instead of plain Express | Modules, dependency injection, guards and validation built in; easier to keep strict structure |
| 3 | Prisma | Type-safe queries and migrations; matches the team's existing stack |
| 4 | Money as integer cents | Avoid rounding errors |
| 5 | Variants own price, SKU and stock | Real shops sell the same product in several sizes |
| 6 | Order is created before payment, webhook confirms | Reliable even if the customer closes the browser |
| 7 | Refresh token in httpOnly cookie, access token in memory | Protects tokens from XSS theft |
| 8 | Two separate apps, not one framework | Clear boundary; API can serve a mobile app later |
| 9 | English first, i18n and wholesale pricing later | Keep the first release small; schema leaves room (translation tables, price tiers) |
| 10 | Generate the backend with the Nest CLI and commit it untouched before any change | `git diff` then shows exactly what we changed; the command is in [README](../README.md#bootstrap) |
| 11 | Keep oxlint (the Nest 12 CLI default) for the API instead of switching to ESLint | Faster, type-aware, no extra setup; the client may still use ESLint |
| 12 | Node.js 24 or newer | Nest 12 packages are ESM only; Jest needs native `require(esm)`, and the tests fail on Node 22 |
| 13 | Failed validation returns `422` and unknown fields are rejected (`whitelist` + `forbidNonWhitelisted`) | The API contract keeps `400` for malformed requests; rejecting unknown fields stops clients from sending data (for example `role`) that the server must never accept |
| 14 | One `configureApp()` function used by `main.ts` and the e2e tests | Tests run with the same prefix, CORS and validation as production |

| 15 | Password reset emails are sent in the background inside the API process, without the `mail` queue for now | Redis and BullMQ are not set up yet. Not waiting for the mail server also keeps the response time the same for existing and unknown emails. A failure is logged and the customer asks again. Move to the queue when Redis arrives (step 5). Order emails use the queue since decision 73; the reset email stays here, see decision 74 |
| 16 | A password reset or change revokes every session of the user | Whoever knew the old password, or stole a refresh token, is logged out. Change keeps the calling device logged in by starting a new session |
| 17 | Wrong current password on change-password is `422` on the field, not `401` | The client treats `401` as an expired access token and refreshes; a field error is shown next to the input |
| 18 | `MAIL_HOST` and `MAIL_FROM` are required in production; development logs the email instead of sending | A production server that silently cannot send reset emails is worse than one that does not start |
| 19 | `PATCH /me` cannot change the email, and it is not in the DTO at all | An email change has to be confirmed by a link sent to the new address, or a typo or a stolen session could lock the owner out. Build it with email verification. Leaving the field out of the DTO means the whitelist rejects it, instead of a check that someone could forget |
| 20 | A user with addresses always has one default shipping and one default billing address; the first address is both | Checkout preselects the defaults, so "no default" and "two defaults" must be impossible. Unsetting a default directly is refused; you move it by making another address the default |
| 21 | A default address cannot be deleted while others exist, but the only address can | The client page asks the customer to pick a new default first, so a default never changes by accident. With one address there is nothing to pick |
| 22 | Address writes lock the user's row (`SELECT ... FOR UPDATE`) instead of a partial unique index | Prisma's schema cannot describe a partial index, so `migrate dev` would report drift and propose to drop it. Tested against PostgreSQL: 12 simultaneous requests leave one default each with the lock, and ten defaults without it |
| 23 | Someone else's address is `404`, not `403`; at most 20 addresses per user | A `403` confirms that the id exists. The limit stops one account from filling the table |
| 24 | An inactive category hides its whole subtree, in the tree and by slug | A shop owner who hides "Incense" expects its sub-menus to go too. Active children of an inactive parent would otherwise float up or stay reachable by URL. One function (`category-tree.ts`) decides it for the tree, the detail and (later) the product filter |
| 25 | Query logic is tested against real PostgreSQL (`pnpm test:int`) in a private schema per test file, not against the fake | A fake only proves that the code matches the fake. The address row lock looked fine in fake-based tests, and a real run showed that without it 10 of 12 requests became the default. A private schema keeps the tests away from development data and needs no second database |
| 26 | The product list finds ids with parameterised SQL, then loads them with Prisma. A product is visible only if it is published, has an active variant and sits in a visible category | Prisma cannot sort by the cheapest variant. All variant filters apply to the same variant, so "in stock under 10 EUR" never matches a sold out cheap size |
| 27 | A brand or category with dependants cannot be deleted (`409`). Category tree changes take a transaction advisory lock; deletes also lock the row | The schema would silently drop a product's brand or move subcategories to the top level. Without the lock two simultaneous moves can create a loop |
| 28 | Stock is set once, when a variant is created, and is written as a `PURCHASE` movement. The variant `PATCH` has no `stock` field | The rule is that stock never changes without a `StockMovement`. If `PATCH` could set the number, the history and the stock would drift apart. Later changes go through `/admin/inventory/adjust` |
| 29 | A published product always has an active variant. Product and variant changes lock the product row (`SELECT ... FOR UPDATE`) before they check this | Publishing and switching off the last variant at the same time both passed their own check, and the shop was left with a published product nobody could buy. Without the lock the integration test fails every time; with it, one request loses |
| 30 | SKUs are stored in uppercase, and an original price (`compareAtCents`) must be higher than the price | `sage-50` and `SAGE-50` would otherwise be two SKUs for one item in a warehouse. The shop already ignores an original price that is not higher, so rejecting it at the admin stops a mistake from silently showing no sale |
| 31 | Images are stored in AWS S3 (not Cloudinary). Staff upload through the API (`POST /admin/media`), and the API checks the file before it stores it | The API reads the first bytes of the file and accepts only JPEG, PNG and WebP, so an SVG or a script renamed to `.png` never reaches the bucket. S3 is the standard store, needs no extra vendor and matches the team's stack. A direct browser upload (presigned URL) would skip that check. The cost is that the file passes through the API (5 MB limit); revisit if uploads grow |
| 32 | A product image must use an address that our own upload returned, and a file is deleted from S3 only when no image, brand or category uses it | Accepting any URL would let staff attach a tracker, or make the API "delete" a file it does not own. A file can be shared (the same address on a product and a brand logo), so counting uses first. A failed S3 delete never fails the request, because the database change is already done; the leftover file only costs space |
| 33 | `S3_BUCKET` is required in production. Image positions are always `0..n-1`, and image changes lock the product row | A production server that cannot store images should not start. Two staff members adding images at the same time got the same position, and both passed the limit of 10, without the lock. The tests fail without it |
| 34 | Stock is changed by one `UPDATE ... SET stock = stock + $q WHERE stock + $q BETWEEN 0 AND 1000000`, and the movement is written in the same transaction | The same rule as an order (section 4): the database decides, not the application. Reading the stock first and writing it back lets two staff members who both see 5 each remove 4. Tested with 12 simultaneous removals on 5 units: 5 pass, 7 are refused, stock ends at 0. The `CHECK (stock >= 0)` stays as the last safety net, but it would answer `500`, so the guard answers `422` first |
| 35 | Staff can write only `ADJUSTMENT`, `PURCHASE` and `RETURN`, and an `ADJUSTMENT` needs a note | `SALE` and `RESERVATION_RELEASE` are written by orders. If staff could write them, the history would show a sale that no order knows about, and reports built on it would be wrong. A correction without a reason is useless in an audit, so the note is required where the reason is the whole point |
| 36 | A cart line keeps no price. The cart shows the current price and marks a line `available: false` when it cannot be bought, and the subtotal counts only the available lines | A price saved in the cart goes stale and has to be reconciled with the shop; the order copies the price when it is created (section 3). Hiding a sold-out line would make it vanish without a word, so it stays, marked, and the customer decides. The subtotal is what checkout can actually charge, so it must not include a line that checkout would refuse |
| 37 | The API makes the guest token (256 random bits, `g_` prefix) and never adopts one from a client. A logged-in user's cart is found by the user and the token header is ignored. An invalid access token is `401`, not "guest" | A client-chosen token could be a short or guessed value, or fixate another person's cart. With a token the API made, only its owner holds it. If a bad access token fell back to a guest cart, a client with an expired token would see an empty cart and never refresh; `401` makes it refresh |
| 38 | Changes to one cart wait for each other (the cart row is locked), and a merge locks both carts in a fixed order. A merge never fails on stock: it adds what fits and reports the rest in `adjustments` | Without the lock, two simultaneous adds both read the old quantity and both pass the stock check; the tests fail without it (parallel adds went past the stock). A customer must not be blocked at login by one sold-out item, so merge clamps instead of refusing, and it never lowers what the customer already had. Locking in a fixed order means two merges cannot wait on each other forever |
| 39 | The wishlist keeps products that are hidden later, lists only visible ones, holds at most 200, and adding takes a lock on the user | Hiding a product for a week should not erase what customers saved, so it comes back when the shop shows it again. The list reuses the public catalog's visibility rules (through `ProductsService`) instead of copying them. The limit needs the lock for the same reason as the address limit: five simultaneous adds at 199 all passed without it |
| 40 | A coupon's `code` and `type` cannot change, and a used coupon cannot be deleted | Customers already hold the code, so a different offer is a new coupon. A used coupon is part of the order history |
| 41 | Shipping and tax are rows in `Setting` with one validated route per key; only an admin can change them. A stored value that does not fit is an error | The shop can change its rates without a release. Falling back to a default would silently sell without tax |
| 42 | Tax is added on the subtotal after the discount, shipping is not taxed, and the free shipping limit is checked after the discount. To be confirmed with the client | One function (`checkout-totals.ts`) prices a quote and, later, an order. The tax rule depends on where the shop sells |
| 43 | Guests can quote and check coupons, and will be able to check out | Visitors from adverts should be able to buy without an account. The cart already works with a guest token |
| 44 | A quote refuses a cart with a line that cannot be bought, and coupon routes have their own rate limits. Codes that were never live answer like unknown ones | The customer must never pay for a different cart than the one shown, and codes must be hard to guess or discover |
| 45 | An order outlives its user and its coupon: deleting the user sets `Order.userId` to null, and a coupon that an order used cannot be deleted. The database checks that an order adds up | The shop must keep its sales records and its coupon history. A `CHECK` on the money fields stops a bug in the checkout code from saving an order whose total is not the sum of its parts, which would be charged and reported wrongly |
| 46 | An order is made in one transaction with the cart row locked, and the stock and the coupon use are taken by guarded `UPDATE`s | Two clicks on "Pay" make one order, because the second finds an empty cart once the first commits. The last unit and the last use of a coupon go to one buyer: both rules were tested by taking the lock or the guard out, and the tests fail without them. A refused order (bad coupon, no stock) rolls back, so it takes no stock and counts no coupon |
| 47 | The order keeps the price from the same `UPDATE` that takes the stock, not the price from the cart view | The price and the stock are read at one moment, so the order is priced as the stock was taken. A price change between the quote and the order is possible; a check against the quoted total can be added if the shop needs it |
| 48 | The shipping address is either the id of a saved address or an address in the request, and the order stores a copy | A guest has no saved address, and a customer may ship to a one-time address. The copy has no id or owner, so editing or deleting a saved address changes no order. Someone else's saved address is `404`, like everywhere else |

| 49 | Stripe is called after the order is saved, never inside the transaction. If it fails, the order is cancelled at once (stock back as `RESERVATION_RELEASE`, coupon use back, payment `FAILED`) and the cart is put back | A slow Stripe must not hold the stock rows of everyone buying the same item. The cost is a cleanup step, which is the same code the 30-minute expiry and the customer's cancel need, so it lives in `OrdersService.releaseUnpaid`. Giving the cart back means the customer retries with one click instead of rebuilding it |
| 50 | Checkout answers `503` before taking anything when Stripe is not configured | An order that nobody can pay would hold stock until a job (not built yet) cancelled it |
| 51 | A webhook is applied from the current state of the payment and the order, under a lock on the order, and the rule is one pure function (`decide`) | Stripe repeats, delays and reorders events. Without the lock, 12 simultaneous copies of one event wrote 'PAID' more than once (the test fails without it). Deciding from state makes each case a table row that is unit tested: a late "failed" cannot undo a success, a refund needs a captured payment |
| 52 | A failed payment does not cancel the order; the amount and currency of a success must match; money for an already cancelled order is recorded but does not pay it | Stripe lets the customer retry on the same payment, so "failed" is not final. Marking an order paid for a different sum would be wrong in the books. A cancelled order's stock may already be sold again, so it cannot become paid; it needs a refund, which is logged for staff (automatic refunds can come later) |
| 53 | The webhook checks the signature over the raw body (`rawBody: true` in `main.ts`), has no login and no rate limit, and answers `503` without a secret and `400` for a bad signature | Parsed JSON does not match the signature. The signature is the only proof of the caller, so a burst of valid events must not be throttled. `503` makes Stripe retry later; `400` tells it the request is wrong |
| 54 | Each payment keeps a short summary of the last webhook, not the whole event. A live Stripe key is refused outside production, and both keys are required in production | A full event carries billing and card details we have no use for. A live key in a test run would charge real cards, and a production server without the webhook secret would never confirm a paid order, so it should not start |

| 55 | Unpaid orders are cancelled by a sweep that reads the database every minute (`OrderExpiryService`), not by a delayed BullMQ job | An order that waits for payment is already a row, so nothing is lost by a restart, and no new service (Redis is not used by any code yet) is needed. Two API processes can sweep at once: cancelling locks the order and does nothing for an order that is not waiting. The delay is at most one minute late. It can move to a queue later without changing `releaseUnpaid` |
| 56 | The sweep cancels the Stripe payment first and leaves the order alone when that fails | Stripe refuses to cancel a payment that just succeeded. Cancelling the order anyway would give the stock to someone else while a customer has paid for it. The order is tried again next minute, and the webhook marks it paid if it did succeed. A payment that Stripe already shows as cancelled counts as cancelled |
| 57 | An order that cannot be cancelled in a sweep is skipped for the rest of that sweep, and a sweep handles at most 1000 orders | One order with a stuck payment must not block the old orders behind it, and a long backlog must not keep the process busy; the next sweep continues |
| 58 | A customer sees and cancels only their own orders, found by order number and owner in one query. Someone else's order is `404`. The customer view has no payment secrets, no internal ids and no staff notes | Order numbers are sequential, so they are easy to guess; a `403` would confirm that an order exists. The history is shown as statuses and times, because a status note can be written by staff for staff |
| 59 | The customer's cancel and the expiry share one function (`PaymentsService.cancelUnpaidOrder`): stop the payment first, then release the order. Asking twice is safe, and a customer cancel of an order that is being paid answers `409` | Two paths that cancel in different ways would drift apart. The first answer to a second click or to a race with the expiry is the same as the first: the order is cancelled. A paid order is never cancelled by a customer click: refunds are a staff action |
| 60 | A visitor finds an order only with its number **and** the email on it, and sees a short view: status, items, tracking and history, but no email, address, SKU or payment. A wrong email and an unknown number give the same `404`. The route has its own limit of 10 a minute and sends `no-store` | Order numbers are sequential, so the number alone would let anyone read every order. The email is the second secret, and the rate limit makes guessing it impractical. If the two answers differed, the route would tell an attacker which numbers exist. A shared computer or a proxy must not keep one person's order. What is shown is only what a shipping notice would say |
| 61 | Staff move an order along one table of allowed steps (`order-status-rules`). `PAID` and `REFUNDED` are never set by staff, and a shipped order cannot be cancelled | Money events must come from the payment provider, or the shop could ship goods nobody paid for. A shipped parcel is a return, which is a different flow with its own checks |
| 62 | A staff status change locks the order and checks the rules against the status stored then, in the same transaction. An order that waits for payment is cancelled through `PaymentsService.cancelUnpaidOrder`, never directly | The admin page may show an old status, and a webhook or a second staff member may act at the same time; without the lock the stock could come back twice. Waiting orders need their payment stopped first, like the customer's cancel and the expiry (decision 59) |
| 63 | Cancelling a paid order returns the stock (`RETURN`, with the staff member's id) and the coupon use, but does not refund. The payment stays `CAPTURED` and the order shows `needsRefund` until the Stripe refund arrives by webhook; the order then stays `CANCELLED` | An automatic refund moves real money and has its own failures (partial, late, declined), so a person does it for now. The flag makes the open refunds easy to find, also when money arrived after an order expired. A cancelled order is not `REFUNDED`: the goods never left |
| 64 | Carrier and tracking number are required to ship and refused for any other status | The customer needs them in the shipping notice and in `/track-order`. A typo in another change must not overwrite them |
| 65 | A refund is always the whole payment, made by an admin through `POST /admin/orders/:id/refund`. Managers cannot refund | Money leaving the shop is the same kind of decision as the tax and shipping rules, which are admin only (decision 41). A partial refund would need an amount, a reason and a rule for the stock, and the webhook already treats only a full refund as the end of an order |
| 66 | A paid order that is not shipped must be cancelled before it is refunded. Only a cancelled, shipped or delivered order can be refunded | A refund alone would mark the order `REFUNDED` and leave its stock out of the shelf for good. Cancelling is the one step that puts it back (decision 63) |
| 67 | Stripe is asked to refund first, outside any transaction and with a key made from the payment; the payment and order are saved after. The webhook for the same refund is then a no-op | Like starting a payment (decision 49): a database change cannot be undone at Stripe, so Stripe goes first. The key makes a double click or a retry one refund, and if saving fails after Stripe agreed, the webhook or a second click finishes it |
| 68 | Every `OrderStatusHistory` row can keep who made the change in `actorId`: the staff member, or the customer who cancelled their own order. It is empty when the system did it (a payment webhook, the expiry sweep, a payment that could not be started) | An order that went wrong needs an answer to "who did this". A webhook or the sweep has no person, so the column is optional instead of a made-up system user. The key is `ON DELETE SET NULL`, so deleting an account keeps the history |
| 69 | A refund of a cancelled order adds a history row with the order's own status, `CANCELLED`, plus the note and the admin. This also covers a refund made in the Stripe dashboard, with no actor. A repeated click or webhook writes nothing more | The order does not change status (decision 63), so `REFUNDED` would be wrong, but the money moving and who moved it must stay in the history. Only the first change of the payment writes the row, under the order lock |
| 70 | Staff see `actor` as `{ id, email, name }`. The customer and `/track-order` views never show it, and show each status once, so the refund-only row does not look like a second cancel | Staff names and emails are internal. The refund row repeats a status, which is a staff fact and not something the customer's timeline should list |
| 71 | A wrong carrier or tracking number can be corrected through its own route, `PATCH /admin/orders/:id/tracking`, only while the order is `SHIPPED` or `DELIVERED`. It never changes the status, and the status route still refuses these fields for any other change | Shipping needs the details and a change of status must not overwrite them (decision 64), so a correction is a separate act. After delivery the customer may still look at the link, so it stays possible. Before shipping there is nothing to correct, and after a cancel or refund there is no shipment |
| 72 | A correction adds a history row with the order's own status, the actor, and a note with the old and the new details. Sending the same details again is `422` and writes nothing. The order is locked first | A shipment that was typed wrong and fixed is exactly the case where "what was it before, and who changed it" is asked later (decision 68). The row repeats a status, so the customer timeline shows it once (decision 70). The lock makes two corrections at once take turns, and the second is compared with the first |
| 73 | Order emails go through a BullMQ `mail` queue (`order-paid`, `order-shipped`, `tracking-corrected`), sent by a worker inside the API process. Without `REDIS_URL` (development, tests) the email is sent at once, once, with no retry. Production refuses to start without `REDIS_URL` | The mail server can be down for a while, and an email that is lost with no trace is worse than one that comes late. The queue retries (decision 76) and survives an API restart. Without Redis, development and the tests still work with nothing to install. Production must not silently lose emails, so it needs Redis, like `MAIL_HOST` (decision 18) |
| 74 | A job holds only ids (`orderId`, and the history row id for a correction). The worker reads the order when it runs. The password reset email is not queued | A name, address or email in Redis would be one more place with personal data and one more thing to clean. Reading at send time also means a retry shows the newest tracking number. A reset link carries a secret token, and Redis would keep it as plain data until the job is removed, so it stays in the process (decision 15) |
| 75 | An email is asked for only after the change is saved, and asking never fails the request: an error is logged and the request goes on. Asking waits at most 3 seconds for Redis | The payment webhook must answer `200` once the order is paid. A `500` makes Stripe send the event again, and the second delivery changes nothing, so the email would not be sent anyway. A Redis outage must not hold every webhook either. The cost is that an email can be missed if Redis is down at that moment: the log names the order. An outbox table (the email saved in the same transaction as the change) would remove that gap and can be added later |
| 76 | One job per email: the job id is `order-paid-<order id>`, `order-shipped-<order id>` or `tracking-corrected-<history row id>`. The worker skips an email that no longer fits the order (a confirmation for an order that was cancelled or refunded meanwhile; shipping news for an order that is not shipped) | Stripe repeats events and people double click, and the customer must get one email each time. BullMQ keeps one job per id. A retry can run minutes later, and "thank you for your order" after a cancellation would contradict what the customer knows. Each correction has its own id because a second correction is new information |
| 77 | The customer is mailed when the order is paid, when it ships, and when staff correct the tracking. Not for processing, delivery, cancellation or refund. The emails are plain text with the order number in the subject and nothing a customer typed in any header | These are the moments a customer waits for or must act on. The others can be added when the shop wants them; each is one more job type. Plain text and a fixed subject follow the reset email (`MailService`), so a name or a product title can never turn into markup or an extra header |
| 78 | `GET /health` also checks Redis with `PING` (2 second limit, its own client). The database down is `503 error`; only Redis down is `200 degraded`; no `REDIS_URL` is `redis: "disabled"` | Redis carries only the email queue (decision 73). If it is down, orders and payments still work and emails wait for it, so a `503` would let a load balancer pull a working API out of rotation for a delay in emails. The database is different: nothing works without it. The cost is that a monitor that only reads the status code does not see a Redis outage, so the alert looks at `redis` in the body. If Redis starts to guard more (rate limits, sessions), revisit this. The health client is separate from the queue's, so a stuck queue cannot hide a Redis outage, and a slow check cannot slow the queue |
| 79 | Old rows are deleted by `MaintenanceService`, a timer in the API process (not a BullMQ job): the first run 60 seconds after the start, then every 6 hours, never in the test environment. It deletes sessions 7 days after `expiresAt`, password reset tokens 1 day after `expiresAt`, and guest carts (no `userId`) that neither the cart nor any of its lines changed for 30 days. Rows go in batches of 1000, at most 20 batches per kind in a run. A customer's cart is never deleted. The periods are constants in `maintenance-rules.ts`, not settings | Same reasons as decision 55: the rows are already in the database, so nothing is lost by a restart, the cleaning keeps working when Redis is down, and two API processes can run it at once (a row that is gone is not found by the other, and each delete repeats its condition). A session is deleted by `expiresAt`, never by `revokedAt`: a retired refresh token must stay until it expires, because replaying it makes `rotate` revoke the whole login family; without the row the replay is an anonymous `401` and a stolen family keeps working. A reset link that is expired, used or unknown gives the same `INVALID_RESET_TOKEN`, so deleting it shows nothing. A guest cart is old only when its lines are old too, because `CartService` changes a `CartItem` and leaves `Cart.updatedAt` alone (the integration test fails without this). Merging a guest cart into the customer's happens at login (`POST /cart/merge`); what is left over is abandoned. The cost: if no API process runs, nothing is cleaned, which only costs disk space. If cleaning ever becomes slow or needs to run once for many processes, move it to a repeatable BullMQ job |

Add a row here for every important decision, with the reason.