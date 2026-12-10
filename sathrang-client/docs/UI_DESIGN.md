# UI Design System

The visual rules for `sathrang-client`: tokens, typography, layout, components and states. The goal is one consistent look built from a small set of reusable parts, so a change to a colour or a button is made in **one place**.

> **Status:** proposal. The brand palette and fonts below are a starting point chosen for an incense, minerals and wellness shop. Confirm them with the client before step 4 (`feature/storefront-catalog`), then change only the token values; no component code has to change.

Related: [FRONTEND.md](FRONTEND.md) (architecture), [PAGES.md](PAGES.md) (page specs), [CLIENT.md](../sathrang-client/CLIENT.md) (stack and conventions).

## 1. Principles

1. **Calm and natural.** Warm neutrals, generous white space, large product photography. The products are the colour.
2. **Tokens, not values.** Components use semantic names (`bg-surface`, `text-muted`), never hex codes or raw pixel values.
3. **Few components, many uses.** Pages are assembled from `components/ui` and `components/layout`. A new one-off style needs a reason.
4. **Mobile first.** Design the phone layout first, then enlarge. Most shop traffic is mobile.
5. **Accessible by default.** Contrast, focus and keyboard behaviour are part of every component, not an afterthought.

## 2. Design tokens

Tokens are CSS variables in `src/styles/tokens.css`, mapped into the Tailwind theme. Components never read the raw palette; they read **semantic** tokens. To restyle the shop, edit this file only.

### 2.1 Palette (raw values)

| Name | Hex | Use |
| --- | --- | --- |
| `clay-700` | `#7A3E2B` | Brand primary (earthy terracotta) |
| `clay-800` | `#632F20` | Primary hover and pressed |
| `gold-400` | `#D9A441` | Accent fill (highlights, badges, sale tags) |
| `gold-600` | `#A8761F` | Decorative lines and icons only |
| `sand-50` | `#FBF8F3` | Page background |
| `sand-100` | `#F3EDE4` | Surfaces (cards, panels) |
| `sand-200` | `#ECE6DD` | Neutral badges, skeletons |
| `stone-500` | `#8C8279` | Strong borders, input borders |
| `stone-600` | `#6B635B` | Muted text |
| `stone-700` | `#4A433D` | Secondary text |
| `ink-900` | `#2B2622` | Main text, footer background |
| `green-700` / `green-50` | `#1F6B3A` / `#E7F4EC` | Success |
| `amber-800` / `amber-50` | `#7A4B00` / `#FFF1D6` | Warning |
| `red-700` / `red-50` | `#A32020` / `#FDE8E8` | Error text and background |
| `red-600` | `#B42318` | Destructive button |
| `blue-800` / `blue-50` | `#1B4F8A` / `#E6F0FB` | Info |

### 2.2 Semantic tokens

| Token | Maps to | Used for |
| --- | --- | --- |
| `--color-bg` | `sand-50` | Page background |
| `--color-surface` | `sand-100` | Cards, panels, drawers |
| `--color-surface-raised` | `#FFFFFF` | Modals, dropdowns, inputs |
| `--color-text` | `ink-900` | Body text, headings |
| `--color-text-muted` | `stone-600` | Hints, captions, meta |
| `--color-border` | `sand-200` | Dividers, card borders |
| `--color-border-strong` | `stone-500` | Input and checkbox borders |
| `--color-primary` | `clay-700` | Primary buttons, links |
| `--color-primary-hover` | `clay-800` | Hover and active |
| `--color-on-primary` | `#FFFFFF` | Text on primary |
| `--color-accent` | `gold-400` | Sale badge, highlights |
| `--color-on-accent` | `ink-900` | Text on accent |
| `--color-success`, `-warning`, `-danger`, `-info` | text colours above | Status text and icons |
| `--color-success-bg` (and the other three) | the `-50` colours | Status backgrounds |
| `--color-footer-bg` | `ink-900` | Footer, announcement bar |
| `--color-focus` | `blue-800` | Focus ring |

