# Page Specifications

What each page of `sathrang-client` shows, which API endpoints it uses, and how it behaves in every state. Use it as the checklist when building a page and as the acceptance test when reviewing one.

> **Status:** design. Endpoints are taken from [API.md](../../sathrang-api/docs/API.md). If a page needs something the API does not offer, it is listed in [section 6](#6-gaps-found-while-writing-this-document) and must be fixed before that page is built.

Related: [FRONTEND.md](FRONTEND.md) (how data, auth and rendering work), [UI_DESIGN.md](UI_DESIGN.md) (components and tokens), [CLIENT.md](../CLIENT.md) (route map).

## How to read a page spec

| Field | Meaning |
| --- | --- |
| **Route** | Path in the App Router |
| **Access** | Public, Customer or Staff/Admin (the API enforces it; see [FRONTEND.md](FRONTEND.md#5-authentication-on-the-client)) |
| **Rendering** | Server Component (SSR with revalidation), static, or client-driven |
| **API** | Endpoints called |
| **Sections** | Blocks on the page, in order |
| **States** | Loading, empty and error behaviour, beyond the defaults in [FRONTEND.md](FRONTEND.md#9-errors-and-loading) |

Every page also has: one `<h1>`, a page title and meta description (`generateMetadata`), skeletons that match the layout, and the accessibility checklist.

---

## 1. Storefront

### 1.1 Home `/`

| | |
| --- | --- |
| Access | Public |
| Rendering | Server Component, revalidate 5 min |
| API | `GET /banners`, `GET /categories`, `GET /brands`, `GET /products?isFeatured=true&limit=8`, `GET /products?isNew=true&limit=8`, `POST /newsletter` |

Sections, in order:

1. **Hero banner carousel** from `/banners`. Real HTML text over the image, first image `priority`. Pause on hover and focus, controls are buttons with labels.
2. **Category tiles** (top-level categories from the tree).
3. **Featured products** row (`ProductCard`, 4 on desktop, horizontal scroll on mobile).
4. **Brands strip** with logos linking to `/brand/[slug]`.
5. **New arrivals** row.
6. **Why choose us** and trust points (static copy from a config file, not from the API).
7. **Newsletter** form (email only). Success replaces the form with a thank-you message.

States: any section whose list is empty is **hidden**, not shown empty. If the whole page fails, show the error boundary.

> **Built so far:** the page with the sections the API can serve today. **Hero:** a heading, one line and a "Shop by category" button that scrolls to the tiles (fixed copy in `config/site.ts`; the banner carousel replaces it when `GET /banners` exists). **Category tiles** (top level of the tree, a name only when a category has no picture), **Featured** and **New arrivals** (8 products each: a sideways scroll on a phone, a grid of four from `lg`), the **brands strip** (logos, or the name when there is no logo, linking to `/brand/[slug]`) and **Why shop with us** (four points, fixed copy in `config/site.ts`, each describing something the shop does today). A list that is empty hides its section; if one of the calls fails the page shows the error page. The page is prerendered and the lists stream in. **Not built yet:** the banner carousel (no `GET /banners`) and the **newsletter** form (no `POST /newsletter`).

### 1.2 Category `/category/[slug]`

| | |
| --- | --- |
| Access | Public |
| Rendering | Server Component for shell and first results, filters are client components writing to the URL |
| API | `GET /categories/:slug`, `GET /products?category=&brand=&minPrice=&maxPrice=&inStock=&onSale=&sort=&page=&limit=20`, `GET /brands` (filter options) |

Sections: breadcrumb (from the API), title and description, **filter panel** (brand, price range, in stock, on sale) in a sidebar on `lg` and a bottom sheet on mobile, **sort select** (`-createdAt`, `price`, `-price`, `title`, `-popularity`), result count, product grid, pagination.

> **Built so far:** breadcrumb, title and description, child categories, sort select, result count, product grid and pagination. Filters (brand, price, in stock, on sale) and the active-filter chips are not built yet. A page past the last page answers with the not-found page.

Behaviour:

- Every filter and sort change updates the query string and keeps the other parameters; changing a filter resets `page` to 1.
- Active filters show as removable chips with a "Clear all" link.
- Unknown slug returns `notFound()`.

States: **empty** results show "No products match these filters" with a Clear filters button. Loading a new page keeps the old grid visible with reduced opacity (`keepPreviousData`).

### 1.3 Brand `/brand/[slug]`

Same as the category page, with `GET /brands/:slug` for the header (logo, description) and `brand=<slug>` fixed in the product query. The brand filter is hidden; a category filter is shown instead.

> **Built so far:** breadcrumb, logo and name, description, result count, sort select, product grid and pagination, with `brand=<slug>` fixed in the query. An unknown or inactive brand, and a page past the last page, answer with the not-found page. The filters are not built yet (the category page has none either), so the category filter comes with them.

### 1.4 Product `/product/[slug]`

| | |
| --- | --- |
| Access | Public (wishlist and review actions need Customer) |
| Rendering | Server Component for content, metadata and JSON-LD; revalidate 1 min. Variant picker, add to cart, wishlist and reviews are client components |
| API | `GET /products/:slug`, `GET /products/:slug/reviews`, `POST /cart/items`, `PUT` and `DELETE /wishlist/:productId`, `POST /products/:slug/reviews` |

Sections:

1. **Gallery:** main image plus thumbnails, keyboard navigable, zoom optional later.
2. **Summary:** brand link, title, rating (links to reviews), `Price` for the selected variant, stock badge, **variant picker**, `QuantityStepper`, **Add to cart** button, wishlist heart.
3. **Details tabs or accordion:** description, origin.
4. **Reviews:** average and count, list (paginated), "Write a review" form for logged-in customers.
5. **Related products:** same category (from `GET /products?category=`, excluding this one).

> **Built so far:** breadcrumb, gallery, summary with price, stock and variant picker (links, `?variant=<sku>`), description, origin, related products, metadata and JSON-LD. Add to cart with a quantity stepper is built (see [1.6](#16-cart-cart-and-cart-drawer)), and so is the wishlist button ("Save to wishlist" / "Saved to wishlist"). Rating and reviews are not built yet. The heart is on this page only; hearts on the product cards of the lists come later.

Behaviour:

- The first in-stock variant is selected by default; the price and stock badge follow the selection. The selected variant is kept in the URL (`?variant=<sku>`) so it can be shared.
- **Add to cart** is disabled for out-of-stock variants. On success the cart drawer opens (there is no separate "Added" line). `409 OUT_OF_STOCK` shows the available quantity inline.
- The review form shows the API's `403` message ("Only customers who received this product can review it") and `409` (already reviewed) as inline alerts. After submitting, it says the review is waiting for approval.
- Wishlist heart for a guest opens the login page with `next` set to this product.

States: no reviews yet shows "Be the first to review". Product with a single variant hides the picker.

### 1.5 Search `/search?q=`

| | |
| --- | --- |
| Access | Public, `noindex` |
| Rendering | Client-driven |
| API | `GET /products?search=`, `GET /search/suggest?q=` (header search box) |

The header search box shows suggestions after 2 characters (debounced 250 ms, up to 8). Enter goes to `/search?q=`. The results page reuses the product grid, sort and pagination from the category page. Empty results show suggestions: popular categories.

> **Built so far:** the box in the header (from `lg`; below `lg` it is at the top of the Menu panel) and the page. The box is a plain form: Enter opens `/search?q=`, also without scripts. The page is **rendered on the server** (not client-driven as planned) so that a result can be shared, reloaded and reached with back and forward, and it reuses the grid, the sort and the pagination of the category page, which keep `q` in their links. The text is tidied (blanks, the NUL character, at most 100 characters, as the API accepts). It shows "Search results for ...", the count, the grid, and for no results the sentence and **Popular categories** (the top level of the tree). No text, or only blanks, shows the empty box. The page is `noindex`. **Not built yet:** the suggestions while typing (no `GET /search/suggest`).

### 1.6 Cart `/cart` and cart drawer

| | |
| --- | --- |
| Access | Public (guest token) or Customer |
| Rendering | Client |
| API | `GET /cart`, `PATCH /cart/items/:itemId`, `DELETE /cart/items/:itemId`, `DELETE /cart` |

Sections: list of `CartLine` (image, title, variant, unit price, `QuantityStepper`, line total, remove), subtotal, note that shipping and tax are calculated at checkout, **Checkout** button, continue shopping link.

States: **empty cart** shows `EmptyState` with a Shop button. A line with `available: false` shows a warning and the Checkout button is disabled until the line is fixed or removed. The drawer shows the same data and is limited to the lines, subtotal and two buttons (View cart, Checkout).

> **Built so far:** the `/cart` page (lines, quantity stepper, remove, subtotal, availability warnings, empty state, Checkout link), **Add to cart** on the product page, the cart link with a count in the shop header, and the guest cart merge after login or registration. **The cart drawer** opens after Add to cart (a panel at the right edge with the lines, the subtotal, View cart and Checkout; changes are made on the cart page, and Checkout is off with the same warning when a line cannot be bought). **The merge notice:** after login or registration, when the guest cart could not be added in full, a notice at the bottom of the page lists each item ("White Sage Bundle (50 g): 2 of 5 added.") and stays until it is dismissed, also after the redirect. Checkout leads to `/checkout` ([1.7](#17-checkout-checkout)).

### 1.7 Checkout `/checkout`

| | |
| --- | --- |
| Access | Public (guest token) or Customer |
| Rendering | Client, `noindex`, no server caching |
| API | `GET /cart`, `GET /me/addresses`, `POST /me/addresses`, `POST /checkout/quote`, `POST /checkout` |

Three steps with an order summary beside them (below on mobile). Flow and rules are in [FRONTEND.md](FRONTEND.md#7-checkout-flow).

| Step | Content |
| --- | --- |
| 1. Address | Saved addresses as selectable cards, "Add new address" form (fields from API address body), a **Billing address** box that is "Same as the delivery address" by default (unticked: a saved address, with the default billing one first, or a typed one), optional order note |
| 2. Review | Lines, coupon field with Apply button, shipping, discount, tax, total (all from `/checkout/quote`; a code is checked with the same call, so there is no separate validate request) |
| 3. Payment | Stripe Payment Element and a **Pay** button with the total. Pressing it places the order (`POST /checkout`) and confirms the payment. PayPal is added later |

States: empty cart redirects to `/cart`. `EMPTY_CART`, `OUT_OF_STOCK`, `INVALID_COUPON`, `COUPON_EXPIRED` and `PAYMENT_FAILED` each show an inline message at the relevant step.

> **Built so far:** all three steps with Stripe, and the order summary beside every step. **Billing:** the order is billed to the delivery address unless "Same as the delivery address" is unticked. A customer then picks a saved address (the default billing address is selected first) or types one; a guest types one. A typed billing address belongs to that order only and is not saved to the account, while a new delivery address is. The review step shows the billing address under the delivery address. The country is chosen from a dropdown of country names, in both addresses. Not built yet: PayPal.

### 1.8 Checkout processing `/checkout/processing?order=<number>` and success `/checkout/success?order=<number>`

Processing polls `GET /orders/:number` every 2 s for up to 60 s. `PAID` goes to success. After 60 s it shows "We are confirming your payment. You will get an email, or check My orders." Success shows order number, summary, and links to the order and to continue shopping. Both pages are `noindex` and refuse to render for another user's order (the API returns `404` or `403`).

> **Built so far:** both pages. A customer reads the order with `GET /orders/:number`. A guest cannot (that route needs a login), so the guest uses `GET /track-order` with the order number and the email, which is kept for the tab in session storage because Stripe sends the browser back with the number only. On another device a guest sees a message and waits for the email. The success page sends an unpaid order back to the processing page. The links to `/account/orders` and `/account/orders/[number]` lead to the account pages (section 3).

### 1.9 Blog `/blog` and `/blog/[slug]`

| | |
| --- | --- |
| Access | Public |
| Rendering | Server Component, revalidate 10 min |
| API | `GET /blog`, `GET /blog/:slug` |

List: cards with image, title, date, excerpt, pagination. Post: title, date, cover image, content, back link. Post content is rendered as sanitised HTML or Markdown (never raw unsanitised HTML). Unknown slug gives `notFound()`.

### 1.10 Static pages

| Route | Content | API |
| --- | --- | --- |
| `/about` | Story, values, certificates (static copy) | none |
| `/contact` | Contact details and form (name, email, subject, message) | `POST /contact` |
| `/track-order` | Form with order number and email; result shows status, carrier and tracking number | `GET /track-order?number=&email=` |
| `/not-found` (404) | Friendly message, search box, popular categories | none |

Forms show success and field errors as described in [FRONTEND.md](FRONTEND.md#8-forms). Track order shows the same generic message for wrong number or wrong email, so it cannot be used to guess orders.

> **Built so far:** `/track-order`. A form with the order number (a leading `#`, as in the email, is accepted) and the email; the answer appears under the form: number, date, status, the status timeline, carrier and tracking number when the order has them, the items (title, variant, quantity) and the total. The API sends no email, address, SKU or prices, so none are shown. A wrong email and an unknown number give the same sentence, and `429` says how long to wait. The answer is kept in the page only, not in the shared query cache, and the page is `noindex`. A logged-in customer is pointed to **See all your orders**, and the success page of a guest who cannot see the order there links here. The header and the footer link to it. **`/about`:** a static page (title, two short paragraphs and three points on what the shop does, from `config/site.ts`; no certificates until there is something to show). **404:** "Page not found" with a short explanation, a search box and **Popular categories** (the top level of the tree). A missing category, brand or product keeps the header and the footer; an address that matches no page adds them itself. **Not built yet:** `/contact` (no `POST /contact` in the API yet).

### Site header and footer

> **Built so far:** the shell of every shop page (the account pages use the same header). **Header:** the logo, a **Log in** or **Account** link (logging out is on the account pages), the cart with its count, and the categories from `GET /categories` under the header from `lg`; a category with children opens a list of them on hover and when the focus is inside it, so it works from the keyboard. Below `lg` a **Menu** button opens a panel with the whole tree and **Track an order**, and a tapped link closes it. The header stays at the top while scrolling. If the categories cannot be read the menu is empty and the page still opens. **Footer:** what the shop is, the top level categories, and the customer links (Track an order, My account, My orders, Wishlist, Cart), with the footer text at 14.1:1 and the muted text at 7.7:1 on the footer colour (AA). **Not built yet:** the announcement bar (gap G2: no public endpoint for the text), the suggestions of the header search box (no `GET /search/suggest`; the box itself is built, see [1.5](#15-search-searchq)), and the links to `/contact` and `/blog`, which come with their pages.

---

## 2. Authentication pages

| Route | Purpose | API | Notes |
| --- | --- | --- | --- |
| `/login` | Log in | `POST /auth/login`, then `POST /cart/merge` | Reads `next` (only same-site paths are accepted). Wrong credentials show one generic message. Links to register and forgot password |
| `/register` | Create account | `POST /auth/register`, then `POST /cart/merge` | Fields: first name, last name, email, password (10+ characters, strength hint), phone and country optional |
| `/forgot-password` | Request reset email | `POST /auth/forgot-password` | Always shows "If that email exists, we sent a link" (the API always returns 204) |
| `/reset-password?token=` | Set new password | `POST /auth/reset-password` | Missing or expired token shows a clear message and a link to request a new one |

All four are `noindex`. A logged-in user opening them is redirected to `/account`. After login, staff go to `/admin` when there is no `next`, customers go to `/account`.

> **Built so far:** all four pages. **Forgot password:** one email field. The answer is always the same, "Check your email" naming the address, so the page cannot be used to find out who has an account. It offers **Send another link** (back to the form with the email still filled in) and a link to log in, and the login page links here. **Reset password:** reads the token from `?token=` once, keeps it in memory and removes it from the address bar and the history, and the route answers with `Referrer-Policy: no-referrer`. Two fields: the new password (10 to 128 characters) and the same again. A missing token, or `400 INVALID_RESET_TOKEN`, shows "This link cannot be used" with a link to request a new one. On success the page says that every device was logged out and links to the login page: a reset logs nobody in, and what this device held (token, cached data) is dropped. **Not built yet:** the redirect of a logged-in user to `/account` (login and register do not have it either; on the reset page it needs a second look, because the link is opened by people who are logged in elsewhere) and the staff redirect to `/admin`.

---

## 3. Customer account (`/account/*`, Customer)

Shared layout: sidebar on desktop, a row of links above the page on a phone (Overview, Orders, Addresses, Wishlist, Reviews, Profile). All pages are client-rendered and `noindex`.

| Route | Content | API |
| --- | --- | --- |
| `/account` | Greeting, latest 3 orders, default address, quick links | `GET /me`, `GET /orders?limit=3`, `GET /me/addresses` |
| `/account/orders` | Orders table or cards: number, date, total, `OrderStatusBadge`; filter by status; pagination | `GET /orders?status=&page=` |
| `/account/orders/[number]` | Items with snapshots, addresses, totals, status timeline, tracking, **Cancel order** while `PENDING_PAYMENT` (confirmation modal) | `GET /orders/:number`, `POST /orders/:number/cancel` |
| `/account/addresses` | List, add, edit, delete, set defaults | `GET`, `POST`, `PATCH`, `DELETE /me/addresses` |
| `/account/wishlist` | Product grid with remove and add to cart | `GET /wishlist`, `DELETE /wishlist/:productId`, `POST /cart/items` |
| `/account/reviews` | The customer's reviews with edit and delete; edited review returns to moderation | see gap G1 |
| `/account/profile` | Edit name, phone, country; change password; log out of all devices | `PATCH /me`, `POST /auth/change-password`, `POST /auth/logout-all` |

States: no orders shows "No orders yet" with a Start shopping link. Deleting an address that is the default asks the user to pick a new default first.

> **Built so far:** the shell, the overview, the orders list, the order detail, the addresses, the profile and the wishlist. The shell guards every account page in its layout: nothing is decided until the session is restored, then a visitor goes to `/login?next=...` and comes back after logging in. The menu lists only pages that exist, and a link is added when its page is built. **Overview:** `/account` greets the customer and shows the latest 3 orders and the default address. The two parts load and fail on their own, so one error does not hide the other, and each has an empty state ("No orders yet", "You have no saved address"). When shipping and billing are the same address it is shown once, with both words. **Logout:** Log out on an account page goes to the home page; an expired session still goes to the login page and comes back afterwards. **Orders:** `?status=` and `?page=` are in the address, so back, refresh and a shared link work, and a wrong value falls back to all orders on page 1. Page and status words come from one file (`orders/status.ts`). The list has two empty states, none at all and none for the chosen status. **Order detail:** a number that cannot be an order number, or an order that is not the customer's, shows "We could not find that order" (the API answers `404` for both). The status timeline shows the whole road for an open order and only what happened for a cancelled or refunded one. The billing address appears only when it differs from the shipping address. **Cancel order** shows while the API says `cancellable` and asks in a `Modal` that names the order. A cancelled order does not give the cart back, so the customer adds the items again. **Addresses:** the cards show where an address is the default shipping or billing address. Add and Edit open one form in a `Modal`. A new address leaves out what is blank, a changed one sends `null` to clear a part, and a default flag is sent only when newly ticked. The address that already is a default is shown ticked and locked, because the API refuses `false` on it: a default moves only when another address is made the default (also with the one click buttons on the card). The first address becomes both defaults by itself. A default address cannot be deleted while there are others, and the card says why; the only address can always be deleted. At most 20 addresses, after which Add is off. Delete asks in a `Modal` that names the address, and past orders keep their own copy. **Country:** a dropdown of country names in the address form and the profile (the profile has "No country" to clear it), and the address cards write the country out. **Profile:** the details form shows the name, phone and country, and the email as read only (it cannot be changed yet). Only what changed is sent, a blank phone or country clears it, and saving with no change sends nothing. Change password asks for the current password, the new one (10 or more characters) and the same again; a wrong current password shows under that field, and on success the form is emptied and says that the other devices are logged out (this device stays logged in). Log out of all devices asks first, says that this device is logged out too, and then goes to the home page. **Wishlist:** the saved products as a grid, newest first, each with Add to cart and Remove. A product with one variant goes into the cart at once (quantity 1). With several variants the card says so and links to the product page, so the customer chooses the size, because the list does not say which variant is wanted. A sold out product has Add to cart off. Remove takes effect when the list has been read again, and only that card is busy meanwhile. A product hidden by the shop is not listed but stays saved. At most 200 products. The empty state says how to save one. Reviews are not built yet.

---

## 4. Admin panel (`/admin/*`, Staff or Admin)

Layout: `AdminSidebar` and top bar; no storefront header or footer. Items marked **Admin** are hidden for managers and return a 403 page if opened by URL. Pattern for list pages: filter bar, server-paginated `Table`, row actions, "New" button. Pattern for edit pages: form with a sticky Save bar, unsaved-changes warning, success toast.

| Route | Access | Content | API |
| --- | --- | --- | --- |
| `/admin` | Staff | Period selector, KPI cards (revenue, orders, customers, average order value), sales line chart, revenue per category, top products, new customers | `GET /admin/stats/overview`, `/sales`, `/customers`, `/categories`, `/top-products` |
| `/admin/products` | Staff | Table: image, title, brand, category, status, price from, stock; filters: status, search, category, brand | `GET /admin/products` |
| `/admin/products/new`, `/admin/products/[id]` | Staff | Tabs: **Details** (title, slug, description, origin, category, brand, status), **Variants** (add, edit price, compare-at, SKU, weight), **Images** (upload, alt text, drag to reorder, remove). Delete is allowed only if the product was never ordered; otherwise archive | `POST`, `GET`, `PATCH`, `DELETE /admin/products`, `/admin/products/:id/variants`, `/admin/variants/:id`, `/admin/media`, `/admin/products/:id/images`, `.../images/reorder`, `DELETE /admin/images/:id` |
| `/admin/brands` | Staff | Table with create and edit in a modal | `/admin/brands` |
| `/admin/categories` | Staff | Tree view with create, rename, move (parent select) | `/admin/categories` |
| `/admin/banners` | Staff | Home banners with image, link, order, active toggle | `/admin/banners`, `/admin/media` |
| `/admin/orders` | Staff | Table: number, customer, date, total, status; filters: status, date range, search | `GET /admin/orders` |
| `/admin/orders/[id]` | Staff | Full order, payments, status history; **Change status** form that only offers valid next statuses, with carrier and tracking when `SHIPPED` | `GET /admin/orders/:id`, `PATCH /admin/orders/:id/status` |
| `/admin/inventory` | Staff | Variants with stock, low stock filter, **Adjust stock** modal (quantity, type, note), movement history drawer | `GET /admin/inventory`, `POST /admin/inventory/adjust`, `GET /admin/inventory/:variantId/movements` |
| `/admin/reviews` | Staff | Pending first; approve, reject, delete | `GET /admin/reviews`, `PATCH`, `DELETE /admin/reviews/:id` |
| `/admin/blog` | Staff | Posts table and editor | `/admin/blog` |
| `/admin/messages` | Staff | Contact messages, unread first, mark as read | `GET /admin/contact-messages` |
| `/admin/customers` | **Admin** | Users table, detail with order summary, change role and status | `GET /admin/users`, `GET`, `PATCH /admin/users/:id` |
| `/admin/settings` | **Admin** | Shipping rates, announcement text, other site settings | `GET`, `PUT /admin/settings/:key` |

The order status form uses the transition rules in [API.md](../../sathrang-api/docs/API.md#7-checkout-and-orders), kept in one `allowedNextStatuses()` helper that is only a convenience; the API still rejects invalid transitions with `422`.

---

## 5. Shared page behaviours

| Behaviour | Rule |
| --- | --- |
| `next` redirects | Accepted only when the value starts with `/` and not `//`; anything else is ignored |
| Unsaved changes | Admin forms warn before leaving |
| Destructive actions | Always a confirmation modal that names the item |
| Tables | Sort, filter and page live in the URL; row count per page 20; empty state and loading skeleton |
| Dates | Shown in the user's local time, formatted with `Intl.DateTimeFormat` |
| Titles | `Page name - Sathrang`; product and category pages use their own title |
| Indexing | Public catalog and content indexable; everything else `noindex` ([FRONTEND.md](FRONTEND.md#10-seo)) |

## 6. Gaps found while writing this document

These are mismatches between the pages above and the current API or route map. G4 and G5 are already fixed. Fix the others in the pull request that builds the related feature, and update the matching document.

| # | Gap | Proposed fix |
| --- | --- | --- |
| G1 | No endpoint lists the logged-in customer's own reviews, but `/account/reviews` needs it | Add `GET /me/reviews` to [API.md](../../sathrang-api/docs/API.md#9-reviews) |
| G2 | No public endpoint for the **announcement text** or shipping information, and `/admin/settings/:key` is Admin only | Add `GET /settings/public` returning only safe keys |
| G3 | Resolved: staff manage coupons with `/admin/coupons` | Build the admin page `/admin/coupons` |
| G4 | [CLIENT.md](../CLIENT.md) lists `/checkout` as "Public / Customer", but the API requires Customer | **Fixed** in the same pull request that added this document |
| G5 | CLIENT.md route map misses routes used here: `/reset-password`, `/checkout/processing`, `/checkout/success`, `/account/orders/[number]`, `/account/profile`, `/admin/products/new`, `/admin/products/[id]`, `/admin/orders/[id]`, `/admin/banners`, `/admin/blog`, `/admin/messages` | **Fixed** in the same pull request: route table in CLIENT.md updated |
| G6 | `GET /products` has no way to fetch related products except by category | Accepted for release 1 (category query, exclude current in the client) |

## 7. Build order

Pages are built with the roadmap in the root [README](../../README.md#roadmap), after the matching API module is finished and tested.

| Roadmap step | Pages |
| --- | --- |
| 2. Auth and roles | Login, register, forgot and reset password, account shell, profile |
| 3. Catalog API and admin | Admin shell, products, brands, categories, banners, media |
| 4. Storefront catalog | Home, category, brand, product, search, 404 |
| 5. Cart and checkout | Cart, drawer, checkout, processing, success, addresses |
| 6. Orders and account | Account orders, order detail, track order, admin orders |
| 7. Operations | Inventory, reviews, blog, newsletter, contact, messages, admin dashboard, wishlist |
| 8. Growth | Customers, settings, translations, wholesale pricing |