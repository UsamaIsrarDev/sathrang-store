# Old Sathrang Project: Full Reference

> Archive of the **first attempt** at Sathrang (two earlier GitHub repositories). It exists so nothing learned there is lost.
> The old code is **not** the base of this repository. Only ideas, content and assets are carried over.
> Documentation written from a review of the two repository snapshots on 2026-12-11. Facts that could not be confirmed from code are marked **(unconfirmed)** and need the owner to fill them in.

---

## 1. Summary

| Item | Detail |
| --- | --- |
| Goal | A multi-language e-commerce store for incense, minerals and wellness products |
| Reference shop | https://www.naturaliimport.com (live wholesale site, built with Laravel by another developer) |
| Why two codebases | The other developer finished and launched the Laravel site first; this React/Node build was left incomplete |
| Old repositories | `UsamaIsrarDev/sathrang` (first) and `UsamaIsrarDev/sathrang-ecommerce` (second, newer) |
| Architecture | Two separate apps per repo: `sathrang-ui` (React SPA) and `sathrang-api` (Express REST API) |
| Language | Plain JavaScript (no TypeScript) |
| Database | MongoDB (Atlas cluster, database name `sathrang`) |
| Hosting | Vercel configuration exists for both apps. **(unconfirmed)** which Vercel project and domain were used |
| Status | Incomplete. Home page and catalog UI work; auth, admin and checkout were never finished |
| Decision | Rebuild from scratch in `sathrang-store` with Next.js, NestJS, Prisma and PostgreSQL |

---

## 2. The two old repositories

### 2.1 `sathrang` (older)

Focus: **shopping flow**.

- Orders, reviews, users, products and auth APIs are all mounted in `index.js`.
- Payment routes: Stripe Checkout, Fintecture (sandbox), PayPal (file not working, see section 8).
- Product is a flat document with `category` and `brand` as plain strings.
- Roles are guarded in the router with `ProtectedRoute`: `admin`, `manager`, `user`.
- Admin dashboard, manager dashboard, user dashboard and 10+ admin pages exist.
- Route `/collections/:slug` serves category pages.

### 2.2 `sathrang-ecommerce` (newer)

Focus: **a proper catalog**.

- Adds `Brand`, `Category` (with parent/sub-categories) and `Variant` models plus their CRUD.
- UI re-organised into `WebCom` (storefront), `ClientCom` (customer area) and `AdminCom` (admin).
- Adds an announcement bar, brand pages `/brands/:slug`, category pages `/category/:slug`.
- **Regression:** in `index.js` the auth, reviews, orders and payment routes are commented out.
- **Regression:** in `routes/route.jsx` every admin and account route is commented out, and `ProtectedRoute` is not used.
- There is no `middleware` folder and no upload middleware in this version.

---

## 3. Technology stack

### 3.1 Frontend (`sathrang-ui`)

| Concern | Library / version |
| --- | --- |
| Framework | React 19 (`react`, `react-dom` ^19.0.0) |
| Build tool | Vite ^6.3 with `@vitejs/plugin-react` |
| Routing | `react-router-dom` ^7.5 (route table in `src/routes/route.jsx`) |
| State | React Context only (Auth, Product, Cart, Order, User, Review; newer repo adds Brand, Category, Variant) |
| HTTP | `axios` ^1.9 with a base instance (`api/index.js`) and thin `getReq/postReq/putReq/delReq` helpers (`api/axios.js`) |
| Styling | CSS Modules (`*.module.css` next to every component) plus global `index.css` |
| i18n | `i18next`, `react-i18next`, `i18next-browser-languagedetector`; locales `en`, `it`, `fr`, `de`, `es` (115 lines each); default language `it` |
| Charts | `recharts` ^2.15 (admin dashboards) |
| Notifications | `react-toastify` ^11 |
| Cookies | `js-cookie` (only for the cookie-consent banner, 30 days) |
| Payments (client) | `@stripe/stripe-js`, `@paypal/react-paypal-js`, Google Pay script |
| Storage | `firebase` ^11 (image upload helper `uploadToFirebase.js`) |
| Fonts / icons | Google Fonts (Special Gothic, Poppins), Font Awesome 6 via CDN |
| Lint | ESLint 9 with react-hooks and react-refresh plugins |