Tailwind exposes them as `bg-bg`, `bg-surface`, `text-text`, `text-muted`, `border-border`, `bg-primary`, and so on.

### 2.3 Contrast check (WCAG AA)

Calculated for the proposed values. Text needs 4.5:1, borders and icons need 3:1.

| Pair | Ratio | Result |
| --- | --- | --- |
| `text` on `bg` | 14.1 | Pass |
| `text-muted` on `bg` / on `surface` | 5.6 / 5.1 | Pass |
| `on-primary` on `primary` | 8.2 | Pass |
| `primary` text (links) on `bg` | 7.8 | Pass |
| `on-accent` on `accent` | 6.7 | Pass |
| Success, warning, danger, info text on their `-bg` | 5.8, 6.6, 6.4, 7.2 | Pass |
| Footer text and muted footer text on `footer-bg` | 11.6, 6.8 | Pass |
| `border-strong` on `bg` | 3.6 | Pass (UI components) |
| `gold-600` on `bg` | 3.8 | **Fails for text.** Use only for decoration, never for words |

Re-run this table whenever a token value changes.

### 2.4 Typography

| Role | Font | Notes |
| --- | --- | --- |
| Headings | A serif display face (proposal: **Cormorant Garamond** or **Playfair Display**) | Gives the calm, natural tone. Weights 500 and 600 |
| Body and UI | A clean sans (proposal: **Inter** or **Poppins**) | Poppins was used in the old project; Inter is lighter to load |

Load with `next/font` (self-hosted, `display: swap`). Use **two families at most**, and only the weights listed.

| Style | Size (mobile / desktop) | Line height | Weight | Use |
| --- | --- | --- | --- | --- |
| Display | 36 / 56 px | 1.1 | Heading 600 | Hero headline |
| H1 | 30 / 40 px | 1.2 | Heading 600 | Page title (one per page) |
| H2 | 24 / 30 px | 1.25 | Heading 600 | Section title |
| H3 | 20 / 22 px | 1.3 | Heading 500 | Card group, sub-section |
| Body | 16 / 16 px | 1.6 | Body 400 | Default text. Never below 16 px for body on mobile |
| Small | 14 px | 1.5 | Body 400 | Meta, captions, helper text |
| Label | 14 px | 1.4 | Body 500 | Form labels, buttons, badges |
| Price | 18 / 20 px | 1.2 | Body 600 | Product price (tabular numbers) |

Use `font-variant-numeric: tabular-nums` for prices and tables so digits line up.

### 2.5 Spacing, radius, shadow, motion

| Token | Values |
| --- | --- |
| Spacing scale | 4-pixel base: 4, 8, 12, 16, 24, 32, 48, 64, 96. No arbitrary values in components |
| Radius | `sm` 4 px (badges), `md` 8 px (inputs, buttons), `lg` 16 px (cards, modals), `full` (pills, avatars) |
| Shadow | `sm` (cards on hover), `md` (dropdowns), `lg` (modals, drawer). Soft and low contrast |
| Motion | 150 ms for hover and focus, 250 ms for drawers and modals, ease-out. Everything is disabled under `prefers-reduced-motion` |
| Z-index layers | base 0, sticky header 30, dropdown 40, drawer 50, modal 60, toast 70 |

## 3. Layout

| Breakpoint | Min width | Typical layout |
| --- | --- | --- |
| (default) | 0 | One column, 16 px side padding |
| `sm` | 640 px | Two product columns |
| `md` | 768 px | Three columns, tablet navigation |
| `lg` | 1024 px | Four product columns, sidebar filters, full desktop header |
| `xl` | 1280 px | Content max width 1280 px, centred |

- **Container:** max width 1280 px, 16 px padding on mobile, 24 px from `md`, 32 px from `lg`.
- **Product grid:** 2 columns on mobile, up to 4 on desktop, 16 to 24 px gap. Cards in a row have equal height.
- **Page skeleton:** announcement bar, header (logo, search, account, cart), navbar (categories), page content, footer. Admin uses its own layout: top bar and `AdminSidebar`, no storefront header or footer.
- **Mobile navigation:** header collapses to a menu button that opens a full-height drawer with categories. Filters on listing pages open as a bottom sheet.
- **Touch targets:** at least 44 by 44 px.

