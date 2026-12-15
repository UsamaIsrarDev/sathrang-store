# API Reference

REST API of `sathrang-api` (NestJS). This document is the contract between backend and frontend. When an endpoint changes, update this file in the same pull request.

> **Status:** design. Endpoints are implemented module by module following the roadmap in the root [README](../../README.md). Interactive docs (Swagger) will be served at `/api/docs` and are the source of truth for exact schemas once a module is built.

## 1. Conventions

| Topic | Rule |
| --- | --- |
| Base URL | `http://localhost:4000/api/v1` (local) |
| Format | JSON request and response, `Content-Type: application/json` (uploads use `multipart/form-data`) |
| Versioning | Path prefix `/api/v1`. Breaking changes create `/api/v2` |
| Naming | Plural nouns, `kebab-case` paths, `camelCase` JSON fields |
| Ids | UUID strings. Orders also have a human number (`number`) |
| Dates | ISO 8601 UTC, for example `2026-12-11T10:30:00.000Z` |
| Money | Integer **cents** plus currency code, for example `{ "priceCents": 1250, "currency": "EUR" }` |
| Slugs | Products, categories, brands and blog posts are addressed by `slug` on public routes |
| CORS | Browsers may call the API only from the client origin (`CLIENT_URL`), and cookies are allowed. Other origins are not echoed back |
| Unknown fields | A body or query with a field the endpoint does not define is rejected with `422` |

### Authentication

Protected routes need an access token:

```http
Authorization: Bearer <accessToken>
```

The refresh token is an `httpOnly` cookie named `refresh_token`, set by the API on login. Guest carts send `X-Cart-Token: <guestToken>`.

### Access levels

| Level | Meaning |
| --- | --- |
| Public | No login |
| Customer | Logged-in user (any role) |
| Staff | `MANAGER` or `ADMIN` |
| Admin | `ADMIN` only |
| Signature | Verified provider webhook signature |

### Success response

Single resource:

```json
{ "data": { "id": "6f1b...", "title": "White Sage" } }
```

List with pagination:

```json
{
  "data": [ { "id": "6f1b...", "title": "White Sage" } ],
  "meta": { "page": 1, "limit": 20, "total": 134, "totalPages": 7 }
}
```

### Error response

Every error has the same shape:

```json
{
  "statusCode": 422,
  "error": "VALIDATION_ERROR",
  "message": "Validation failed",
  "details": [ { "field": "email", "message": "email must be an email" } ],
  "requestId": "b1f4c2d0-..."
}
```

| Status | `error` code | When |
| --- | --- | --- |
| 400 | `BAD_REQUEST` | Malformed request |
| 401 | `UNAUTHORIZED` | Missing, invalid or expired token |
| 403 | `FORBIDDEN` | Logged in but role or ownership not allowed |
| 404 | `NOT_FOUND` | Resource does not exist |
| 409 | `CONFLICT` | Duplicate (email, SKU, slug) or state conflict |
| 422 | `VALIDATION_ERROR` | Body or query failed validation |
| 429 | `TOO_MANY_REQUESTS` | Rate limit exceeded (see `Retry-After`) |
| 500 | `INTERNAL_ERROR` | Unexpected error (no internal details in production) |

> **Status (`built`):** the global exception filter, the `{ data }` wrapper and the request id are implemented. Validation failures return `422 VALIDATION_ERROR` with one `{ field, message }` entry per broken rule in `details` (nested fields use a dotted path such as `address.city`). Every response carries an `X-Request-Id` header with the same value as `requestId` in error bodies. A client may send its own `X-Request-Id` (letters, digits, `.`, `_`, `-`, up to 64 characters); anything else is replaced. Unexpected errors always answer `500 INTERNAL_ERROR` with a generic message; the details are only written to the server log.
>
> **Exceptions to the envelope:** `GET /` (API info) and `GET /health` keep their own bodies, because uptime monitors read them. Their errors, such as the health `503`, are not wrapped either.

Business error codes used with 400, 409 or 422: `INVALID_RESET_TOKEN`, `ADDRESS_IS_DEFAULT`, `ADDRESS_LIMIT_REACHED`, `WISHLIST_LIMIT_REACHED`, `OUT_OF_STOCK`, `INVALID_COUPON`, `COUPON_EXPIRED`, `EMPTY_CART`, `PAYMENT_FAILED`, `INVALID_STATUS_TRANSITION`.

### Pagination, sorting, filtering

| Query param | Default | Notes |
| --- | --- | --- |
| `page` | `1` | 1-based |
| `limit` | `20` | Maximum `100` |
| `sort` | endpoint specific | `field` ascending, `-field` descending; only whitelisted fields |
| `search` | none | Text search where supported |

### Rate limits

| Scope | Limit |
| --- | --- |
| General | 100 requests per minute per IP |
| `/auth/login`, `/auth/register`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/change-password` | 5 per minute per IP (each route has its own counter) |
| `/checkout` | 10 per minute per IP |
| `/coupons/validate` | 10 per minute per IP |
| `/checkout/quote` | 20 per minute per IP |

---

## 2. Auth

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/auth/register` | Public | Create a customer account |
| POST | `/auth/login` | Public | Log in |
| POST | `/auth/refresh` | Cookie | Get a new access token, rotate refresh token |
| POST | `/auth/logout` | Customer | Revoke the current session |
| POST | `/auth/logout-all` | Customer | Revoke all sessions |
| POST | `/auth/forgot-password` | Public | Send reset email (always returns 204) |
| POST | `/auth/reset-password` | Public | Set a new password with a reset token (`204`) |
| POST | `/auth/change-password` | Customer | Change password, needs the current password (`204`) |

**POST `/auth/register`**

```json
{
  "email": "anna@example.com",
  "password": "Str0ng!Passw0rd",
  "firstName": "Anna",
  "lastName": "Rossi",
  "phone": "+39 333 1234567",
  "country": "IT"
}
```

Rules: email unique and lowercased; password at least 10 characters. Response `201`:

```json
{
  "data": {
    "user": { "id": "...", "email": "anna@example.com", "firstName": "Anna", "lastName": "Rossi", "role": "CUSTOMER" },
    "accessToken": "eyJ..."
  }
}
```

**POST `/auth/login`** body `{ "email", "password" }`. Response `200` as above. Wrong credentials give `401 UNAUTHORIZED` with the same message for unknown email and wrong password.

> **Status (`built`):** `POST /auth/register` and `POST /auth/login` work and return the user and an access token (15 minutes by default). Both are limited to 5 requests per minute per IP, each route with its own counter. Register and login also set the refresh cookie. `/auth/refresh`, `/auth/logout` and `/auth/logout-all` work too. The password endpoints are described below.
>
> - The role is always `CUSTOMER` on registration. A body with `role`, `status` or any other unknown field is rejected with `422`.
> - The email is trimmed and lowercased before it is stored or compared. A duplicate email returns `409 CONFLICT`.
> - Password length is 10 to 128 characters on register. Login only requires a non-empty password, so older accounts are never locked out by a newer rule.
> - A suspended user who enters the right password gets `403 FORBIDDEN`. A wrong password or unknown email always gives the same `401`.
> - Every route needs a valid access token unless the code marks it `@Public()`. The token only carries the user id: role and status are read from the database on each request, so a suspension or role change applies at once. Routes with `@Roles(...)` answer `403` to other roles.

