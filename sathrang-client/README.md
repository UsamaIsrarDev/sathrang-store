# Sathrang Client

Next.js storefront, customer account area and admin panel for Sathrang.

## Run it

```bash
pnpm install
cp .env.example .env.local   # Windows: copy .env.example .env.local
pnpm dev                     # http://localhost:3000
```

The API (`../sathrang-api`) must run on `API_ORIGIN` (default `http://localhost:4000`).

## Check before a commit

```bash
pnpm typecheck && pnpm lint && pnpm test && pnpm build
```

## Documentation

- [CLIENT.md](CLIENT.md): stack, routes, folder structure, conventions
- [docs/FRONTEND.md](docs/FRONTEND.md): rendering, data, auth, decisions
- [docs/PAGES.md](docs/PAGES.md): page specifications
- [docs/UI_DESIGN.md](docs/UI_DESIGN.md): design system
