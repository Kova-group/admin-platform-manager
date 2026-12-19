# Testing (admin platform)

## Checks

```bash
pnpm run typecheck   # tsc --noEmit
pnpm run lint        # eslint .
pnpm run test:e2e    # Playwright — API stubbed at the network layer
```

The e2e suite needs **no backend and no credentials**: `tests/e2e/stub-api.ts`
intercepts API requests and serves canned envelopes, so UI behavior (login incl.
bad-credential error, inbox counts/filters, drawer notes + reason-guarded resolve +
history, ratings hide/restore, alerts/escalation/assignment, mobile layout, logout
gate) is exercised deterministically. (The stub is a maintained test asset — treat
its shapes as the contract the suite asserts; keep it in sync when backend envelopes change.)

Run all three before opening a PR. `pnpm run build` (static export) is the fourth gate
for anything touching config/routing.

## Testing against a real local backend

The stub proves UI logic; a local backend proves the real contract. Full recipe
(local Postgres seeded with `admin@test.ng`/`mod@test.ng`, backend on `:8901`,
export served on `:3100`, CORS origins pinned) is in the repo-root
[README](../README.md#testing-against-the-local-backend) and summarized in
[setup.md](setup.md#run-against-a-local-backend-real-data-path). Key gotchas:

- `NEXT_PUBLIC_KOVA_API_BASE_URL` is **build-time**: rebuild the export after changing it.
- The backend must list this origin in `CORS_ORIGINS` or credentialed fetches fail CORS.
- Headless verification tip (recorded from the revamp): serve via
  `node scripts/serve-out.mjs 3100`, drive `/login/` with seeded credentials, and
  watch the browser console — the only expected error is the intentional bad-login `401`.

## What is not covered here

- Backend behavior itself (in `kova-backend`: `npm test`, Vitest suites).
- Live-production smoke tests: never point e2e at production credentials/data.
- Visual regression beyond the audit baseline screenshots (`docs/baseline/*.png`, history).