**POST `/auth/refresh`** no body. Returns `{ "data": { "accessToken": "eyJ..." } }` and sets a new refresh cookie. A reused (already rotated) refresh token revokes the whole session family.

> **Status (`built`):** the refresh token is a random value in the `refresh_token` cookie (`HttpOnly`, `Secure` in production, `SameSite` from `COOKIE_SAME_SITE`, path `/api/v1/auth`, so the browser sends it only to the auth routes). It is never in a response body, and only its hash is stored.
>
> - **Rotation:** every refresh retires the cookie's token and sets a new one. The lifetime is `REFRESH_TOKEN_TTL_DAYS`, counted again from each refresh.
> - **Reuse:** presenting a token that was already retired (or logged out) revokes the whole session family, meaning that login and everything refreshed from it. The user logs in again on that device. Other devices keep their own sessions. A refresh that arrives twice at the same moment counts as reuse, so a client must send one refresh at a time (a single in-flight request shared by all tabs).
> - **Errors:** every refresh failure is `401 UNAUTHORIZED` with the same message, and the cookie is cleared. A suspended user's family is revoked.
>
> **POST `/auth/logout`** (Customer, `204`) revokes the session of the cookie, only if it belongs to the user in the access token, and clears the cookie. **POST `/auth/logout-all`** (Customer, `204`) revokes every session of the user. Both need a valid access token, and an access token that was already issued stays valid until it expires (15 minutes by default).

**POST `/auth/forgot-password`** body `{ "email" }`. Always `204` with an empty body.

**POST `/auth/reset-password`** body `{ "token", "newPassword" }` (10 to 128 characters). `204` on success. The token comes from the link in the email.

**POST `/auth/change-password`** (Customer) body `{ "currentPassword", "newPassword" }`. `204`, and a new refresh cookie is set.

> **Status (`built`):** the three password endpoints work.
>
> - **Forgot:** the answer is the same for an unknown email, a suspended account and a real account, so the form cannot be used to find out who has an account. A link is only emailed to an active account, at most once a minute per account. A new link cancels the older ones. The email is sent in the background, and a failure is logged without the link, so the customer can simply ask again.
> - **The link** is `CLIENT_URL/reset-password?token=...`. The token is 32 random bytes, only its SHA-256 hash is stored, it works once, and it expires after `PASSWORD_RESET_TTL_MINUTES` (60 by default). The client page should remove `?token=` from the address after reading it and send `Referrer-Policy: no-referrer`, so the token does not stay in the history or leak in a `Referer` header.
> - **Reset:** a token that is unknown, expired or already used gives `400` with `error: INVALID_RESET_TOKEN` and the same message in every case; the page then offers a new link. Setting the password revokes every session of the user, in the same transaction, so every device must log in again. Nobody is logged in by a reset.
> - **Change:** a wrong current password gives `422 VALIDATION_ERROR` with `details: [{ "field": "currentPassword", ... }]` (not `401`, which a client reads as an expired access token). A new password equal to the current one is `422` on `newPassword`. On success every session is revoked and a new one is started for the calling device, so the user stays logged in there and is logged out everywhere else. As with logout, access tokens already issued stay valid until they expire.
> - **Email in development:** without `MAIL_HOST` nothing is sent and the email, with its link, is written to the API log. Production refuses to start without `MAIL_HOST` and `MAIL_FROM`.

---

## 3. Users

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/me` | Customer | Current user profile |
| PATCH | `/me` | Customer | Update name, phone, country (`200` with the profile) |
| GET | `/me/addresses` | Customer | List own addresses, oldest first (`200`) |
| POST | `/me/addresses` | Customer | Add address (`201` with the address) |
| PATCH | `/me/addresses/:id` | Customer | Update own address (`200` with the address) |
| DELETE | `/me/addresses/:id` | Customer | Delete own address (`204`) |
| GET | `/admin/users` | Admin | List users (`role`, `status`, `search`) |
| GET | `/admin/users/:id` | Admin | User details with order summary |
| PATCH | `/admin/users/:id` | Admin | Change role or status |

**GET `/me`** and **PATCH `/me`** return the profile:

```json
{
  "id": "…", "email": "anna@example.com", "firstName": "Anna", "lastName": "Rossi",
  "phone": "+39 333 1234567", "country": "IT", "role": "CUSTOMER",
  "emailVerified": false, "createdAt": "2026-12-13T19:12:53.133Z"
}
```

**PATCH `/me`** body: any of `firstName`, `lastName` (1 to 100 characters), `phone`, `country` (two letters, stored in capitals).

> **Status (`built`):** `GET /me` and `PATCH /me` work. The address endpoints are described after the address body.
>
> - Only the fields that are sent change. `phone` and `country` can be set to `null` to clear them; the names cannot.
> - An empty body is `422` (`details` names the field `body`).
> - The email, role, status and password hash are not accepted: they are unknown fields, so the answer is `422` and nothing changes. A customer cannot make themselves an admin through this route.
> - The email cannot be changed yet. Changing it needs a verification step, which is not built (see decision 19 in [ARCHITECTURE.md](ARCHITECTURE.md)).

**Address body**

```json
{
  "label": "Home",
  "fullName": "Anna Rossi",
  "phone": "+39 333 1234567",
  "line1": "Via Roma 1",
  "line2": null,
  "city": "Papozze",
  "region": "RO",
  "postalCode": "45010",
  "country": "IT",
  "isDefaultShipping": true,
  "isDefaultBilling": true
}
```

Required: `fullName`, `line1`, `city`, `postalCode`, `country` (two letters, stored in capitals). Optional: `label`, `phone`, `line2`, `region`, `isDefaultShipping`, `isDefaultBilling` (JSON booleans, the string `"false"` is refused). The response is the address with an `id`, without the owner or timestamps. `PATCH` takes any of these fields, and `label`, `phone`, `line2` and `region` can be `null` to clear them.

> **Status (`built`):** the four address endpoints work.
>
> - **Defaults.** A customer with addresses has exactly one default shipping and one default billing address. The first address is both, whatever is sent. Another address with `isDefaultShipping: true` (or billing) on `POST` or `PATCH` takes the flag over from the old one in the same transaction. `false` on the current default is `422` on that field ("make another address the default instead"), so there is never no default.
> - **Deleting.** A default address cannot be deleted while the customer has other addresses: `409` with `error: ADDRESS_IS_DEFAULT`, and the page asks for a new default first. The only address can always be deleted.
> - **Limit.** At most 20 addresses per customer: the 21st is `409 ADDRESS_LIMIT_REACHED`.
> - **Ownership.** An address of someone else, or an unknown id, is `404`, never `403`, so an id cannot be used to learn that an address exists. A malformed id is `400`. `userId` and `id` in a body are rejected as unknown fields.
> - Requests of one customer at the same time (a double click, two tabs) wait for each other, so the defaults cannot be broken.

---

## 4. Catalog (public)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/products` | List published products (`built`) |
| GET | `/products/:slug` | Product with variants, images, rating summary (`built`) |
| GET | `/products/:slug/reviews` | Approved reviews (paginated) |
| GET | `/categories` | Category tree (nested) (`built`) |
| GET | `/categories/:slug` | Category details with breadcrumb (`built`) |
| GET | `/brands` | Active brands (`built`) |
| GET | `/brands/:slug` | Brand details (`built`) |
| GET | `/banners` | Active home banners, ordered |
| GET | `/search/suggest?q=` | Up to 8 title suggestions |