### 3.2 Backend (`sathrang-api`)

| Concern | Library / version |
| --- | --- |
| Runtime / framework | Node.js (ES modules, `"type": "module"`), Express ^5.1 |
| Database / ORM | MongoDB with Mongoose ^8.14 |
| Auth | `jsonwebtoken` (1 day tokens), `bcryptjs` for hashing (`bcrypt` is also installed and unused) |
| Uploads | `multer` + `multer-storage-cloudinary` + `cloudinary` |
| Payments | `stripe` ^18.1, Fintecture sandbox over `axios` |
| Other | `cors` (open to all origins), `dotenv`, `uuid`, `nodemon` for dev |
| Dev command | `npm start` runs `nodemon index.js` |
| Default port | `7070` in the env example, `8080` fallback in code |

### 3.3 External services

| Service | Used for | Where |
| --- | --- | --- |
| MongoDB Atlas | Primary database (cluster `osama-israr`, DB `sathrang`) | API `db/dbConnection.js` |
| Cloudinary | Product image storage (folders `sathrang_products` / `sathrang`, max 800x800) | API `middleware/upload.js`, `config/cloudinaryConfig.js` |
| Firebase Storage | Client-side image upload helper | UI `utils/uploadToFirebase.js` |
| Stripe | Card payments through Checkout Sessions in EUR | API `routes/stripePaymentRoute.js`, UI `PaymentMethod` page |
| PayPal | Planned button | UI `PaypalButton` (client id is a placeholder in `index.html`) |
| Google Pay | Planned button | UI `GooglePayButton`, merchant id env var |
| Fintecture | Open-banking pay-by-bank (sandbox) | API `routes/fintectureRoutes.js` |
| Facebook Login | Planned social login | UI `index.html` SDK, API `api/auth/facebook.js` |
| flagcdn / ui-avatars | Country flags, avatar images | UI Header / Profile |

---

## 4. Folder structure

### 4.1 `sathrang` (older)

```text
sathrang/
  sathrang-api/
    api/auth/facebook.js            Facebook login handler (draft)
    config/cloudinaryConfig.js
    constants/enum.js               status message strings
    controllers/                    userCon, authCon, productCon, reviewCon, orderCon
    db/dbConnection.js
    middleware/upload.js            multer + Cloudinary
    models/                         userModel, productModel, orderModel, reviewModel
    routes/                         auth, user, product, review, order,
                                    stripePayment, paypalPayment, fintecture
    utils/jwt.js
    index.js, vercel.json, package.json
  sathrang-ui/
    api/                            axios instance + request helpers
    public/                         ~25 MB of images (see 6.4)
    src/
      components/                   Header, Navbar, Footer, CookieConsent, CustomCursor, GotoTop,
                                    HomeCom/*, UserCom/*, AdminCom/* (charts), AdministrationCom/*,
                                    Account/AccountLayout, common/*
      context/                      Auth, Product, Cart, Order, User, Review
      locales/                      en, it, fr, de, es
      pages/                        Home, Categories, Blogs, ContactUs, TrackOrder, 404,
                                    Account/(Login, Register), User/Dashboard, Manager/Dashboard,
                                    Admin/Dashboard, Administration/(Products, Inventory, Orders,
                                    Customers, Reviews, Profile, Account, Settings, Help),
                                    PaymentGetway/(PaymentMethod, PaymentStatus)
      routes/                       route.jsx, protectedRoute.jsx
      static/                       hard-coded content (hero, collections, nav, footer, home, reviews)
      utils/uploadToFirebase.js
      i18n.js, main.jsx, App.jsx
    cors.json, generateCors.js      Firebase Storage CORS helper
    vercel.json, vite.config.js, index.html
```

### 4.2 `sathrang-ecommerce` (newer)