## 4. Component library (`src/components/ui`)

Every component is built once, supports keyboard use, and has the states in section 5. Build them in this order as the roadmap needs them.

| Component | Variants and notes |
| --- | --- |
| `Button` | `primary`, `secondary` (outline), `ghost`, `danger`; sizes `sm`, `md`, `lg`; `loading`, `disabled`, optional icon; renders `<a>` when given an `href` |
| `IconButton` | Icon only; **requires** `aria-label` |
| `Input`, `Textarea`, `Select` | Label, hint, error message, prefix or suffix slot; error state ties message with `aria-describedby` |
| `Checkbox`, `Radio`, `Switch` | Visible label; native input underneath |
| `QuantityStepper` | Minus, number, plus; min 1; max from stock |
| `Badge` | `neutral`, `success`, `warning`, `danger`, `info`, `accent` (sale) |
| `Card` | Surface with border; optional hover shadow |
| `Modal`, `Drawer`, `BottomSheet` | Focus trap, Escape closes, scroll lock, return focus |
| `Dropdown` / `Menu` | Keyboard arrows, typeahead optional |
| `Tabs`, `Accordion` | Product details, FAQ, admin tabs |
| `Breadcrumb` | From the API breadcrumb, last item not a link |
| `Pagination` | Links with real URLs (`?page=`), not buttons |
| `Toast` | Success, error, info; auto-dismiss 5 s; `role="status"` (errors `role="alert"`) |
| `Skeleton` | Matches the layout of the content it replaces |
| `Spinner` | Inside buttons only |
| `Alert` | Inline message with status colour and icon |
| `EmptyState` | Icon, title, text, action |
| `Rating` | Read-only stars with number and count; input version for reviews |
| `Price` | Formats cents; shows compare-at price struck through and a sale badge |
| `Table` | Admin data table: sortable headers, row selection, responsive scroll |

Layout components (`components/layout`): `AnnouncementBar`, `Header`, `Navbar`, `MobileMenu`, `Footer`, `AdminSidebar`, `PageContainer`.

Feature components (in `features/*/components`) compose these: `ProductCard`, `VariantPicker`, `CartDrawer`, `CartLine`, `CheckoutSteps`, `OrderStatusBadge`, `ReviewList`, `FilterPanel`.

### Key component rules

- **`ProductCard`:** image (fixed aspect ratio 4:5), brand name, title (two lines maximum, then ellipsis), price (`from` price when variants differ), rating, sale badge, out-of-stock label. The whole card is one link; the wishlist heart is a separate button.
- **`Price`:** shows `priceFromCents`; if `compareAtFromCents` is higher, shows it struck through and a **Sale** badge. Never calculates a percentage by hand without rounding to a whole number.
- **`VariantPicker`:** options as buttons (not a dropdown) when there are 5 or fewer; unavailable variants are disabled with a text reason, not just greyed out.
- **`Button` in forms:** one primary button per view. Destructive actions always ask for confirmation in a `Modal`.

## 5. States every interactive element needs

| State | Rule |
| --- | --- |
| Default | Token colours only |
| Hover | Slightly darker or raised; never the only way to see something |
| Focus-visible | 2 px ring in `--color-focus` with 2 px offset; never removed |
| Active / pressed | Darker than hover |
| Disabled | Reduced contrast but the label stays readable; `aria-disabled` and no click |
| Loading | Spinner inside the button, width does not change, button disabled |
| Error | Danger border, icon and text message (not colour alone) |