**Brands and categories** (no token needed)

```json
// GET /brands            -> data: [ { "id", "name", "slug", "description", "logoUrl" } ]  (A to Z)
// GET /categories        -> data: [ { "id", "name", "slug", "description", "imageUrl", "children": [ ...same shape... ] } ]
// GET /categories/:slug  -> data: { "id", "name", "slug", "description", "imageUrl",
//                                   "breadcrumb": [ { "name", "slug" } ],   // top-level category first, this one last
//                                   "children": [ ...direct active children... ] }
```

> **Status (`built`):** brands and categories work.
>
> - Only active records are shown. An inactive brand is `404`, like an unknown slug.
> - Categories are ordered by `position`, then name. **An inactive category hides everything below it**: its children disappear from the tree and answer `404` by slug, even if they are active themselves. Hiding a menu entry hides its whole branch.
> - `isActive`, `parentId` and `position` are not part of the response; the order of the arrays is the order to show.
> - The tree is built in memory from the active categories (a shop has tens, not thousands), so the rule lives in one place.

**GET `/products` query**

| Param | Type | Notes |
| --- | --- | --- |
| `search` | string | Matches title and description |
| `category` | slug | Includes products of child categories |
| `brand` | slug | Repeatable |
| `minPrice`, `maxPrice` | integer cents | Filter on variant price |
| `inStock` | boolean | Only products with a variant in stock |
| `isFeatured`, `isNew` | boolean | Home page collections |
| `onSale` | boolean | Variant has `compareAtCents` greater than `priceCents` |
| `sort` | string | `price`, `-price`, `title`, `-createdAt` (default). `-popularity` is planned and needs orders |
| `page`, `limit` | integer | See pagination |

**Product list item**

```json
{
  "id": "5d0c...",
  "slug": "white-sage-bundle",
  "title": "White Sage Bundle",
  "brand": { "name": "Satya", "slug": "satya" },
  "category": { "name": "Natural Sages", "slug": "natural-sages" },
  "image": { "url": "https://.../sage.webp", "alt": "White sage bundle" },
  "priceFromCents": 590,
  "compareAtFromCents": 790,
  "currency": "EUR",
  "inStock": true,
  "rating": { "average": 4.6, "count": 12 }
}
```

**Product detail** adds `description`, `origin`, `images[]`, `variants[]`:

```json
{
  "id": "5d0c...",
  "slug": "white-sage-bundle",
  "title": "White Sage Bundle",
  "description": "...",
  "origin": "California",
  "images": [ { "url": "https://...", "alt": "...", "position": 0 } ],
  "variants": [
    {
      "id": "a91e...",
      "sku": "SAGE-WH-50G",
      "title": "50 g",
      "options": { "size": "50g" },
      "priceCents": 590,
      "compareAtCents": 790,
      "currency": "EUR",
      "inStock": true,
      "stock": 42
    }
  ]
}
```

`stock` is exposed only as `inStock` plus a capped number (for example `"stock": 10` means 10 or more) to avoid leaking exact inventory.

> **Status (`built`):** product list and detail work.
>
> - A product is visible only if it is `PUBLISHED`, has an active variant and its category and all parents are active. Otherwise it is not listed and `404` by slug.
> - `minPrice`, `maxPrice`, `inStock` and `onSale` must all be true for the same variant. `inStock=false` and `onSale=false` do not filter.
> - `priceFromCents`, `compareAtFromCents` and price sorting use the cheapest active variant, whatever the filters.
> - An unknown or inactive category or brand gives an empty list. An inactive brand is returned as `null`.
> - `rating` is `{ "average": null, "count": 0 }` until reviews are built (roadmap step 7).

---

## 5. Catalog (admin)

