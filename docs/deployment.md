# Deployment (admin platform)

## Model: static export

`next.config.ts` sets `output: 'export'` + `trailingSlash: true`. `pnpm run build`
emits a fully static site in `out/` — host it anywhere static (after the revamp the
app is served as static files; there is no Next server in the deployment path).
`pnpm run start` (`next start`) also works locally but is not required in production.

```bash
pnpm install
NEXT_PUBLIC_KOVA_API_BASE_URL=https://api.kovadml.com/api/v1 pnpm run build
node scripts/serve-out.mjs 3100   # local proof; production uses your static host
```

## Build-time configuration

| Variable | Effect |
|---|---|
| `NEXT_PUBLIC_KOVA_API_BASE_URL` | Backend base baked into every bundle. Default (unset): `https://api.kovadml.com/api/v1`. **Set it before `pnpm run build`** for any non-production target (see `.env.example`). Changing the backend later requires a rebuild + redeploy — a running export cannot be re-pointed. |

No secrets belong in this app: `NEXT_PUBLIC_*` values are shipped to browsers.
Backend CORS must allow the deployed admin origin (explicit `CORS_ORIGINS` on the
backend) for cookie sessions; Bearer-token calls still need CORS to pass.

## Hosting checklist

- Serve `out/` with history-fallback/SPA-friendly static hosting semantics only if
  your host needs it — routes are real files (`/login/`, `/dashboard/`, … thanks to
  `trailingSlash`), so plain static hosting works.
- Cache: HTML should be short-lived/revalidated; hashed JS/CSS can be long-lived.
  A stale HTML page pointing at old bundles after a redeploy is the classic failure —
  purge CDN/host cache for `index.html` and route HTML on deploy.
- HTTPS required in practice: production cookie `Secure` flags + CORS credentials
  assume it on the backend side.

## Rollback

Redeploy the previous static `out/` build (keep the prior artifact). There is no
server state to migrate. If a bad build pointed at the wrong API base, rollback is
just reverting to the prior artifact — then rebuild with the correct
`NEXT_PUBLIC_KOVA_API_BASE_URL` (never patch the bundle by hand).

## Verification after deploy

1. Open `/login/` on the deployed origin — brand/logo render, no console errors.
2. Sign in with a staff account (expect the 2FA challenge when enabled).
3. Dashboard loads analytics; `/users` and `/reports` count cards populate;
   a benign read (no mutations) returns `200` envelopes in devtools Network.
4. Confirm no requests target the wrong API host (build-time base mistakes are silent
   until data fails to load).
