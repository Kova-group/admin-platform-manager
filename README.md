<p align="center">
  <img src="public/images/kova_logo.svg" alt="Kova" width="220">
</p>

<h1 align="center">Kova Admin Platform</h1>

<p align="center">
  Internal administration portal for Kova — analytics, user directory &amp; moderation,<br>
  incident reports &amp; ratings moderation. Authorized staff only.
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="docs/admin-user-guide.md">Admin user guide</a> ·
  <a href="docs/api-integration.md">API integration</a> ·
  <a href="docs/authentication-and-permissions.md">Auth &amp; permissions</a> ·
  <a href="https://www.kovadml.com/">www.kovadml.com</a>
</p>

---

Internal web management system for monitoring platform listings, transactions, users,
subscriptions, revenue, and reports. Talks to the Kova backend API at
`https://api.kovadml.com/api/v1` (override at build time with
`NEXT_PUBLIC_KOVA_API_BASE_URL`, see `.env.example`).

This is **not** the customer website (`kova-for-web`) and not a merchant app. It is an
operator tool: every action it offers is enforced again by the backend
(`/api/v1/admin/*` requires a fresh ADMIN/MODERATOR database role check) — hiding or
showing UI elements never substitutes for that.

## Quick start

```bash
pnpm install
cp .env.example .env.local   # optional locally; defaults to the live API
pnpm dev                     # http://localhost:3000
```

Sign in at `/login` with an administrator account (email/password, plus a TOTP
challenge when 2FA is enabled). See [docs/setup.md](docs/setup.md) for local-backend
testing and [docs/admin-user-guide.md](docs/admin-user-guide.md) for day-to-day tasks.

## Stack

- **Next.js 16.5.3** (App Router, **static export** to `out/`) + **React 19.3.1** + TypeScript
- Package manager: **pnpm**
- Icons: **Hugeicons** (`@hugeicons/react` + `@hugeicons/core-free-icons`, stroke-rounded)
- Styling: the original Kova design-system CSS (tokens in `app/globals.css`), ported
  from the pre-Next.js static app and preserved
- Tests: Playwright e2e with a stubbed API (`pnpm run test:e2e`)

## Commands

| Command | Purpose |
|---|---|
| `pnpm dev` | Dev server (Next.js) |
| `pnpm run build` | Static export to `out/` (API base URL is baked in at build time) |
| `pnpm run start` | Serve via `next start` |
| `node scripts/serve-out.mjs 3100` | Serve the static export directly on a port |
| `pnpm run typecheck` | `tsc --noEmit` |
| `pnpm run lint` | ESLint |
| `pnpm run test:e2e` | Playwright suite (API stubbed at the network layer) |

## Testing against the local backend

The e2e suite stubs the API at the network layer by default. To exercise the
UI against a real local backend instead:

1. Start the sibling `kova-backend` against a local Postgres (e.g. the
   `kova-test-pg` docker container on `:5433`, database `kova_test`, already
   migrated + seeded with `admin@test.ng` / `mod@test.ng`), e.g.:

   ```powershell
   cd ../kova-backend
   pnpm install
   $env:DATABASE_URL = 'postgresql://kova:<local-pw>@localhost:5433/kova_test'
   $env:PORT = '8901'
   $env:NODE_ENV = 'development'
   $env:CORS_ORIGINS = 'http://127.0.0.1:3100,http://localhost:3100'
   pnpm exec tsx src/index.ts
   ```

2. Build this app pointed at it and serve the export:

   ```bash
   NEXT_PUBLIC_KOVA_API_BASE_URL=http://localhost:8901/api/v1 pnpm run build
   node scripts/serve-out.mjs 3100
   ```

3. Sign in at `http://127.0.0.1:3100/login/` with the seeded admin account.
   (If the seeded password is unknown, reset it locally:
   `UPDATE "Identity" SET password = '<bcrypt-hash>' WHERE id IN (SELECT id FROM "User" WHERE email = 'admin@test.ng');`)

Note the backend origin must know this origin for credentialed cookie CORS — hence
`CORS_ORIGINS` above. Details: [docs/testing.md](docs/testing.md).

## Routes

| Route | Purpose |
|---|---|
| `/login` | Administrator sign-in (email/password + optional 2FA challenge) |
| `/dashboard` | Analytics overview, chart, top vendors/agents, categories, recent transactions, engagement funnel |
| `/users` | User directory with filters, pagination, profile drawer (listings/transactions/ratings/reports/subscription history), moderation actions |
| `/reports` | Incident reports inbox (status transitions, notes, history, assignees, repeat-report alerts) and ratings moderation |

See [docs/admin-user-guide.md](docs/admin-user-guide.md) for task-by-task operation,
[docs/api-integration.md](docs/api-integration.md) for the endpoint map, and
`docs/admin-revamp-audit.md` for the migration audit, backend contracts, and baseline notes.

## Documentation

| Document | Contents |
|---|---|
| [docs/README.md](docs/README.md) | Documentation index |
| [docs/setup.md](docs/setup.md) | Local setup, env, local-backend testing |
| [docs/architecture.md](docs/architecture.md) | App structure, providers, API client, static-export model |
| [docs/api-integration.md](docs/api-integration.md) | Screen → endpoint map, session/refresh behavior |
| [docs/authentication-and-permissions.md](docs/authentication-and-permissions.md) | Sign-in, 2FA, token storage, backend enforcement |
| [docs/admin-user-guide.md](docs/admin-user-guide.md) | Operator tasks per screen |
| [docs/testing.md](docs/testing.md) | typecheck/lint/e2e + local-backend flow |
| [docs/deployment.md](docs/deployment.md) | Build-time env, static hosting, cache notes |
| [docs/troubleshooting.md](docs/troubleshooting.md) | Symptom → cause → fix |

Backend contract of record: the `kova-backend` repo's `docs/api/administration.md`
(all 75 `/admin/*` endpoints) and its `docs/admin-reports-reviews.md` deep-dive.

## Related repositories

| Repository | What it is |
|---|---|
| [Kova-group/kova-backend](https://github.com/Kova-group/kova-backend) | API (`https://api.kovadml.com/api/v1`) |
| [Kova-group/kova-for-web](https://github.com/Kova-group/kova-for-web) | Public web frontend (www, share landings, merchant showrooms) — **not** this admin tool |

## Contributing

Branch from `main`, keep changes typed (`pnpm run typecheck`), lint-clean, and covered
by the stub-API e2e suite where behavior changes (`pnpm run test:e2e`). Never commit a
filled `.env`; `NEXT_PUBLIC_*` values are public by definition (they ship in the bundle).