Access: **Staff** (brands, categories, products, variants, media). Deleting is allowed only if nothing depends on the record; otherwise the API returns `409 CONFLICT` and products should be archived instead.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/admin/products` | List all statuses (`status`, `search`, `categoryId`, `brandId`) (`built`) |
| POST | `/admin/products` | Create product with first variant (`built`) |
| GET | `/admin/products/:id` | Full product for editing (`built`) |
| PATCH | `/admin/products/:id` | Update fields, status (`DRAFT`, `PUBLISHED`, `ARCHIVED`) (`built`) |
| DELETE | `/admin/products/:id` | Delete (only without stock history; otherwise archive) (`built`) |
| POST | `/admin/products/:id/variants` | Add variant (`built`) |
| PATCH | `/admin/variants/:id` | Update price, SKU, options, low-stock level, active flag (`built`) |
| DELETE | `/admin/variants/:id` | Delete (only without stock history) (`built`) |
| POST | `/admin/products/:id/images` | Attach an uploaded image (`url`, `alt`, `position`) (`built`) |
| PATCH | `/admin/products/:id/images/reorder` | Body `{ "imageIds": ["..."] }` (`built`) |
| DELETE | `/admin/images/:id` | Remove image (`built`) |
| GET/POST | `/admin/brands` | List, create (`built`) |
| PATCH/DELETE | `/admin/brands/:id` | Update, delete (`built`) |
| GET/POST | `/admin/categories` | List flat, create (`parentId` optional) (`built`) |
| PATCH/DELETE | `/admin/categories/:id` | Update (move), delete (`built`) |
| POST | `/admin/media` | Upload one image, returns `{ "data": { "url": "..." } }` (`built`) |
| CRUD | `/admin/banners` | Home banners |

> **Status (`built`):** admin brands and categories work (roles `MANAGER` and `ADMIN`).
>
> - Brand fields: `name`, `slug`, `description`, `logoUrl`, `isActive`. Category fields: `name`, `slug`, `description`, `imageUrl`, `parentId`, `position`, `isActive`.
> - `slug` is made from the name when left out. Renaming does not change it. A taken slug (or brand name) is `409`.
> - `PATCH` changes only the fields sent. `null` clears `description`, `logoUrl`, `imageUrl` or `parentId`. An empty body is `422`.
> - Lists are not paginated and include inactive records and `productCount` (categories also `childCount`).
> - A parent that is unknown, the category itself, one of its children, or deeper than 10 levels is `422` on `parentId`.
> - Delete returns `204`, or `409` while products (or subcategories) depend on the record.

> **Status (`built`):** admin products and variants work (roles `MANAGER` and `ADMIN`). Images and the upload are described below.
>
> - **List:** `GET /admin/products` returns `{ data, meta }` (`page`, `limit`, newest first) with every status. `search` matches the title, the slug or the SKU of any variant, ignoring case; `%` and `_` are plain text. A row has `id`, `slug`, `title`, `status`, `isFeatured`, `isNew`, `brand`, `category`, `image`, `variantCount`, `totalStock`, `priceFromCents` (cheapest active variant, or `null`) and `lowStock` (an active variant is at or below its `lowStockAt`).
> - **Detail:** `GET /admin/products/:id` returns the product with `brand`, `category`, all `variants` (exact `stock`, inactive ones included) and `images`.
> - **Create:** the product and its first variant are saved in one transaction, so a duplicate SKU leaves no product behind. `status` is `DRAFT` when left out. An unknown `categoryId` or `brandId` is `422` on that field. Errors inside the variant name the field, for example `variant.sku`.
> - **Update:** `PATCH` changes only the fields sent. Renaming does not change the slug. `null` clears `description`, `origin` and `brandId`; `categoryId` cannot be `null`. An empty body is `422`.
> - **Publish:** `status: "PUBLISHED"` needs at least one active variant, otherwise `422` on `status`.
> - **Delete:** `204`, or `409` when any variant has stock history (archive the product instead).

**Variants**

`POST /admin/products/:id/variants` takes the same fields as the `variant` object above and returns the variant with `201`.

> **Status (`built`):**
>
> - `sku` is stored in uppercase (`sage-50` becomes `SAGE-50`), so one SKU cannot exist in two spellings. A taken SKU is `409`.
> - `options` is an object of 1 to 10 short text values, for example `{ "size": "50g" }`. `null` removes it on `PATCH`.
> - `compareAtCents` must be higher than `priceCents`, otherwise `422`. On `PATCH` the new value is checked against the one that stays: raising only the price above the original price is `422` on `priceCents`.
> - `stock` can be sent only when a variant is created. It is saved as a `PURCHASE` stock movement made by the staff member. `PATCH /admin/variants/:id` has no `stock` field (`422`): stock changes only through a stock movement (section 10).
> - A published product keeps at least one active variant: switching off the last one is `422` on `isActive`, deleting it is `409`.
> - Deleting the only variant of a product is `409`. A variant with stock history cannot be deleted (`409`): switch it off with `isActive: false`.

**Images and upload**

Two steps: upload the file, then attach the address it returns to a product.

> **Status (`built`):**
>
> - `POST /admin/media` takes `multipart/form-data` with one image in the field `file` and returns `201` with `{ "data": { "url": "..." } }`. The file is stored in S3 under a new random name.
> - The file is checked by its content, not by its name or the `Content-Type` the client sends. Only JPEG, PNG and WebP are accepted (an SVG can carry scripts, so it is not). Anything else, an empty file or a missing `file` field is `422` on `file`. Over 5 MB is `413`. Without a configured bucket the answer is `503`; an S3 failure is `502`.
> - `POST /admin/products/:id/images` takes `{ "url", "alt"?, "position"? }` and returns the image with `201`. `url` must be an address that `POST /admin/media` returned; any other address is `422` on `url`. `position` counts from 0 and puts the image there (the others move down); left out, or past the end, the image goes last. The same image twice on one product is `409`. A product has at most 10 images (`422`).
> - `PATCH /admin/products/:id/images/reorder` takes `{ "imageIds": [...] }`. The list must name every image of the product exactly once, otherwise `422` on `imageIds`. It returns the images in the new order. The first image is the main image in lists and on the product page.
> - `DELETE /admin/images/:id` returns `204` and closes the gap in the positions. The file is deleted from S3 only when no other product image, brand logo or category image uses the address. If S3 cannot delete it the answer is still `204` (the file stays and is logged).
> - Deleting a product also deletes the files of its images, unless the product cannot be deleted (`409`).

**POST `/admin/products`**

```json
{
  "title": "White Sage Bundle",
  "slug": "white-sage-bundle",
  "description": "Hand-bundled white sage.",
  "origin": "California",
  "categoryId": "c2e1...",
  "brandId": "b7aa...",
  "status": "DRAFT",
  "variant": {
    "sku": "SAGE-WH-50G",
    "title": "50 g",
    "priceCents": 590,
    "compareAtCents": 790,
    "weightGrams": 50,
    "stock": 100
  }
}
```

`slug` is optional (generated from the title). Duplicate slug or SKU returns `409`.

---

### Coupons (admin)

Access: **Staff**. Status: `built`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/admin/coupons` | All coupons, newest first (`search`, `page`, `limit`) |
| POST | `/admin/coupons` | Create |
| PATCH | `/admin/coupons/:id` | Change the fields that are sent |
| DELETE | `/admin/coupons/:id` | Delete a coupon that was never used, `204` |

```json
{
  "code": "WELCOME10",
  "type": "PERCENT",
  "value": 10,
  "minSubtotalCents": 2000,
  "maxUses": 100,
  "startsAt": "2027-01-01T00:00:00Z",
  "expiresAt": "2027-02-01T00:00:00Z",
  "isActive": true
}
```

`code`, `type` and `value` are required. `code` is 3 to 32 letters, digits, `-` or `_`, stored in capitals. `value` is a percentage (1 to 100) or cents. `maxUses`, `startsAt` and `expiresAt` can be `null` (no limit). Dates need a time and a time zone. `code` and `type` cannot be changed. A taken code is `409`, and so is deleting a used coupon (deactivate it).

---

## 6. Cart and wishlist

