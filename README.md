# Sathrang Store

Full-stack wholesale e-commerce platform for incense, minerals and wellness products. Next.js storefront and admin, NestJS API, PostgreSQL database.

![status](https://img.shields.io/badge/status-in%20development-orange)
![license](https://img.shields.io/badge/license-private-lightgrey)

> **Status:** foundation phase. Nothing here is deployed yet. This repository replaces two earlier attempts (see [docs/OLD_PROJECT.md](docs/OLD_PROJECT.md)).

---

## Table of contents

1. [About](#about)
2. [Tech stack](#tech-stack)
3. [Repository layout](#repository-layout)
4. [Getting started](#getting-started)
5. [Roadmap](#roadmap)
6. [Git workflow](#git-workflow)
7. [Documentation](#documentation)

---

## About

Sathrang is an online shop modelled on the live wholesale site [naturaliimport.com](https://www.naturaliimport.com): categories and brands, product pages with variants, cart and checkout, customer accounts, and an admin area for staff.

| Role | Can do |
| --- | --- |
| Customer | Browse, search, wishlist, order, review, manage profile and addresses |
| Manager | Manage catalog, stock, orders and reviews |
| Admin | Everything a manager can, plus users, settings and reports |

## Tech stack

| Layer | Technology |
| --- | --- |
| Storefront and admin | Next.js (App Router), TypeScript, React Query |
| API | NestJS, TypeScript, class-validator, Swagger |
| Database | PostgreSQL 16 |
| ORM | Prisma 7 |
| Cache and jobs | Redis, BullMQ |
| Payments | Stripe, PayPal |
| Images | Cloudinary or AWS S3 (to be decided) |
| Tooling | pnpm, oxlint (API), ESLint (client), Prettier, Jest, Playwright, GitHub Actions |

## Repository layout

```text
sathrang-store/
  sathrang-api/       NestJS backend            see sathrang-api/README.md
    docs/             backend docs              API, DATABASE, ARCHITECTURE
  sathrang-client/    Next.js frontend          see sathrang-client/CLIENT.md
    docs/             frontend docs             FRONTEND, UI_DESIGN, PAGES
  docs/               project-level docs        PROJECT_DOCUMENTATION, OLD_PROJECT
  docker-compose.yml  PostgreSQL + Redis (added in the foundation step)
  SECURITY.md
  README.md
```

The two apps are independent packages. Each has its own `package.json` and `.env`.

## Getting started

> Commands become available as each step of the [roadmap](#roadmap) is merged.

Requirements: Node.js 24 or newer, pnpm, Docker Desktop.

```bash
# 1. clone
git clone https://github.com/<your-username>/sathrang-store.git
cd sathrang-store

# 2. start PostgreSQL and Redis
docker compose up -d

# 3. API
cd sathrang-api
cp .env.example .env
pnpm install
pnpm prisma generate      # the generated client is not committed
pnpm prisma migrate dev
# set SEED_ADMIN_PASSWORD in .env first (at least 12 characters)
pnpm prisma db seed
pnpm start:dev          # http://localhost:4000

# 4. client (new terminal)
cd sathrang-client
cp .env.example .env.local
pnpm install
pnpm dev                # http://localhost:3000
```

**Secrets:** `.env` files are never committed. Only `.env.example` files with empty or fake values are tracked.

### Local services

`docker compose up -d` starts PostgreSQL 16 and Redis 7 for development only. Both listen on `127.0.0.1` (this computer only) and keep their data in Docker volumes.

| Service | Port | Local defaults (fake, development only) |
| --- | --- | --- |
| PostgreSQL 16 | 5432 | user `sathrang`, password `sathrang_dev_password`, database `sathrang` |
| Redis 7 | 6379 | no password |

| Command | Action |
| --- | --- |
| `docker compose ps` | Show status (both should say `healthy`) |
| `docker compose down` | Stop the services, data is kept |
| `docker compose down -v` | Stop the services and delete all local data |

To change the defaults, set `POSTGRES_USER`, `POSTGRES_PASSWORD` or `POSTGRES_DB` in a `.env` file next to `docker-compose.yml` (it is not committed).

## Roadmap

| Step | Branch | Done when |
| --- | --- | --- |
| 1. Foundation | `chore/project-setup` | API, client, Postgres and Redis start with one command each; seed data loads |
| 2. Auth and roles | `feature/auth` | A customer cannot open any admin page or admin endpoint |
| 3. Catalog API and admin | `feature/catalog-admin` | An admin can create a product with two variants and an image |
| 4. Storefront catalog | `feature/storefront-catalog` | A visitor can find and open any seeded product |
| 5. Cart and checkout | `feature/cart-checkout` | A test payment creates a paid order and reduces stock |
| 6. Orders and account | `feature/orders-account` | Status changes reach the customer by email |
| 7. Operations | `feature/operations` | Inventory, reviews, blog, newsletter, contact, admin charts |
| 8. Growth | `feature/i18n-wholesale` | 5 languages, wholesale pricing, multi-currency |

## Git workflow

We work the way a team would, even when working alone.

### Branches

- `main` is always deployable. **No direct commits** after the initial commit. Protect it on GitHub (Settings, Branches, require a pull request).
- Every change lives on its own short-lived branch created from an up-to-date `main`.

| Prefix | Use for | Example |
| --- | --- | --- |
| `feature/` | new functionality | `feature/product-variants` |
| `fix/` | bug fixes | `fix/cart-total-rounding` |
| `chore/` | tooling, config, dependencies | `chore/eslint-setup` |
| `docs/` | documentation only | `docs/api-readme` |
| `refactor/` | code change without behaviour change | `refactor/order-service` |
| `test/` | tests only | `test/stock-reservation` |
| `hotfix/` | urgent production fix from `main` | `hotfix/payment-webhook` |

Use lowercase and hyphens. Keep names short and specific.

### Commits ([Conventional Commits](https://www.conventionalcommits.org))

```text
<type>(<scope>): <short summary in imperative mood>

[optional body: what and why]
```

Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`.
Scopes: `api`, `client`, `db`, `docs`, or a module name such as `auth`, `cart`.

Examples:

```text
feat(api): add product variants endpoint
fix(client): correct cart total when coupon applied
docs: add old project reference
```

Make small commits that each do one thing. Never commit secrets, `node_modules`, build output or `.env` files.

### Daily flow

```bash
git checkout main
git pull origin main
git checkout -b feature/product-variants

# work, then
git add <files>
git commit -m "feat(api): add product variants endpoint"
git push -u origin feature/product-variants
```

Then on GitHub: open a **pull request** into `main`, review your own diff, check that the build passes, and **squash and merge**. Delete the branch afterwards:

```bash
git checkout main
git pull origin main
git branch -d feature/product-variants
```

### Pull request checklist

- [ ] Title follows Conventional Commits
- [ ] Description says what changed and why, with screenshots for UI changes
- [ ] Linked issue (`Closes #12`)
- [ ] No secrets or debug code
- [ ] Lint, type check and tests pass
- [ ] Docs and `.env.example` updated if needed

### Releases

Tag `main` with semantic versions (`v0.1.0`, `v0.2.0`). Keep a `CHANGELOG.md` once the first release is cut.

## Documentation

Start with [docs/PROJECT_DOCUMENTATION.md](docs/PROJECT_DOCUMENTATION.md): it explains where every document lives and when to update it.

| File | Contents |
| --- | --- |
| [docs/PROJECT_DOCUMENTATION.md](docs/PROJECT_DOCUMENTATION.md) | Documentation map, reading order, rules, open decisions, glossary |
| [docs/OLD_PROJECT.md](docs/OLD_PROJECT.md) | Full reference of the previous attempt: stack, structure, deployment, issues |
| [SECURITY.md](SECURITY.md) | Vulnerability reporting and security rules |
| [sathrang-api/README.md](sathrang-api/README.md) | Backend architecture, modules, database, API rules |
| [sathrang-api/docs/ARCHITECTURE.md](sathrang-api/docs/ARCHITECTURE.md) | System overview, layers, checkout and auth flows, decision log |
| [sathrang-api/docs/API.md](sathrang-api/docs/API.md) | REST API contract between backend and frontend |
| [sathrang-api/docs/DATABASE.md](sathrang-api/docs/DATABASE.md) | PostgreSQL model, ER diagram, constraints, migrations |
| [sathrang-client/CLIENT.md](sathrang-client/CLIENT.md) | Frontend stack, routes, conventions |
| [sathrang-client/docs/FRONTEND.md](sathrang-client/docs/FRONTEND.md) | Rendering, data layer, auth, cart and checkout on the client |
| [sathrang-client/docs/UI_DESIGN.md](sathrang-client/docs/UI_DESIGN.md) | Design tokens, typography, components, accessibility |
| [sathrang-client/docs/PAGES.md](sathrang-client/docs/PAGES.md) | Page specs with API mapping and known gaps |