Pages additionally need **loading** (skeleton), **empty** (EmptyState) and **error** (inline retry) versions, described in [FRONTEND.md](FRONTEND.md#9-errors-and-loading).

## 6. Status colours

Order and stock statuses come from the API. The badge colour is decided in one mapping file (`features/orders/status.ts`), not in each component.

| API value | Label | Badge |
| --- | --- | --- |
| `PENDING_PAYMENT` | Awaiting payment | `warning` |
| `PAID` | Paid | `info` |
| `PROCESSING` | Processing | `info` |
| `SHIPPED` | Shipped | `info` |
| `DELIVERED` | Delivered | `success` |
| `CANCELLED` | Cancelled | `neutral` |
| `REFUNDED` | Refunded | `neutral` |

| Stock | Label | Badge |
| --- | --- | --- |
| `inStock` true | In stock | `success` |
| `inStock` false | Out of stock | `danger` |
| Low (capped stock below 5, once the API exposes it) | Only a few left | `warning` |

Always show the text label next to the colour.

## 7. Imagery and icons

- **Product images:** square or 4:5 source, at least 1200 px on the long side, WebP, white or neutral background. `next/image` with `sizes` set per layout. Every image has meaningful `alt` text entered in the admin.
- **Hero and banners:** loaded from `/banners`, 16:9 on desktop and a separate mobile crop when provided; text is real HTML over the image, never baked into the image.
- **Icons:** one set (proposal: Lucide), imported per icon as React components. Do **not** load an icon font from a CDN (the old project loaded Font Awesome that way). Decorative icons use `aria-hidden`.
- **Image rights:** some old placeholder images came from another shop's template. Check the rights before reusing any (see [OLD_PROJECT.md](OLD_PROJECT.md)).

## 8. Content tone

- Plain, calm and specific. Short sentences. Say what the product is and what it is for.
- Buttons use verbs: "Add to cart", "Place order", "Save address".
- Error messages say what happened and what to do next: "That coupon has expired. Remove it and try again."
- Prices always include currency symbol and two decimals. Shipping and tax are shown before the final pay step.

## 9. Themes and later options

| Topic | Decision |
| --- | --- |
| Dark mode | Not in release 1. Tokens are semantic, so a dark set can be added later without touching components |
| Languages | English first. All text goes through a translation function from the start so the five old locales (`en`, `it`, `fr`, `de`, `es`) can be added in step 8. Allow about 30 percent longer text in layouts (German, Italian) |
| Currency | `formatPrice` uses `Intl.NumberFormat` with the currency from the API; ready for multi-currency in step 8 |
| Right-to-left | Not planned; use logical CSS properties (`ms-`, `me-`, `ps-`, `pe-`) so it stays possible |

## 10. Admin panel styling

- Same tokens and components as the storefront, denser spacing (`md` buttons, 14 px text in tables).
- Left `AdminSidebar` (collapsible on tablet, drawer on mobile), top bar with user menu.
- Tables are the main pattern: server-side pagination, sort, filters, bulk select. Forms use the same `Input` components in a two-column layout from `lg`.
- Charts (Recharts) use the palette: `clay-700`, `gold-400`, `stone-500`, `green-700`; always with labels or a table fallback.
- Destructive actions use the `danger` button and a confirmation modal that names the item.

## 11. Pull request checklist for UI changes

- [ ] Uses tokens and `components/ui`; no hard-coded hex values or one-off pixel values
- [ ] Checked at 360 px, 768 px and 1280 px widths
- [ ] All states covered: hover, focus-visible, disabled, loading, error, empty
- [ ] Keyboard only walk-through done
- [ ] Contrast table (section 2.3) still passes if a token changed
- [ ] Screenshots attached to the pull request
- [ ] New reusable component listed in section 4

## 12. Decisions to confirm with the client

| # | Question | Default if no answer |
| --- | --- | --- |
| U1 | Brand colours and logo (is there an existing brand guide?) | Palette in section 2.1 |
| U2 | Heading and body fonts | Cormorant Garamond and Inter |
| U3 | Dark mode | Not in release 1 |
| U4 | Product photo style (white background or lifestyle) | White or neutral background, 4:5 |
| U5 | Icon set | Lucide |