The cart belongs to the logged-in user, or to a guest identified by `X-Cart-Token`. The API creates a guest token on the first `POST /cart/items` and returns it in the response as `guestToken`.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/cart` | Public (token) / Customer | Cart with line totals and availability of every line |
| POST | `/cart/items` | Public (token) / Customer | Add `{ "variantId", "quantity" }` (adds to existing line) |
| PATCH | `/cart/items/:itemId` | Public (token) / Customer | Set quantity |
| DELETE | `/cart/items/:itemId` | Public (token) / Customer | Remove line |
| DELETE | `/cart` | Public (token) / Customer | Empty cart |
| POST | `/cart/merge` | Customer | Merge guest cart (token header) into the user cart after login |
| GET | `/wishlist` | Customer | Wishlist products, newest first |
| PUT | `/wishlist/:productId` | Customer | Add (idempotent), `204` |
| DELETE | `/wishlist/:productId` | Customer | Remove (idempotent), `204` |

**Cart response**

```json
{
  "data": {
    "items": [
      {
        "id": "...",
        "variantId": "...",
        "productId": "...",
        "productSlug": "white-sage-bundle",
        "productTitle": "White Sage Bundle",
        "variantTitle": "50 g",
        "image": "https://...",
        "unitPriceCents": 590,
        "quantity": 2,
        "lineTotalCents": 1180,
        "available": true,
        "availableQuantity": 10
      }
    ],
    "itemCount": 2,
    "subtotalCents": 1180,
    "currency": "EUR",
    "guestToken": "g_8f3a..."
  }
}
```

If requested quantity exceeds stock, the API returns `409 OUT_OF_STOCK` with `details: [{ "variantId", "available" }]`.

> **Status (`built`):** the cart endpoints and the wishlist endpoints work.
>
> - **Who owns the cart.** A request with an access token uses the cart of that user, and `X-Cart-Token` is ignored. A request without one uses the guest cart of the token. A token that is missing, malformed or unknown shows an empty cart (`GET`), and a `POST /cart/items` then makes a new cart with a new token. The token is made by the API (256 random bits) and a token sent by a client is never adopted. An invalid or expired access token is `401`, never treated as a guest, so the client refreshes it. A line of another cart, or an unknown id, is `404`; a malformed id is `400`.
> - **Adding.** `quantity` is the number of units to add (1 to 99) and is added to the line of that variant. The total of a line is at most 99 (`422` on `quantity`). A variant that is switched off, or in a product that is not published, is `404`. More than the stock is `409 OUT_OF_STOCK`; `available` in `details` is at most 10, like `stock` in the product detail. `PATCH` sets the total of the line (1 to 99); to remove a line use `DELETE`. Both return the whole cart.
> - **Prices and availability.** A line always shows the current price. A line that cannot be bought now (variant off, product not published, or stock below the quantity) stays in the cart with `available: false`, and `availableQuantity` says how many can be bought (0 to 10). `subtotalCents` counts only the available lines, and `itemCount` counts the units of all lines. `DELETE /cart` removes the lines and keeps the cart and its guest token.
> - **Merge.** `POST /cart/merge` needs an access token and the guest token in `X-Cart-Token`. It adds the guest lines to the customer's lines, deletes the guest cart and returns the cart plus `adjustments: [{ variantId, requested, added }]` for every line that could not be added in full. It never fails on stock and never lowers a quantity the customer already had. It is safe to repeat; with no usable token it just returns the customer's cart.
> - **Wishlist.** `GET /wishlist` lists the saved products in the shape of the product list, plus `addedAt`, newest first. `PUT` is `204` also when the product is already saved, and `404` for a product a visitor cannot see. `DELETE` is `204` also when it was not saved. A saved product that is hidden later is not listed but stays saved. At most 200 products: the next one is `409 WISHLIST_LIMIT_REACHED`. A guest gets `401`.

---

## 7. Checkout and orders

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/coupons/validate` | Public (token) / Customer | Check a code against the current cart |
| POST | `/checkout/quote` | Public (token) / Customer | Totals (shipping, discount, tax) without creating an order |
| POST | `/checkout` | Public (token) / Customer | Create order and start payment |
| GET | `/orders` | Customer | Own orders (`status`, pagination) |
| GET | `/orders/:number` | Customer | Own order details |
| POST | `/orders/:number/cancel` | Customer | Cancel while `PENDING_PAYMENT` |
| GET | `/track-order` | Public | Query `number` and `email`; limited status info |
| GET | `/admin/orders` | Staff | All orders (`status`, `from`, `to`, `search`) |
| GET | `/admin/orders/:id` | Staff | Full order with payments and history |
| PATCH | `/admin/orders/:id/status` | Staff | Change status, optional tracking info |
| PATCH | `/admin/orders/:id/tracking` | Staff | Correct the carrier or tracking number of a shipped order |
| POST | `/admin/orders/:id/refund` | Admin | Refund the whole payment |

> **Status:** `/coupons/validate`, `/checkout/quote`, `POST /checkout`, `GET /orders`, `GET /orders/:number`, `POST /orders/:number/cancel`, `GET /track-order` and the four `/admin/orders` routes are `built`.

**POST `/checkout/quote`** takes `{ "couponCode": "WELCOME10" }` (optional) and uses the cart of the caller.

```json
{
  "data": {
    "items": [],
    "currency": "EUR",
    "coupon": { "code": "WELCOME10", "type": "PERCENT", "value": 10 },
    "subtotalCents": 2000,
    "discountCents": 200,
    "shippingCents": 500,
    "taxCents": 396,
    "totalCents": 2696
  }
}
```

`items` are the cart lines (section 6). Tax and the free shipping limit use the subtotal after the discount; shipping is not taxed. A quote saves nothing and does not count the coupon as used.

**POST `/coupons/validate`** takes `{ "code": "WELCOME10" }` and returns `{ "code", "type", "value", "discountCents" }`.

| Case | Answer |
| --- | --- |
| Empty cart | `400 EMPTY_CART` |
| A line that cannot be bought | `409 OUT_OF_STOCK` with `details: [{ variantId, available }]` |
| Unknown, switched off or not yet started code | `422 INVALID_COUPON` |
| Used up, or cart below the minimum (`details: [{ minSubtotalCents }]`) | `422 INVALID_COUPON` |
| Expired code | `422 COUPON_EXPIRED` |

**POST `/checkout`** (`built`) turns the caller's cart into an order. It is open to guests (`X-Cart-Token`) and to customers (Bearer token).

```json
{
  "email": "anna@example.com",
  "shippingAddress": {
    "fullName": "Anna Owner",
    "line1": "1 Main Street",
    "city": "Berlin",
    "postalCode": "10115",
    "country": "DE"
  },
  "couponCode": "WELCOME10",
  "paymentProvider": "STRIPE",
  "note": "Please ring the bell"
}
```

| Field | Rule |
| --- | --- |
| `email` | Required for a guest. A customer's account email is the default |
| `shippingAddress` or `shippingAddressId` | One of the two is required. `shippingAddressId` is a saved address of the customer; a guest has none (`404`). `shippingAddress` has `fullName`, `line1`, `city`, `postalCode`, `country` and optional `phone`, `line2`, `region`. Sending both is `422` |
| `billingAddress` or `billingAddressId` | Same rules. Left out, the order is billed to the shipping address |
| `couponCode` | Optional |
| `paymentProvider` | `STRIPE` for now. `PAYPAL` is added with its integration |
| `note` | Optional, at most 500 characters |

The server does everything in **one transaction**, with the cart locked: it re-reads the cart, takes the stock, counts the coupon, saves the order with copies of the items and addresses, the payment (`PENDING`) and the stock history (`SALE`), and empties the cart. Prices are the ones at that moment, so the order can differ from an earlier quote if the shop changed a price. If anything fails, nothing is saved. Rate limit: 10 per minute per IP.

| Case | Answer |
| --- | --- |
| Empty cart (also a second request for the same cart) | `400 EMPTY_CART` |
| A line cannot be bought, or the stock went while paying | `409 OUT_OF_STOCK` with `details: [{ variantId, available }]`; nothing is saved |
| Code unknown, used up or below its minimum | `422 INVALID_COUPON` (expired: `422 COUPON_EXPIRED`); nothing is saved |
| Payments are not set up (no Stripe key) | `503 PAYMENTS_UNAVAILABLE`, answered before anything is taken |
| Stripe cannot start the payment | `502 PAYMENT_PROVIDER_ERROR`. The order is cancelled at once: stock and coupon use come back and **the cart is restored**, so the customer can try again |
| No shipping address, no email for a guest, or both an id and an address | `422` on the field |
| Saved address of someone else, or a saved address from a guest | `404` |

Response `201`:

```json
{
  "data": {
    "order": {
      "number": 1042,
      "status": "PENDING_PAYMENT",
      "email": "anna@example.com",
      "currency": "EUR",
      "subtotalCents": 2000,
      "discountCents": 200,
      "shippingCents": 500,
      "taxCents": 396,
      "totalCents": 2696,
      "placedAt": "2026-12-15T10:00:00.000Z",
      "items": [
        { "productTitle": "White Sage", "variantTitle": "50 g", "sku": "SAGE-50", "unitPriceCents": 1000, "quantity": 2, "totalCents": 2000 }
      ]
    },
    "payment": { "provider": "STRIPE", "status": "PENDING", "clientSecret": "pi_3Q..._secret_..." }
  }
}
```

The browser passes `clientSecret` to Stripe's SDK (`stripe.confirmPayment`) to take the card. The server saved the Stripe payment id (`providerRef`) on the payment, which is how the webhook finds it. Stripe is asked for the exact `totalCents` of the order, with a key that makes a repeated request safe.

The order becomes `PAID` only when the webhook arrives (see section 8), never because the browser says so. PayPal will add its own field next to `clientSecret`. **Unpaid orders expire:** an order that is not paid within `ORDER_EXPIRY_MINUTES` (default 30) is cancelled automatically, with the note `Not paid within 30 minutes`: its Stripe payment is cancelled (so it can no longer be paid), the stock comes back (`RESERVATION_RELEASE`), the coupon use comes back, and the payment is `FAILED`. A sweep checks every minute, so the real wait is up to a minute longer. If Stripe cannot cancel the payment (for example because the customer is paying at that moment), the order is left alone and checked again. The customer can also cancel it themselves (see **My orders** below).

### My orders

For a logged-in customer, about their **own** orders only (a guest gets `401`). Someone else's order, or a number that does not exist, is `404`: the API never confirms that an order exists. Guests who bought without an account use `/track-order` (below).

**GET `/orders`**: `page`, `limit` (default 20, at most 100) and `status` (one of the order statuses, otherwise `422`). Newest first. Response `200` with `meta`:

```json
{
  "data": [
    { "number": 1042, "status": "PAID", "currency": "EUR", "totalCents": 2696, "itemCount": 3, "placedAt": "2026-12-15T10:00:00.000Z" }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```

`itemCount` is the number of units, not lines.

**GET `/orders/:number`**: the summary fields plus `email`, `subtotalCents`, `discountCents`, `shippingCents`, `taxCents`, `items` (the copies kept at purchase time), `shippingAddress`, `billingAddress`, `note`, `carrier`, `trackingNumber`, `payment` (`{ provider, status }` of the newest attempt, or `null`), `history` (`[{ status, createdAt }]`, each status once, without staff notes or who made the change) and `cancellable`. It never contains anything that can be used to pay, and no internal ids. A number that is not a whole number is `400`.

**POST `/orders/:number/cancel`**: no body. Only while the order is `PENDING_PAYMENT` (`cancellable: true`). The payment is cancelled at Stripe first, so it can no longer be paid; then the stock and the coupon use come back, the payment is `FAILED` and the history gets `CANCELLED`. Rate limit: 10 per minute per IP.

| Case | Answer |
| --- | --- |
| Cancelled | `200` with the order as in the detail |
| Already cancelled (a second click, or the expiry got there first) | `200`, nothing changes |
| Paid, processing, shipped, delivered or refunded | `422 INVALID_STATUS_TRANSITION`; nothing changes |
| The customer is paying at this very moment and Stripe cannot cancel the payment | `409 PAYMENT_IN_PROGRESS`; the order is left as it is. If the payment goes through, it becomes `PAID`; if not, try again |
| Not the customer's order | `404` |

**GET `/track-order?number=1042&email=anna@example.com`**: public, for a visitor who bought without an account (or is not logged in). Both fields are required; the email is compared without regard to case or surrounding spaces. Rate limit: 10 per minute per IP, because each request is a guess at someone's email.

```json
{
  "data": {
    "number": 1042, "status": "SHIPPED", "currency": "EUR", "totalCents": 2696, "itemCount": 3,
    "placedAt": "2026-12-15T10:00:00.000Z",
    "items": [{ "productTitle": "White Sage", "variantTitle": "50 g", "quantity": 2 }],
    "carrier": "DHL", "trackingNumber": "JD0146000012345",
    "history": [{ "status": "PENDING_PAYMENT", "createdAt": "2026-12-15T10:00:00.000Z" }]
  }
}
```

It shows where the order is and what is in it, and nothing personal: no email, no address, no SKU, no payment. The response is sent with `Cache-Control: no-store`. A wrong email and a number that does not exist both answer `404 Order not found`, the same body, so the route cannot be used to find out which numbers exist. Missing or invalid fields (including a number that is not a whole number from 1 to 2147483647, or an unknown field) are `422`; too many requests are `429`. The browser of a guest polls this route after the payment to see the order turn `PAID`.

### Orders (admin)

Roles `MANAGER` and `ADMIN`. A customer gets `403`, a guest `401`.

**GET `/admin/orders`**: every order, newest first, with `meta`. Filters (all optional):

| Query | Meaning |
| --- | --- |
| `page`, `limit` | Default 1 and 20, at most 100 |
| `status` | One of the order statuses, otherwise `422` |
| `from`, `to` | Days like `2026-12-31` (UTC). `from` starts at midnight and `to` includes its whole day. A bad date, or `from` after `to`, is `422` |
| `search` | An order number (`1042` or `#1042`) or part of the customer's email, ignoring case. Up to 100 characters |

```json
{
  "data": [
    { "id": "6f1c...", "number": 1042, "status": "PAID", "email": "anna@example.com", "guest": false,
      "currency": "EUR", "totalCents": 2696, "itemCount": 3, "placedAt": "2026-12-15T10:00:00.000Z", "needsRefund": false }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```

`guest` is true when the order has no account. `itemCount` is units. `needsRefund` is true for a cancelled order that the customer was charged for (see below).

**GET `/admin/orders/:id`** (the `id` is the UUID, not the number; a malformed id is `400`, an unknown one `404`): the summary fields plus `userId`, `couponCode`, the totals, `items` (with `variantId`, which is `null` if the variant was deleted, and `sku`), both addresses, `note`, `carrier`, `trackingNumber`, `updatedAt`, and:

- `payments`: every attempt, oldest first: `id`, `provider`, `status`, `amountCents`, `currency`, `providerRef` (the Stripe payment to look up, for a refund). The raw webhook payload is not included.
- `history`: `[{ status, note, actor, createdAt }]`, oldest first, with the staff notes the customer does not see. `actor` is who made the change, as `{ id, email, name }`: a staff member, or the customer who cancelled their own order. It is `null` when the system made the change (a payment webhook, the 30 minute expiry) or the person's account was deleted since. The customer and `/track-order` views never show it.
- `allowedStatuses`: what staff can choose next. It is the list of buttons for the admin page.
- `refundable`: the refund button (see below).

**Order status flow**

```text
PENDING_PAYMENT -> PAID -> PROCESSING -> SHIPPED -> DELIVERED
PENDING_PAYMENT | PAID | PROCESSING -> CANCELLED
PAID | PROCESSING | SHIPPED | DELIVERED -> REFUNDED   (only by the Stripe refund)
```