```text
sathrang-ecommerce/
  sathrang-api/
    constants/enum.js
    controllers/    user, auth, product, review, order, brand, category, varient
    models/         User, Product, Review, Order, Brand, Category, Variant
    routes/         user, product, brand, category, varient (+ auth, review, order,
                    stripe, paypal, fintecture files that are NOT mounted)
    db/, utils/, index.js, vercel.json
  sathrang-ui/
    src/
      components/
        WebCom/       storefront: AnnouncementBar, Header, Navbar, Footer, HeroCom, BrandCom,
                      CategoryCom, ProductCom, ReviewCom, PurposeCom, HomeVideoCom, FootAccount,
                      CookieConsent, GotoTop, CustomCursor, Models/PaymentModel, Common/*
                      (cards, buttons, layouts, image gallery, add-to-cart drawer)
        ClientCom/    customer area: Profile, Orders, Address, Payment, Reviews, Notifications,
                      Settings, DashboardLayout, Common/AccountLayout
        AdminCom/     charts, MessageCom, Product, Common/(ProductForm, ProductTable)
      context/        Auth, Product, Cart, Order, User, Review, Brand, Category, Variant
      pages/
        WebPage/      StaticPage/(Home, Blog, Contact, TrackOrder, 404, PaymentGetway)
                      DynamicPage/(Brand, Category, ProductDetails)
        ClientPage/   Account/(Login, Register), Dashboard
        AdminPage/    Dashboard, Products, Brands, Categories, Variants, Inventory, Customers,
                      Reviews, Account, Profile, Settings, Help, Orders
      static/         adminiSidebar, brands, collection, hero, home, navItems, footItems ...
```

---

## 5. Backend details

### 5.1 API conventions

- Base path per resource: `/api/sathrang-<resource>`.
- Every resource uses the same verb pattern:

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/` | list |
| GET | `/:id` | single |
| POST | `/create-<name>` | create |
| PUT | `/update-<name>/:id` | replace |
| PATCH | `/update-item-<name>/:id` | partial update |
| DELETE | `/delete-<name>/:id` | delete |

- Responses look like `{ status, message, data }`. `message` is one of the long strings in `constants/enum.js`, for example `success - 200 - read data`.
- Status codes are not always correct (create failures return 502, update failures 501).

### 5.2 Mounted routes

| Mount | Older repo | Newer repo |
| --- | --- | --- |
| `/api/auth` (`POST /register`, `POST /login`) | yes | **commented out** |
| `/api/sathrang-users` | yes | yes |
| `/api/sathrang-products` | yes | yes |
| `/api/sathrang-reviews` | yes | commented out |
| `/api/sathrang-orders` | yes | commented out |
| `/api/sathrang-brands` | no | yes |
| `/api/sathrang-categories` | no | yes |
| `/api/sathrang-variants` | no | yes |
| `/api/sathrang-payment/stripe` (`POST /create-checkout-session`) | yes | commented out |
| `/api/sathrang-payment/fintecture` (`POST /create-payment`) | yes | commented out |

### 5.3 Data models (MongoDB)

**User**: `fname`, `lname`, `email` (unique), `password` (bcrypt, pre-save hook), `country` (default `italy`), `role` (default `user`; values used: `admin`, `manager`, `user`).

**Product (older)**: `pid`, `category` (string), `brand` (string), `title`, `rating`, `originalPrice`, `discountedPrice`, `description[]`, `banner[]`, `imgs[]`, `stock`, `reviews[]`.

**Product (newer)**: `title`, `description`, `sku` (unique), `code` (unique), `cost { original, discounted }`, `weight`, `origin`, `stock`, `status` (`draft` | `public`), `category`, `brand`, `variant` (references).

**Category**: `title`, `description`, `poster`, `parentCategory`, `subCategories[]`, `sku`.
**Brand**: `title`, `description`, `poster`, `sku`.
**Variant**: `title`, `description`, `sku`, `brand`, `category`.

**Order**: user reference **or** guest name/email/phone, `oid` (format `ORD-<3 random digits><YYMMDD>`), `products[{ product, quantity }]`, `totalPrice`, `status` (`pending`, `processing`, `shipped`, `delivered`, `cancelled`, `returned`), embedded `shippingAddress`.

**Review**: `user`, `productId`, `comment` (max 1000), `rating` (1 to 5).

### 5.4 Authentication

- Register and login return `{ user, token }`. JWT payload `{ id }`, expiry 1 day.
- The token is **never verified on the server**: there is no auth middleware, so every endpoint is public.
- Role checks exist only in the browser (`ProtectedRoute`).
- Facebook login (`api/auth/facebook.js`) is a draft: it references an undefined `router` and `generateJwt`.

---

## 6. Frontend details

### 6.1 Route table

| Path | Page | Guard (older repo) |
| --- | --- | --- |
| `/` | Home | public |
| `/account/login`, `/account/register` | Auth pages | public |
| `/collections`, `/collections/:slug` | Category listing | public |
| `/product/:slug` | Product details | public |
| `/pages/contact-us` | Contact | public |
| `/pages/journal` | Blog | public |
| `/pages/where's-my-order` | Track order | public |
| `/pages/payment-proceed`, `/payment-status/:status` | Payment | public |
| `/sathrang-admin` | Admin dashboard | admin |
| `/sathrang-administration/profile, products, inventory, customers, reviews, account, settings, help, orders` | Admin pages | admin, manager |
| `/sathrang-administration/manage-users` | User management | admin |
| `/sathrang-product-manager` | Manager dashboard | manager |
| `/account` | Customer dashboard | user |
| `*` | 404 | public |

