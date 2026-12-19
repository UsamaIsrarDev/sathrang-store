# Frontend Architecture

How `sathrang-client` renders pages, loads data, handles auth, cart and checkout. [sathrang-client/CLIENT.md](../CLIENT.md) lists the stack, routes and naming rules; this document explains **how the pieces work together** and why. Read it before adding a page or a feature.

> **Status:** design. Built so far: the shop header and footer, the home page, the API client, login and register, the category listing (`/category/[slug]`), the product page (`/product/[slug]`), the cart and the checkout with Stripe (`/checkout`, `/checkout/processing`, `/checkout/success`), and the account shell with the orders list, the order detail, the addresses, the profile and the wishlist (`/account`, `/account/orders`, `/account/orders/[number]`, `/account/addresses`, `/account/profile`, `/account/wishlist`). Sections are updated in the same pull request that changes the behaviour.

Related: [API.md](../../sathrang-api/docs/API.md) (contract), [ARCHITECTURE.md](../../sathrang-api/docs/ARCHITECTURE.md) (system view), [UI_DESIGN.md](UI_DESIGN.md) (design system), [PAGES.md](PAGES.md) (page specs).

## 1. Principles

1. **The API owns the rules.** The client never calculates a price, stock level, discount or order status that matters. It displays what the API returns.
2. **Server-render what search engines see.** Catalog pages are Server Components. Account and admin pages are client-driven.
3. **Hooks fetch, components render.** A component file never calls `fetch` itself.
4. **One place for each concern.** One API client, one set of design tokens, one set of query keys.
5. **No hard-coded content.** Banners, categories, brands and menus come from the API.

## 2. Rendering strategy

| Route | Rendering | Data source | Cache |
| --- | --- | --- | --- |
| `/` | Server Component | `/banners`, `/categories`, `/brands`, `/products?isFeatured=true`, `/products?isNew=true` | Revalidate every 5 minutes |
| `/category/[slug]`, `/brand/[slug]` | Server Component for the shell and first page of results; filters are client components that update the URL | `/categories/:slug`, `/products?...` | Revalidate every 1 minute |
| `/product/[slug]` | Server Component for content and metadata; the gallery, add-to-cart and reviews are client components; the variant picker is a set of links | `/products/:slug`, `/products/:slug/reviews` | Revalidate every 1 minute |
| `/search` | Server Component inside `Suspense`, `noindex` (the plan was client-driven; the server version gives shareable addresses and reuses the catalog list parts) | `/products?search=`, later `/search/suggest` | No server cache beyond the 1 minute of the catalog |
| `/blog`, `/blog/[slug]` | Server Component | content endpoints | Revalidate every 10 minutes |
| `/about`, `/contact` | Static | none (form posts to the API) | Build time |
| `/cart`, `/checkout`, `/track-order` | Client, `noindex` | `/cart`, `/checkout/*`, `/track-order` | React Query, never cached on the server |
| `(auth)`, `(account)` | Client, `noindex` | `/auth/*`, `/me`, `/orders`, ... | React Query |
| `/admin/*` | Client, `noindex` | `/admin/*` | React Query |

Why account and admin are client-rendered: the access token lives **in browser memory** (see section 5), so a Server Component cannot call a protected endpoint on the user's behalf. Public catalog data needs no token, so it can be rendered on the server and cached.

**Built (category page):** the data part of a catalog page is an async component inside `<Suspense>`, because `cacheComponents` does not allow reading `params` or `searchParams` outside one. The shell is prerendered and the products stream in. A side effect: once streaming has begun the status code cannot change, so an unknown slug or a page past the end shows the not-found page with status `200` and `<meta name="robots" content="noindex">`. Search engines do not index it. Filters, brand pages and the product page follow the same pattern. The server variant of the API client is `src/lib/api/server.ts`; it sends no cookie or token.

Stock and price shown in a cached page can be slightly old. The cart and checkout always re-read from the API, and the API rejects stale quantities with `409 OUT_OF_STOCK`.

## 3. Data layer

```mermaid
flowchart LR
  C[Component] --> H[Feature hook<br/>useProducts, useCart]
  H --> Q[React Query cache]
  H --> F[features/x/api.ts]
  F --> W[lib/api<br/>typed fetch wrapper]
  W --> API[(sathrang-api)]
```

### 3.1 API client (`src/lib/api`)

One wrapper for every request. It:

- Prefixes `NEXT_PUBLIC_API_URL`, sets `Content-Type: application/json`, sends `credentials: "include"` so the refresh cookie travels.
- Adds `Authorization: Bearer <accessToken>` when a token is in memory, and `X-Cart-Token` for guest cart calls.
- Unwraps `{ data, meta }` and returns typed values.
- Converts every failed response into one `ApiError` class with `statusCode`, `error`, `message`, `details`, `requestId` (the shape in [API.md](../../sathrang-api/docs/API.md#error-response)).
- On `401`, calls `POST /auth/refresh` **once** and retries the original request. Concurrent requests that fail at the same moment share the same refresh call (single flight). If the refresh fails, the session is cleared and the user is sent to `/login?next=<current path>`.
- Is the only place that knows the base URL. Server Components use a server variant that skips credentials and uses Next.js fetch caching options (`next: { revalidate }`).

### 3.2 Query keys

Keys come from one factory per feature so invalidation is predictable:

```ts
export const productKeys = {
  all: ["products"] as const,
  list: (params: ProductListParams) => ["products", "list", params] as const,
  detail: (slug: string) => ["products", "detail", slug] as const,
};
```

| Rule | Detail |
| --- | --- |
| Keys include every parameter that changes the result | Filters, sort, page |
| Mutations invalidate by prefix | After `PATCH /cart/items/:id`, invalidate `["cart"]` |
| Stale time | Catalog 60 s, cart and orders 0 s, admin lists 30 s |
| Retries | No retry on `4xx`; two retries on network errors and `5xx` |
| Pagination | `keepPreviousData` so lists do not flash empty while changing page |

### 3.3 Types and validation

- Response types live in `features/<name>/types.ts`, written from [API.md](../../sathrang-api/docs/API.md). When the API changes, the type changes in the same pull request.
- Money is `number` (integer cents) plus `currency`. Only `formatPrice(cents, currency)` turns it into text.
- Forms validate with Zod before sending. The API validates again; its `422 details[]` are mapped back onto form fields by field name.
- Data that comes from outside our API (query string, cookies) is parsed with Zod before use.

## 4. State management

| Kind of state | Where it lives | Example |
| --- | --- | --- |
| Server data | React Query | Products, cart, orders |
| URL state | Search params | Filters, sort, page, search text. Makes pages shareable and back/forward work |
| Form state | React Hook Form | Checkout address, login |
| UI state | `createStore` + `useSyncExternalStore` (`lib/store/create-store.ts`) | Cart drawer open, the merge notice. Mobile menu and toasts when they are built |
| Auth state | In-memory module + React context | Access token, current user |

Rules: never copy server data into Zustand. Never store the access token in `localStorage` or `sessionStorage`. If state can be a URL parameter, make it one.

## 5. Authentication on the client

```mermaid
sequenceDiagram
  participant B as Browser (client app)
  participant API as API
  B->>API: POST /auth/refresh (cookie) on first load
  API-->>B: accessToken (kept in memory) or 401
  B->>API: GET /me with Bearer token
  API-->>B: user and role
  Note over B: AuthProvider exposes user, role, isLoading
```

- **Session restore:** the `useAuth()` hook (React Query key `["auth","me"]`) calls `/auth/refresh`, then `GET /me`. There is no separate `AuthProvider`: the query cache already shares the user. While it loads, protected pages show a skeleton, not the login page (avoids a redirect flash).
- **No route middleware.** The API sets the refresh cookie with `Path=/api/v1/auth`, so a page request such as `/account` never carries it. `/account/*` and `/admin/*` are guarded in their layouts: skeleton while the session is restored, then redirect to `/login?next=...`. The API remains the real security.
- **Role checks in the UI** (`useRole()`, `<RoleGate roles={["ADMIN"]}>`) hide links and show a 403 page. They are cosmetic: the API enforces roles and returns `403`.
- **Logout** calls `POST /auth/logout`, clears the in-memory token, removes the cached data of the user (everything except the `auth` keys), and redirects to `/`. On a guarded page the redirect is made by the guard (see the account notes in section 7).
- **Password reset link:** `/reset-password?token=` carries a secret. The page reads the token once into memory and replaces the address with `/reset-password`, so it is not left in the history, and `next.config.ts` sends `Referrer-Policy: no-referrer` for that route, so it is not passed on in a `Referer` header. A reset ends every session of the user (API), so the page also drops this device's access token and cached user data.
- **Same origin:** `next.config.ts` rewrites `/api/v1/*` to the API, so the refresh cookie is first-party.

## 6. Cart

- The cart is read with `useCart()` (`GET /cart`). It works for guests and customers.
- A guest has a `guestToken` returned by the first `POST /cart/items`. The client stores it in a cookie (`cart_token`, `SameSite=Lax`, 30 days, **not** a secret and never a login token) and the API wrapper sends it as `X-Cart-Token`.
- After login, the client calls `POST /cart/merge`, then deletes `cart_token` and refetches `["cart"]`.
- **Optimistic updates** only for quantity changes and removals; roll back and show a toast on error. Adding an item is not optimistic because stock may reject it.
- `available: false` on a line or `409 OUT_OF_STOCK` shows an inline warning on that line and disables checkout until fixed.
- The cart drawer (an `open` flag in `cart-ui.ts`) and the `/cart` page use the same `useCart()` data.

How it is built (`features/cart/`):

- **One cache entry per owner.** `useCart()` uses the key `["cart", userId | "guest"]` and waits until the session is known, so a customer is never read as a guest. Mutations invalidate the prefix `["cart"]`.
- **Wait for hydration.** `useCart()` also waits for `useHydrated()`. The server HTML has no cart data; a part of the page that hydrates late (inside a Suspense boundary, such as Add to cart) would otherwise start with data, and React does not repair a mismatched attribute like `disabled`, so the button would stay disabled.
- **The token.** `api.ts` reads `cart_token` from `document.cookie` for each request and saves the `guestToken` of every guest cart response, which also replaces a stale token. The merge runs in `useAuthForm` right after the access token is set and before the user is put in the cache; a failed merge never blocks login and keeps the token for the next try.
- **Quantity limits.** The API reports stock up to 10 and no more, so `availableQuantity` or `stock` of 10 means "10 or more" and the stepper then allows up to 99 (the line limit). `409 OUT_OF_STOCK` is shown as "Only N available." from `details[0].available`.
- **A line above the stock** cannot be lowered one step at a time, because the API refuses every quantity above the stock. The first step down lands on the available quantity.
- **Not optimistic yet.** Quantity changes and removals wait for the API and then refetch; optimistic updates are a later refinement.

## 7. Checkout flow

Guests can check out as well as customers ([API.md](../../sathrang-api/docs/API.md#7-checkout-and-orders)). A guest sends `X-Cart-Token` and does not have to log in; a guest who does log in has the cart merged first.

```mermaid
flowchart TB
  A["/checkout"] --> B["Address step<br/>choose or add address"]
  B --> C["Review step<br/>POST /checkout/quote, coupon"]
  C --> D["Pay step<br/>POST /checkout"]
  D --> E{Provider}
  E -->|Stripe| F["Payment Element<br/>confirm with clientSecret"]
  E -->|PayPal| G["PayPal buttons<br/>paypalOrderId"]
  F --> H["/checkout/processing?order=N"]
  G --> H
  H -->|poll GET /orders/:number| I{status}
  I -->|PAID| J["/checkout/success"]
  I -->|still PENDING_PAYMENT after 60s| K["Message: payment is being confirmed, link to My orders"]
```

Rules:

1. Totals shown to the customer always come from `/checkout/quote` or the order response, never from local maths.
2. The **Pay** button is disabled after the first click until the provider answers (prevents double orders). The API is the real guard: it locks the cart, so two clicks make one order.
3. The browser redirect never marks an order as paid. The processing page polls `GET /orders/:number` every 2 seconds for up to 60 seconds, then stops and tells the user to check My orders.
4. Card details are entered only in Stripe's hosted fields. They never touch our code or state.
5. Provider SDKs are loaded only when the payment step needs them, to keep other pages light.
6. On `PAYMENT_FAILED` the user stays on the pay step with a clear message and can retry or change method.

How it is built (`features/checkout/`, `features/orders/`):

- **The order is placed when Pay is pressed.** `POST /checkout` holds stock and empties the cart, so it is not called when the payment step opens. The Payment Element is shown first in deferred mode (`mode: 'payment'` with the total from the quote). Pay then runs `elements.submit()`, `POST /checkout`, and `stripe.confirmPayment` with the `clientSecret`. The amount given to Stripe is only for what it shows: the order is priced by the API.
- **A retry pays the same order.** After the order exists it is kept in `useCheckout`, and a declined card is tried again with the same `clientSecret`. Another Pay does not place another order, and Back to review is hidden.
- **The emptied cart is not a reason to leave.** Once the order is placed, the redirect to `/cart` and the quote refetch are switched off in `useCheckout`; without that the page would send the customer away in the middle of paying.
- **Billing address.** The address step holds both addresses in one form, the billing one under `billing`. The box "Same as the delivery address" is ticked at first and then `POST /checkout` gets no billing field, so the API bills the delivery address. Unticked, a customer picks a saved address (`resolveSelection(..., 'billing')` starts at the default billing address) or types one; a guest types one. A typed billing address is sent inside the order (`billingAddress`) and is not saved, unlike a new delivery address, which is saved first so the order can use its id. `stepSchemaFor` checks the `billing` fields only when one is typed, and `billingFor` drops a billing address that is the same saved address as the delivery one. If the API refuses a typed address, `placeOrderErrorMessage` starts the sentence with "Billing address:" or "Delivery address:", because the API only answers `Validation failed` and names the field as a path (`billingAddress.country`). Going back with Change empties the step, as before, so the billing choice has to be made again.
- **Country is chosen, not typed.** Checkout (delivery and billing), the addresses and the profile use one `CountrySelect`. It lists the 249 codes the API accepts (`lib/countries.ts`, the list of class-validator's `IsISO31661Alpha2`) with English names, and the value is the code. The names are written out in the file, not read from `Intl.DisplayNames`, because a server and a browser with different ICU data would render different text and React would report a mismatch. A test keeps the list at 249 unique, sorted codes. `isCountryCode` is the one rule of the address and profile schemas, so the form cannot send a code the API refuses. Address lines show the country name (`countryName`), and a code that is not known is shown as it is.
- **Double click.** A `useRef` lock stops a second click before React has rendered the disabled button.
- **Totals.** `/checkout/quote` is the only source of totals, with the coupon code in the same request. The API allows 20 quotes a minute, so a quote stays fresh for 30 seconds and window focus does not ask again. The order summary shows on every step.
- **Errors.** Stripe's own sentence is shown only for card and validation errors. Any other error gets a general sentence that says nothing was charged, so no internal text reaches the customer.
- **The result pages.** The browser coming back from Stripe proves nothing, so `/checkout/processing` asks the API every 2 seconds for up to 60 (`useOrderProgress`) and moves to `/checkout/success` when the status is `PAID` or later. A guest finds the order again with the number and the email, kept in session storage for the tab (`order-email.ts`).
- **Stripe is loaded once** by `getStripe()` in `src/lib/stripe.ts`, only when the payment step mounts. Without `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` the step says that card payments are not set up.
- **An expired order does not give the cart back.** The API cancels an order that is not paid in time and returns its stock, but the cart stays empty, so the customer adds the items again.

How the account is built (`features/account/`, `features/orders/`, `features/addresses/`):

- **The guard is in the layout.** `useRequireUser` decides nothing while the session is restored, so a logged-in customer does not see the login page for a moment on reload. Staff may also open the account, because the API gives any logged-in user their own orders.
- **Log out goes home, an expired session goes to login.** Both leave the guard with no user, so the logout sets `['auth','signed-out']` to `true` just before it clears the user, and `useRequireUser` reads it. It sends the customer to `/` only when a user was seen on that page *and* the flag is set, so an old logout from another page, or a session that ran out, still goes to `/login?next=...`. Login and register set the flag back to `false`. `guardRedirect` holds the choice.
- **The overview reuses the lists.** The latest orders are the first 3 rows of the first page of `useOrders` (the same cache entry the orders page uses, so opening it right after costs no request, at the price of reading 10 rows to show 3). The default addresses come from `useAddresses`, the same key as the addresses page and the checkout. The two sections load and fail separately.
- **The menu lists built pages only** (`ACCOUNT_LINKS`), so no link leads to a missing page. `isActiveLink` keeps Overview from being marked on the pages below it.
- **The list lives in the address.** `?status=` and `?page=` are read by `parseOrdersParams`, which treats the address as untrusted input and falls back to the defaults. A new filter starts from page 1. While the next page loads the old rows stay, dimmed (`keepPreviousData`), instead of a spinner.
- **One file for status words and colours** (`orders/status.ts`), used by the filter and the badge. The badge writes the status in words, so colour is never the only signal.
- **Cache keys include the owner.** The list, the checkout read and the full order each have their own key under `['order', ownerId]`, so one person's order is never shown from another's cache. The full order has its own key because the checkout read holds less.
- **Cancelling.** `POST /orders/:number/cancel` answers with the order as it is now, so the page shows it at once and the lists are marked old. `422` (the order moved on) reads the order again, and `409 PAYMENT_IN_PROGRESS` tells the customer that a payment is being taken. Cancelling an order that is already cancelled is a `200`, so a second click is harmless.
- **`Modal`** is built on the browser's `<dialog>` with `showModal()`, which gives the focus trap, Escape, an inert page behind and the return of focus. The component adds the scroll lock, a click outside to close, and a lock that stops closing while something is being saved. A `size` option makes it wider for a form, and a dialog taller than the screen scrolls inside itself, so the buttons of a form stay reachable on a phone.
- **Addresses are one form, sent two ways.** `toCreateBody` leaves out what is blank; `toUpdateBody` sends `null` for it, which clears it. A default flag goes out only when it is newly ticked, because the API answers `422` to `false` on the current default. A disabled checkbox gives no value in React Hook Form, so the schema allows a missing flag.
- **After an address change the list is read again** (`invalidateQueries` is returned, so the mutation stays busy until it is done), because a default moves from one address to another and the old flag must not stay next to an enabled button. The same key feeds the checkout address step. A `404` (deleted elsewhere) also refreshes the list.
- **The profile reads `GET /me` itself.** The user kept for the session (`['auth','me']`) has no phone and no country, and after a login it only holds what the login answered. The profile has its own key `['profile', ownerId]`. After a save the API's answer replaces it, and the name is copied into the session user so the greeting changes at once. `toProfilePatch` sends only what changed and returns `null` for no change, because the API answers `422` to an empty body.
- **Change password** is its own form. The API answers `422` on `currentPassword` for a wrong one (never `401`, which the client reads as an expired token) and on `newPassword` when it equals the current one; both show under their field. The route is limited to 5 a minute, so `429` shows how long to wait. On success the API logs the other devices out and starts a new session for this one, so the access token in memory stays.
- **Log out of all devices** (`POST /auth/logout-all`) ends this session too. `useAuth` gives `signOut` and `signOutAll` the same ending (`endSession`: token cleared, user data removed, signed-out flag set), so the guard sends the customer home in both cases.
- **The cart drawer and the merge notice live in the root layout** (`CartOverlays`, inside `QueryProvider`), so any page can open them. Whether the drawer is open and the notice lines are page state, not server data, so they sit in a store from `createStore` (read with `useSyncExternalStore`; the server and the first render see the start value). We did not add Zustand for two flags. `Drawer` is built on `<dialog>` like `Modal` (focus trap, Escape, inert page, focus back to the button). The drawer's code is loaded the first time it opens (`next/dynamic`), and stays in the page after that (`everOpened`) so closing it can return the focus.
- **Add to cart opens the drawer after the cart is read again.** The hook-level `onSuccess` returns `invalidateQueries`, and TanStack waits for it before the call-level `onSuccess` that opens the drawer, so the new line is already in it.
- **The merge notice** comes from `adjustments` of `POST /cart/merge` (`mergeNoticeLines`). The name of a line is taken from the merged cart; a line that was added not at all may not be there, and then the sentence says "An item". It stays until dismissed or until logout, because login redirects to another page first.
- **The wishlist is one list read once.** `['wishlist', ownerId]` holds the saved products (at most 200, so there are no pages), and both the heart of the product page and the account page read it. `isSaved` answers from it. The heart is off until the list is known, so a click cannot save twice. `PUT` and `DELETE` are idempotent, so a repeated click is harmless. After a change the list is read again and the mutation stays busy until then, like the addresses. A visitor sees a link to `/login?next=/product/<slug>` instead of a button.
- **Add to cart from the wishlist** reads the product (`GET /products/:slug`) when clicked, because the list has no variants. `cartPlan` adds at once only a product with one variant; with several it asks the customer to choose on the product page, and it never picks a size for them. The cart is marked stale like every other add.
- **Delete is blocked in the interface first.** A default address with other addresses has a disabled Delete and the reason beside it. The API's `409 ADDRESS_IS_DEFAULT` and `ADDRESS_LIMIT_REACHED` still have sentences, for two tabs at once.

## 8. Forms

- React Hook Form with a Zod resolver. Schemas live next to the feature (`features/auth/schemas.ts`).
- Server field errors (`422 details`) are set with `setError(field, ...)`; non-field errors appear in an alert above the form.
- Every input has a `<label>`, an error message tied by `aria-describedby`, and the right `autocomplete` and `inputMode`.
- Submit buttons show a loading state and are disabled while sending.
- Passwords: show/hide toggle, minimum 10 characters (same rule as the API).

## 9. Errors and loading

| Situation | Behaviour |
| --- | --- |
| Page data not found (`404`) | `notFound()` renders `not-found.tsx` |
| Unexpected render error | `error.tsx` boundary with a retry button; `requestId` shown in small text when available |
| Query error in a client section | Inline error block with Retry; the rest of the page keeps working |
| Mutation error | Toast with the API `message`; field errors on forms |
| `401` after refresh failed | Redirect to login with `next` |
| `403` | 403 page ("You do not have access") |
| `429` | Toast "Too many attempts, try again in a moment" (honour `Retry-After`) |
| Loading | Skeletons that match the final layout (no layout shift); spinners only inside buttons |
| Empty lists | Dedicated empty state with a next action ("Browse products") |

Never show raw error objects or stack traces to the user.

## 10. SEO

- `generateMetadata` on category, brand, product and blog pages: title, description, canonical URL, Open Graph image.
- **Canonical rule:** filtered or sorted category URLs (`?sort=`, `?brand=`) canonicalise to the plain category URL. Paginated pages (`?page=2`) use a self-referencing canonical so each page stays indexable.
- `app/sitemap.ts` lists categories, brands, products and posts from the API. `app/robots.ts` disallows `/admin`, `/account`, `/cart`, `/checkout`, `/search`.
- Product pages emit JSON-LD (`Product`, `Offer`, `AggregateRating`) from API data; price is converted from cents once, in a helper.
- One `<h1>` per page, meaningful `alt` text from the API, and readable slugs.

## 11. Performance

| Topic | Rule |
| --- | --- |
| Images | `next/image` with explicit `sizes`; remote host in `images.remotePatterns`; hero image uses `priority`, everything else lazy |
| JavaScript | Server Components by default; dynamic import for the cart drawer content, Stripe, PayPal, charts, rich editors |
| Fonts | `next/font` with `display: swap`, two families at most |
| Lists | Paginate (20 per page); admin tables paginate on the server |
| Budgets | Largest Contentful Paint under 2.5 s and Cumulative Layout Shift under 0.1 on a mid-range phone; check with Lighthouse before each release |
| Third-party scripts | Only Stripe and PayPal, only on checkout |

## 12. Accessibility checklist

Applies to every pull request that changes UI:

- [ ] All controls reachable and usable with the keyboard; visible focus ring
- [ ] Modals and the cart drawer trap focus, close on Escape, and return focus to the trigger
- [ ] Colour contrast at least 4.5:1 for text (checked on every theme token)
- [ ] Images have `alt`; decorative images use empty `alt`
- [ ] Form errors are announced (`aria-live` or `role="alert"`)
- [ ] Do not rely on colour alone (stock status also has text)
- [ ] Reduced motion respected (`prefers-reduced-motion`)

## 13. Testing

| Level | Tool | What |
| --- | --- | --- |
| Unit | Vitest | `formatPrice`, Zod schemas, query-key factories, the API wrapper (refresh and retry logic) |
| Component | Testing Library | Forms, variant picker, cart line, role gates. API mocked with MSW |
| End to end | Playwright | Browse, add to cart, login and merge cart, checkout with Stripe test card, admin creates a product |
| Visual / a11y | Playwright + axe | No serious accessibility violations on key pages |

Mock the API at the network layer (MSW), not by mocking hooks, so the real wrapper is tested.

## 14. Decision log (frontend)

| # | Decision | Reason |
| --- | --- | --- |
| F1 | App Router with Server Components for public pages | SEO and speed for the catalog |
| F2 | React Query for server data, Zustand only for UI | Avoid two sources of truth |
| F3 | Access token in memory, refresh in httpOnly cookie | Protects against token theft through XSS (matches [ARCHITECTURE.md](../../sathrang-api/docs/ARCHITECTURE.md#5-authentication-design)) |
| F4 | Filters live in the URL | Shareable links, working back button |
| F5 | Checkout is open to guests | Visitors from adverts can buy without an account |
| F6 | Tailwind with central tokens | One source of truth for themes (see [UI_DESIGN.md](UI_DESIGN.md)) |
| F7 | The browser reaches the API through a Next.js rewrite | First-party cookie, no CORS in the browser |
| F8 | Protected routes are guarded on the client, not by middleware | The refresh cookie is limited to the auth routes |
| F9 | Next.js Cache Components: cached data uses `"use cache"` with `cacheLife`, not a route `revalidate` export | Default of the current Next.js; the times in section 2 stay the same |

Add a row for every important frontend decision, with the reason.