| From | Staff can choose |
| --- | --- |
| `PENDING_PAYMENT` | `CANCELLED` |
| `PAID` | `PROCESSING`, `CANCELLED` |
| `PROCESSING` | `SHIPPED`, `CANCELLED` |
| `SHIPPED` | `DELIVERED` |
| `DELIVERED`, `CANCELLED`, `REFUNDED` | nothing |

`PAID` and `REFUNDED` can never be set by hand: they come only from the payment (the webhook), so an order is never paid without money or refunded without a refund. Any other change is `422 INVALID_STATUS_TRANSITION` with the reason in `message`, and nothing changes. Every change is written to `OrderStatusHistory`, with who made it. Unpaid orders are also cancelled automatically after 30 minutes (a sweep inside the API).

**PATCH `/admin/orders/:id/status`**

```json
{ "status": "SHIPPED", "carrier": "DHL", "trackingNumber": "JD0146000012345", "note": "Left warehouse" }
```

`status` is required. `note` (up to 500 characters) is optional; when left out the history gets a short default such as `Order shipped`. `carrier` and `trackingNumber` (up to 100 characters each) are **required to ship** (unless the order already has them) and **refused for any other status** (`422` on the field), so they cannot be overwritten by mistake. Unknown fields and empty strings are `422`. Response `200` with the order as in the detail.

| Case | Answer |
| --- | --- |
| A step on the flow | `200`; the customer sees the new status in `/orders` and `/track-order`. Changing to `SHIPPED` also emails the carrier and tracking number to the customer |
| Ship without carrier or tracking number | `422 VALIDATION_ERROR` on `carrier` or `trackingNumber`; the order is unchanged |
| A step that is not on the flow, the same status again, or `PAID` / `REFUNDED` | `422 INVALID_STATUS_TRANSITION` |
| Cancel a `PENDING_PAYMENT` order | The payment is cancelled at Stripe first; then the stock and coupon use come back (`RESERVATION_RELEASE`) and the payment is `FAILED` |
| Cancel while the customer is paying at that moment | `409 PAYMENT_IN_PROGRESS`; the order is left as it is |
| Cancel a `PAID` or `PROCESSING` order | The stock and the coupon use come back as `RETURN` movements with the staff member's id. The payment stays `CAPTURED`: **refund it in Stripe** |
| Two people cancel at once | One gets `200`, the other `422`; the stock comes back once |
| Order not found | `404` |

**PATCH `/admin/orders/:id/tracking`**

```json
{ "trackingNumber": "JD0146000099999", "note": "Typo in the first number" }
```

For a wrong carrier or tracking number after the order was shipped. Roles `MANAGER` and `ADMIN`. Send `carrier`, `trackingNumber` or both (up to 100 characters each); a field that is left out keeps its value. `note` (up to 500 characters) is optional. The status does not change. Unknown fields and empty strings are `422`. Response `200` with the order as in the detail.

The history gets one more row, with the order's own status (`SHIPPED` or `DELIVERED`), the actor, and a note that shows the old and the new details, for example `Tracking changed from DHL JD01 to DHL JD02. Typo in the first number`. The customer sees the new details in `/orders` and `/track-order`, each status once, and never that note.

| Case | Answer |
| --- | --- |
| `SHIPPED` or `DELIVERED` | `200`, and the customer gets an email with the new details |
| `PENDING_PAYMENT`, `PAID`, `PROCESSING`, `CANCELLED`, `REFUNDED` | `422 TRACKING_NOT_AVAILABLE` with the reason in `message` (before shipping, tracking is sent with the `SHIPPED` change) |
| Neither `carrier` nor `trackingNumber` sent | `422 VALIDATION_ERROR` on `trackingNumber` |
| The same details that are stored | `422 TRACKING_UNCHANGED`; nothing is written |
| Order not found, or a bad id | `404`, `400` |

**POST `/admin/orders/:id/refund`**

Role `ADMIN` only (a manager gets `403`). Gives the customer the **whole** payment back; there are no partial refunds. Optional body `{ "note": "Arrived broken" }` (up to 500 characters; unknown fields are `422`). Response `200` with the order as in the detail. Rate limit: 30 per minute per IP.

Cancelling a paid order does not move money. The detail shows `needsRefund: true` (and so does the list), and the API logs a warning with the Stripe reference. The same flag appears when a payment arrives for an order that had already expired. This route is what clears it.

| Order | Refund |
| --- | --- |
| `CANCELLED` (charged) | Allowed. The payment becomes `REFUNDED`; the order stays `CANCELLED` (the stock already came back when it was cancelled). The history gets one more row, with status `CANCELLED`, the note and the admin as `actor`, so the refund is not lost. The customer's views show `CANCELLED` once |
| `SHIPPED`, `DELIVERED` | Allowed. The payment becomes `REFUNDED` and the order `REFUNDED`, with the note in the history. The stock does not change: when the goods come back, add a `RETURN` in the inventory |
| `PAID`, `PROCESSING` | `422 REFUND_NOT_AVAILABLE`: cancel the order first, so the stock comes back, then refund it |
| Not paid, or already refunded | `422 REFUND_NOT_AVAILABLE` with the reason in `message`; Stripe is not called |

`refundable` in the detail is true exactly when the route would accept the order now.

Stripe is asked first, with a key made from the payment (`refund-<payment id>`), so a double click or a retry makes one refund. Only after Stripe agrees are the payment and the order saved. If Stripe fails the answer is `502 PAYMENT_PROVIDER_ERROR` and nothing changes, so the same call can be tried again. If Stripe says the payment is already refunded, that counts as done and is saved. When Stripe's `charge.refunded` webhook arrives later, it finds everything already saved and changes nothing.

---

## 8. Webhooks

Called by payment providers, not by the client.

| Method | Path | Verification |
| --- | --- | --- |
| POST | `/webhooks/stripe` | `Stripe-Signature` header with `STRIPE_WEBHOOK_SECRET` over the raw body |
| POST | `/webhooks/paypal` | PayPal webhook signature verification |

**Stripe** is set up in the dashboard (Developers > Webhooks) with the endpoint `https://<api host>/api/v1/webhooks/stripe` and these events: `payment_intent.succeeded`, `payment_intent.payment_failed`, `charge.refunded`. Any other event is accepted and ignored.

| Event | What happens |
| --- | --- |
| `payment_intent.succeeded` | Payment `CAPTURED`, order `PAID`, a status history row, and the confirmation email to the customer (once, however often the event is repeated). The amount and currency must equal the payment's; if not, nothing changes and an error is logged |
| `payment_intent.payment_failed` | Payment `FAILED`. The order **keeps waiting** (`PENDING_PAYMENT`), because the customer can try another card on the same payment. A later success is accepted |
| `charge.refunded` | Only when the **whole** charge is refunded: payment `REFUNDED` and, for a paid, processing, shipped or delivered order, order `REFUNDED`. A partial refund changes nothing. Stock is not returned automatically; staff record a `RETURN` |