The newer repo renames some public routes: `/category/:slug`, `/brands/:slug`, `/pages/about-us`.

### 6.2 Client state and session

- Contexts wrap `<App />` in `main.jsx`, nested 6 levels deep (9 in the newer repo).
- Login data is stored in **`sessionStorage`** under `sathrang_user`, `sathrang_token`, `sathrang_user_role`.
- Cart is held in `CardContext` (note the spelling). **(unconfirmed)** whether it persists across reloads.

### 6.3 Layout behaviour

`App.jsx` hides the header, navbar and footer on admin paths and shows extras only on storefront paths: announcement bar (newer), add-to-cart drawer, custom cursor, footer account strip, cookie consent, go-to-top button.

### 6.4 Content and assets

- Storefront content (hero slides, collections, navigation, footer, customer experience, "why choose" blocks) is **hard-coded** in `src/static/*.js`, not loaded from the API.
- `public/assets` is about 25 MB in the older repo: AccountAssets, AsseeninAssets, Collections, FooterAssets, HeaderAssets, HowToUseAssets, PagesBanner, ProductAssets, ProductVerifiedAssets, WhychoosephoolAssets, heroBannerAssets.
- Navigation categories (Incense and Perfumes, Minerals and Jewels, Crafts and Decoration, Baths and Cosmetics, Corporate Gifting) were modelled on naturaliimport.com.
- Several placeholders look copied from another shop template and need replacing: component and asset names such as "WhyChoosePhool", a phool.co video URL, Shopify CDN images and a Melbourne address in the footer.

### 6.5 Language support

Five locales exist (`en`, `it`, `fr`, `de`, `es`). Header shows a country flag switcher. Default `it`. Translation keys are the English sentence itself.

---

## 7. Environment variables (names only)

**Never put values in this file.** Both old repos have a README that contains real values (see section 9).

### API

| Variable | Used for |
| --- | --- |
| `PORT` | Server port |
| `MONGODB_URI` | Atlas connection string |
| `JWT_SECRET_KEY` | Token signing (code has a hard-coded fallback; remove it) |
| `STRIPE_SECRET_KEY` | Stripe server key |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary account (one file reads `CLOUDINARY_NAME` instead: inconsistent) |
| `CLOUDINARY_API_KEY` | Cloudinary |
| `CLOUDINARY_API_SECRET` | Cloudinary |
| `CLIENT_URL` | Stripe success and cancel redirects |

### UI (Vite)

| Variable | Used for |
| --- | --- |
| `VITE_API_URI` | API base URL |
| `VITE_API_URI_FOR_PAYMENT` | Payment API base URL |
| `VITE_STRIPE_PUBLIC_KEY` | Stripe publishable key |
| `VITE_FIREBASE_API_KEY` | Firebase |
| `VITE_GOOGLE_PAY_MERCHANT_ID` | Google Pay |

