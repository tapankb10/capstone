# Online Book Bazaar - Capstone Online Bookstore

An e-commerce platform where a customer can browse, select and buy books.

| Layer | Technology |
|---|---|
| Database | PostgreSQL ([`backend/db/schema.sql`](backend/db/schema.sql)) |
| API | Node.js 22 + Express 5, `pg`, JWT session cookie, zod validation ([`backend/`](backend)) |
| UI | React 19 + Vite ([`frontend/`](frontend)) |
| API contract | OpenAPI 3 ([`docs/openapi.yaml`](docs/openapi.yaml)) |
| Data model | [`docs/data-model.md`](docs/data-model.md) (ER diagram + wireframe mapping) |
| Tests | Vitest + Supertest (API, 35 tests), Vitest + Testing Library (UI, 14 tests) |

## Customer journeys implemented

1. **Home / Login** - landing page with available books and categories; register/login; order history with **Buy it again**.
2. **Catalogue** - pick a category, browse brands, search; each book shows a **tentative delivery date**; book page lists **related products**; add to basket.
3. **Basket** - quantity changes, **recommendations based on order history**.
4. **Payment and confirmation** - select/add delivery address, choose payment option (simulated), **redeem gift points**, purchase confirmation message.
5. **Cancel order within 48 hours** - refunds payment, restores stock, returns redeemed points, reverses earned points.

## Quick start (no PostgreSQL needed: in-memory demo)

Requires Node.js 22+. On Windows PowerShell use `npm.cmd` if script execution is disabled.

```bash
# terminal 1 - API on http://127.0.0.1:4000 (data resets on restart)
cd backend && npm install
DEMO_USER_PASSWORD='<choose-a-strong-password>' npm run dev:mem

# terminal 2 - UI on http://127.0.0.1:5173
cd frontend && npm install && npm run dev
```

Log in as `demo@bookstore.example` with the password you chose (the demo user has 250 gift points and two past orders).

## Run with real PostgreSQL

```bash
createdb bookstore                      # or use any PostgreSQL 14+ instance
cd backend && cp .env.example .env      # fill in DATABASE_URL and JWT_SECRET (never commit .env)
npm install && npm run migrate && npm run seed
npm start
```

## Container deployment (local, or OpenShift: ROSA / ROKS)

```bash
export POSTGRES_PASSWORD='...' JWT_SECRET="$(node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))")"
podman login registry.redhat.io
podman-compose up --build               # app on http://127.0.0.1:4000 (serves the built UI)
podman-compose exec app node scripts/migrate.js && podman-compose exec app node scripts/seed.js
```

[`Containerfile`](Containerfile) uses the Red Hat UBI9 Node.js minimal image, runs as non-root (UID 1001) and serves the
built UI from the API. On OpenShift: create secrets for `DATABASE_URL` / `JWT_SECRET`, deploy PostgreSQL (Red Hat
image or operator), build the image (`oc new-build --binary --strategy=docker`), expose with a TLS **Route**,
and set `COOKIE_SECURE=true`, `CORS_ORIGIN=https://<route-host>`, and `HOST` to the pod interface address.

## Tests

```bash
cd backend  && npm test     # 35 API tests (in-memory PostgreSQL emulator)
cd frontend && npm test     # 14 UI tests; `npm run build` for a production build
```

## Security notes

bcrypt password hashing; JWT in an `httpOnly` + `SameSite=Strict` cookie; custom-header CSRF check; helmet headers;
rate limiting on login/register; zod validation on every input; parameterized SQL only; generic error messages;
transactional checkout with atomic stock/points updates; secrets only via environment variables (`.env` is git-ignored);
services bind to `127.0.0.1` by default. Payments are simulated - no card data is accepted or stored.

## Workflow checklist from the brief

- [x] PostgreSQL database - schema, seed data
- [x] Data model designed from wireframes - [`docs/data-model.md`](docs/data-model.md)
- [x] OpenAPI spec - [`docs/openapi.yaml`](docs/openapi.yaml)
- [x] Backend services and UI built with IBM Bob
- [ ] Test cases from an ICA agent - see [`docs/ica-test-generation.md`](docs/ica-test-generation.md) (needs your ICA access)
- [x] Local readiness and deployment (above); cloud deployment steps for ROSA/ROKS (needs your cluster access)
- [ ] Push to your personal GitHub and add your manager as collaborator - see [`docs/github-pr.md`](docs/github-pr.md)