| Case | Answer |
| --- | --- |
| Valid event, even one already handled, for an unknown payment, or of a type we ignore | `200 { "received": true }` (not wrapped in `data`) |
| Missing, wrong or altered signature | `400 INVALID_SIGNATURE`; nothing changes |
| No `STRIPE_WEBHOOK_SECRET` | `503 WEBHOOKS_UNAVAILABLE`, so Stripe sends the event again later |
| A database error while applying | `500`, so Stripe sends it again |

The signature is checked over the exact bytes received. The route has no login and no rate limit. Handlers are idempotent: events are applied from the current state of the payment and the order, under a lock on the order, so a repeated, late or simultaneous event does nothing twice. A "failed" that arrives after a success never undoes it. If money arrives for an order that was already **cancelled** (its stock is gone), the payment is recorded `CAPTURED`, the order stays `CANCELLED`, and an error is logged: it must be refunded in Stripe. Each payment keeps a short summary of the last event (ids, amounts, failure code), not the whole payload.

---

## 9. Reviews

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/products/:slug/reviews` | Public | Approved reviews |
| POST | `/products/:slug/reviews` | Customer | Create review `{ "rating": 1-5, "title", "body" }` |
| PATCH | `/me/reviews/:id` | Customer | Edit own review (goes back to moderation) |
| DELETE | `/me/reviews/:id` | Customer | Delete own review |
| GET | `/admin/reviews` | Staff | List (`isApproved`, `productId`) |
| PATCH | `/admin/reviews/:id` | Staff | Approve or reject `{ "isApproved": true }` |
| DELETE | `/admin/reviews/:id` | Staff | Delete |

Rules: one review per user per product (`409` on duplicate); only customers with a delivered order for the product can review (`403` otherwise).

---

## 10. Inventory

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/admin/inventory` | Staff | Variants with stock (`lowStock=true` filter) (`built`) |
| POST | `/admin/inventory/adjust` | Staff | `{ "variantId", "quantity": -3, "type": "ADJUSTMENT", "note": "Damaged" }` (`built`) |
| GET | `/admin/inventory/:variantId/movements` | Staff | Stock history (`built`) |

Stock never changes without a `StockMovement` row. Types: `PURCHASE`, `SALE`, `ADJUSTMENT`, `RETURN`, `RESERVATION_RELEASE`.

> **Status (`built`):** roles `MANAGER` and `ADMIN`.
>
> - **List:** `GET /admin/inventory` returns `{ data, meta }` with one row per variant, lowest stock first: `variantId`, `sku`, `variantTitle`, `productId`, `productTitle`, `productStatus`, `stock`, `lowStockAt`, `isActive` and `lowStock` (an active variant at or below `lowStockAt`). Filters: `lowStock=true` (only those) or `false` (only the others), `productId`, and `search` (SKU, variant title or product title; `%` and `_` are plain text).
> - **Adjust:** `POST /admin/inventory/adjust` returns `201` with `{ "movement": { ... }, "stock": 7 }`, where `stock` is the new total. `quantity` is a whole number that is never 0 (`-3` removes three units, `5` adds five). `type` is `ADJUSTMENT` when left out. Staff can write only `ADJUSTMENT`, `PURCHASE` and `RETURN`; `SALE` and `RESERVATION_RELEASE` belong to orders (`422` on `type`).
> - `PURCHASE` and `RETURN` need a positive `quantity`; to remove stock use `ADJUSTMENT`. An `ADJUSTMENT` needs a `note` (up to 200 characters), because a correction without a reason cannot be audited.
> - The stock stays between 0 and 1,000,000. A change that would leave that range is `422` on `quantity` (for example "Only 2 in stock, so 3 cannot be removed") and nothing is written. Two removals at the same time can never take the stock below 0.
> - An unknown `variantId` is `404`. Stock of an inactive variant or an archived product can be adjusted, for returns.
> - **History:** `GET /admin/inventory/:variantId/movements` returns `{ data, meta }`, newest first. A row has `id`, `type`, `quantity`, `note`, `orderId` and `user` (`id`, `firstName`, `lastName`, or `null` when the user was deleted). It includes the opening stock written when the variant was created.

---

## 11. Content and engagement

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/blog` | Public | Published posts (paginated) |
| GET | `/blog/:slug` | Public | Single post |
| POST | `/newsletter` | Public | Subscribe `{ "email" }` (idempotent) |
| POST | `/contact` | Public | Send message `{ "name", "email", "subject", "message" }` |
| CRUD | `/admin/blog` | Staff | Manage posts |
| GET | `/admin/contact-messages` | Staff | Read messages, mark as read |
| GET/PUT | `/admin/settings/:key` | Admin | Site settings. `shipping` and `tax` are `built`, announcement text is `planned` |

**Settings** (`built`). `PUT` replaces the whole value, so every field is required.

| Key | Body | Default |
| --- | --- | --- |
| `shipping` | `{ "flatRateCents": 500, "freeOverCents": 5000 }` (`freeOverCents: null` turns free shipping off) | `0`, `null` |
| `tax` | `{ "rateBasisPoints": 2200 }` (2200 is 22%) | `0` |

---

## 12. Admin statistics

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/admin/stats/overview` | Staff | Revenue, orders, customers, average order value for a period |
| GET | `/admin/stats/sales?from=&to=&interval=day\|week\|month` | Staff | Sales time series |
| GET | `/admin/stats/customers?from=&to=` | Staff | New customers per interval |
| GET | `/admin/stats/categories?from=&to=` | Staff | Revenue per category |
| GET | `/admin/stats/top-products?limit=10` | Staff | Best sellers |

---

## 13. Health

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | Public | For uptime monitors, not rate limited, own body (no `{ data }`). `built`: `200 { "status": "ok", "db": "up", "redis": "up", "uptime": 1234 }`. `redis` is `"disabled"` when `REDIS_URL` is not set (development and tests); production always has it. PostgreSQL or Redis that does not answer within 2 seconds is `"down"`. Database down: `503` with `"status": "error"`, so a monitor that only checks the status code raises an alert. Only Redis down: `200` with `"status": "degraded"`, because orders and payments still work and the emails wait. Alert on `"redis": "down"` in the body (decision 78) |
| GET | `/` | Public | API info: `{ "name": "Sathrang API", "version": "v1", "environment": "development" }` |

---

## 14. Role matrix

| Area | Public | Customer | Manager | Admin |
| --- | :---: | :---: | :---: | :---: |
| Browse catalog, blog, banners | yes | yes | yes | yes |
| Cart (guest or own) | yes | yes | yes | yes |
| Checkout (quote, coupon check, order) | yes | yes | yes | yes |
| Own orders, addresses, wishlist, reviews | no | yes | yes | yes |
| Manage catalog, inventory, orders, review moderation | no | no | yes | yes |
| Manage users, settings | no | no | no | yes |
| Statistics | no | no | yes | yes |

## 15. Changing this API

1. Branch `docs/` or `feature/` with the change.
2. Update this file and the Swagger decorators in the same pull request.
3. Backward-incompatible change: add a new version or announce it in the pull request description.