Local URLs: UI `http://localhost:5173`, API `http://localhost:7070`.

---

## 8. Deployment

| Part | Evidence in code | Notes |
| --- | --- | --- |
| API | `sathrang-api/vercel.json` uses `@vercel/node`, builds `index.js`, routes `/(.*)` to it | Express app exported as default for serverless. Vercel serverless is a weak fit for a long-lived Mongoose connection |
| UI | `sathrang-ui/vercel.json` rewrites every path to `/index.html` | Standard SPA fallback on Vercel |
| Database | `MONGODB_URI` points to a MongoDB Atlas cluster | Database `sathrang` |
| Images | Cloudinary (API uploads) and Firebase Storage (UI uploads) | Two storage systems at once |
| CORS | API: `cors()` allows every origin. `generateCors.js` writes `cors.json` for the Firebase bucket from `VITE_API_URI` | Old `cors.json` allows only `http://localhost:5173` |
| CI / CD | None found | No GitHub Actions, no tests |
| Live URLs | Not present in code | **(unconfirmed)** production and preview domains, Vercel project names, Atlas project |

**To complete by the owner:** list the real Vercel project names, domains, and which branch was deployed.

| Field | Value |
| --- | --- |
| Frontend URL | _to fill_ |
| API URL | _to fill_ |
| Vercel account / team | _to fill_ |
| Atlas project | _to fill_ |

---

## 9. Security findings (action required)

1. **Real secrets are committed** in `sathrang-api/README.md` of both repos: the Atlas connection string with password, the JWT secret, a Stripe test secret key and the Cloudinary API secret. A Firebase web key and Stripe publishable key sit in the UI README. Anyone who can read those repos (and anyone who ever cloned them) has the values.
2. `utils/jwt.js` has a hard-coded fallback JWT secret.
3. `paypalPaymentRoute.js` contains a placeholder Stripe key and invalid ES module syntax.
4. No server-side authentication or authorisation; all CRUD endpoints, including user and order deletion, are open.
5. User `password` is declared `unique`, which makes registration fail when two people choose the same password.
6. Open CORS, no rate limiting, no input validation, no Stripe webhook verification.

**Rotation checklist (do before deleting the old repos):**

- [ ] Change the MongoDB Atlas database user password and remove any `0.0.0.0/0` access rule
- [ ] Roll the Stripe secret key (and restrict the publishable key)
- [ ] Regenerate the Cloudinary API secret
- [ ] Restrict the Firebase API key by domain, or delete the Firebase project if unused
- [ ] Treat the old JWT secret as burned and never reuse it
- [ ] Check Vercel environment variables for the same values

Deleting a repo does **not** remove secrets already cloned or cached, so rotation is mandatory.

---

## 10. Why it stayed incomplete

- The Laravel site by the other developer launched first, so the business moved on.
- The second repo added brands, categories and variants but disabled auth, orders, reviews, payments and every admin route while the data model was being redesigned, and never re-enabled them.
- Mixed concerns (Context for all server data, hard-coded content, two image services, three payment providers) made finishing expensive.

---

## 11. What carries over to the rebuild

| Keep | Drop |
| --- | --- |
| Category and menu structure from naturaliimport.com | Express + Mongoose code |
| Roles: customer, manager, admin | Client-only role checks |
| Brand, Category, Product + Variant idea (variants now belong to a product) | Variant as a separate brand/category collection |
| Order statuses (pending to returned) | Random-digit order ids (use a sequential number) |
| Stripe + PayPal + Google Pay as payment goals | Fintecture sandbox, Facebook SDK (revisit later) |
| Locale files (`en`, `it`, `fr`, `de`, `es`) for phase 4 | React Context as data layer |
| Admin page list: dashboard, products, brands, categories, inventory, customers, reviews, orders, settings | Hard-coded static content |
| Product and hero images worth reusing (clean copyright first) | Firebase Storage (one image provider only) |

Target stack and plan: see the root `README.md`, `sathrang-api/README.md` and `sathrang-client/CLIENT.md`.