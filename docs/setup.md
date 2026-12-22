# Setup (admin platform)

## Prerequisites

- Node.js (project uses Next.js 16.5.3 / React 19.3.1) and **pnpm** (lockfile:
  `pnpm-lock.yaml`).
- For UI-only work against the live API: network access to `https://api.kovadml.com`.
- For local-backend testing: the sibling `kova-backend` checkout + a local Postgres
  (see below). No credentials are needed for the default Playwright suite.

## Install & run

```bash
pnpm install
pnpm dev        # http://localhost:3000 — redirects to /login when signed out
```

Optional env (`.env.local` or shell): `NEXT_PUBLIC_KOVA_API_BASE_URL` — the backend base
URL **baked into the bundle at build time** (see `.env.example`). Default when unset:
`https://api.kovadml.com/api/v1` (`lib/api.ts`). There are no server secrets in this app;
never put tokens in `NEXT_PUBLIC_*` variables (they ship to every visitor).

Expected first screen: `/login` ("Administrator Portal"). Sign in with an admin/moderator
account; accounts with 2FA enabled get the authenticator-code challenge next.

## Build & serve the export

```bash
pnpm run build                 # static export -> out/
node scripts/serve-out.mjs 3100  # or: pnpm run start (next start)
```

Because the API base is build-time, **rebuild whenever the target API changes**
(e.g. pointing a staging build at a staging backend). A served export never picks up
new env values. See [deployment.md](deployment.md).

## Run against a local backend (real data path)

The e2e suite stubs the API by default; to exercise the UI against a real local
backend instead:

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

   `CORS_ORIGINS` matters: cookie sessions need an explicit origin allowlist
   (wildcard CORS is credential-less on the backend). Bearer-only testing still
   needs the origin allowed for `credentials: 'include'` fetches to pass CORS.

2. Build this app pointed at it and serve the export:

   ```bash
   NEXT_PUBLIC_KOVA_API_BASE_URL=http://localhost:8901/api/v1 pnpm run build
   node scripts/serve-out.mjs 3100
   ```

3. Sign in at `http://127.0.0.1:3100/login/` with the seeded admin account.
   (If the seeded password is unknown, reset it locally:
   `UPDATE "Identity" SET password = '<bcrypt-hash>' WHERE id IN (SELECT id FROM "User" WHERE email = 'admin@test.ng');`)

`pnpm dev` against a local backend also works: set
`NEXT_PUBLIC_KOVA_API_BASE_URL=http://localhost:8901/api/v1` in `.env.local` before
starting dev (dev reads env at server start; rebuild/restart after changes).

## Project layout (orientation)

```
app/
  layout.tsx          Root layout (Providers)
  login/page.tsx      Sign-in + 2FA challenge
  (app)/              Authenticated shell group (AuthGuard -> AppShell)
    dashboard/page.tsx
    users/page.tsx
    reports/page.tsx
components/           AppShell, AuthGuard, providers (auth+ui context),
                      drawers (User/Report/Transaction/Search/Fee), States, Icons
lib/
  api.ts              Browser API client: session storage, refresh-on-401, errors
  types.ts format.ts useAsyncData.ts useDialog.ts
public/images/        Brand assets (kova_logo.svg/png — canonical Kova logo SVG)
tests/e2e/            Playwright suite + stub API (tests/e2e/stub-api.ts)
scripts/serve-out.mjs Static export server
docs/                 This documentation set + admin-revamp-audit.md (history)
```
