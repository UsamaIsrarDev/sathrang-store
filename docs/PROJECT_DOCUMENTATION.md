# Project Documentation

The map of all documentation for Sathrang Store: what exists, where it lives, who it is for, and the rules for keeping it correct. For a short introduction to the project and how to run it, read the root [README](../README.md) first.

> **Status:** foundation phase. The NestJS scaffold exists in `sathrang-api/` exactly as the Nest CLI generated it, with no custom code yet; everything else is design documentation. Documents are updated in the same pull request as the change they describe.

## 1. Project at a glance

Sathrang Store is a wholesale e-commerce platform for incense, minerals and wellness products: a Next.js storefront and admin panel, a NestJS API, and a PostgreSQL database. The work follows a **backend first** plan: the API is built and tested completely, module by module, before the frontend is built on top of it.

| Part | Folder | Entry document |
| --- | --- | --- |
| Backend | `sathrang-api/` | [sathrang-api/README.md](../sathrang-api/README.md) |
| Frontend | `sathrang-client/` | [sathrang-client/CLIENT.md](../sathrang-client/CLIENT.md) |
| Project level | root and `docs/` | this file, [README](../README.md), [SECURITY.md](../SECURITY.md) |

The roadmap (eight steps from foundation to growth features) is in the root [README](../README.md#roadmap).

## 2. Documentation map

Each document lives next to the code it describes, so the person changing that code finds it immediately.

| Document | Location | Answers the question | Update when |
| --- | --- | --- | --- |
| README | `README.md` | What is this project and how do I run it? How do we use Git? | Setup, roadmap or workflow changes |
| Security policy | `SECURITY.md` | How do I report a vulnerability? What security rules apply to contributors? | A security rule or reporting channel changes |
| Project documentation | `docs/PROJECT_DOCUMENTATION.md` | Where is each document, and what are the rules? | A document is added, moved or removed |
| Backend overview | `sathrang-api/README.md` | How is the backend structured? | A module is added or the stack changes |
| Architecture | `sathrang-api/docs/ARCHITECTURE.md` | How do the parts fit together and why? | A flow, layer rule or major decision changes |
| API reference | `sathrang-api/docs/API.md` | What does each endpoint accept and return? | **Any** endpoint changes |
| Database | `sathrang-api/docs/DATABASE.md` | What tables exist and what rules do they enforce? | The Prisma schema changes |
| Old project reference | `docs/OLD_PROJECT.md` | What did the earlier attempts contain and what went wrong? | Rarely; it is a historical record |
| Frontend overview | `sathrang-client/CLIENT.md` | Stack, routes, folder structure, naming rules | A route or convention changes |
| Frontend architecture | `sathrang-client/docs/FRONTEND.md` | How do rendering, data, auth, cart and checkout work on the client? | Client behaviour changes |
| UI design system | `sathrang-client/docs/UI_DESIGN.md` | Which colours, fonts and components do we use? | A token or shared component changes |
| Page specs | `sathrang-client/docs/PAGES.md` | What does each page show and which endpoints does it call? | A page is added or changed |

### Cross-references

The frontend documents depend on the API reference, so they link to `sathrang-api/docs/API.md`. When an endpoint changes, update `API.md`, and then check `PAGES.md` and `FRONTEND.md` in the same pull request.

## 3. Suggested reading order

| If you want to... | Read |
| --- | --- |
| Understand the project | [README](../README.md), then this file |
| Start backend work | [sathrang-api/README.md](../sathrang-api/README.md), [ARCHITECTURE.md](../sathrang-api/docs/ARCHITECTURE.md), [DATABASE.md](../sathrang-api/docs/DATABASE.md), [API.md](../sathrang-api/docs/API.md), [SECURITY.md](../SECURITY.md) |
| Start frontend work | [CLIENT.md](../sathrang-client/CLIENT.md), [FRONTEND.md](../sathrang-client/docs/FRONTEND.md), [UI_DESIGN.md](../sathrang-client/docs/UI_DESIGN.md), [PAGES.md](../sathrang-client/docs/PAGES.md) |
| Build a new API module | `ARCHITECTURE.md` (layer rules), `DATABASE.md` (models), then update `API.md` |
| Build a new page | `PAGES.md` (spec), `UI_DESIGN.md` (components), `API.md` (endpoints) |
| Know what went wrong before | [OLD_PROJECT.md](OLD_PROJECT.md) |

## 4. Documentation rules

1. **Same pull request.** A change to behaviour, an endpoint, a model or a route updates its document in the same pull request. A change without its document is not finished.
2. **One source of truth.** Each fact lives in one document and others link to it. Do not copy tables between files.
3. **Relative links.** Use relative links so they work on GitHub and locally. Check that links and heading anchors resolve before merging.
4. **No secrets, ever.** No passwords, keys, tokens, connection strings, cluster names, production domains or personal data in any document or example. Use obviously fake values. See [SECURITY.md](../SECURITY.md).
5. **Say what is decided.** Mark plans as `design` or `planned` until built. Record important decisions with the reason in the decision log of [ARCHITECTURE.md](../sathrang-api/docs/ARCHITECTURE.md#10-decision-log) (backend) or [FRONTEND.md](../sathrang-client/docs/FRONTEND.md#14-decision-log-frontend) (frontend).
6. **Diagrams as text.** Use Mermaid in fenced code blocks so diagrams are reviewed like code.
7. **Plain English.** Short sentences, concrete examples, tables for reference material.

## 5. Open decisions and known gaps

Tracked here so they are not forgotten. Remove a row when it is decided and written into the relevant document.

| # | Item | Where it matters | Decide by |
| --- | --- | --- | --- |
| 1 | Hosting for the API, PostgreSQL and Redis | [ARCHITECTURE.md](../sathrang-api/docs/ARCHITECTURE.md#9-environments) | Before the first deployment |
| 2 | Image storage: Cloudinary or AWS S3 | [README](../README.md#tech-stack) | Roadmap step 3 (catalog) |
| 3 | Refresh cookie and domain setup (same parent domain or Next.js proxy) | [FRONTEND.md](../sathrang-client/docs/FRONTEND.md#5-authentication-on-the-client) | Roadmap step 2 (auth) |
| 4 | `GET /me/reviews` is missing from the API | [PAGES.md](../sathrang-client/docs/PAGES.md#6-gaps-found-while-writing-this-document) (G1) | Roadmap step 7 |
| 5 | Public endpoint for announcement text and safe settings | PAGES.md (G2) | Roadmap step 3 or 7 |
| 6 | Staff endpoints to manage coupons, or coupons by seed only | PAGES.md (G3) | Roadmap step 5 |
| 7 | Guest checkout (not in release 1) | [FRONTEND.md](../sathrang-client/docs/FRONTEND.md#7-checkout-flow) | After release 1 |
| 8 | Brand colours, fonts and logo | [UI_DESIGN.md](../sathrang-client/docs/UI_DESIGN.md#12-decisions-to-confirm-with-the-client) | Before roadmap step 4 |
| 9 | Image rights for assets reused from the old project | [OLD_PROJECT.md](OLD_PROJECT.md) | Before any image is committed |

## 6. Glossary

| Term | Meaning |
| --- | --- |
| Variant | A purchasable version of a product (for example a size) with its own SKU, price and stock |
| SKU | Stock keeping unit, a unique code for a variant |
| Slug | Readable unique part of a URL (`white-sage-bundle`) |
| Cents | All money is stored and sent as integer cents plus a currency code |
| Staff | Users with the `MANAGER` or `ADMIN` role |
| Guest token | Identifier that lets a visitor keep a cart without an account; sent as `X-Cart-Token` |
| Order snapshot | Copy of product title, price and address stored on the order so later catalog edits do not change past orders |
| Webhook | A signed request from Stripe or PayPal that tells the API a payment succeeded or failed; the only thing that marks an order paid |
| Reservation | Stock set aside when an order is created, returned if the order is not paid within 30 minutes |
| Access token | Short-lived login token kept in browser memory |
| Refresh token | Longer-lived token in an `httpOnly` cookie, used to get a new access token |