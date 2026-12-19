# Troubleshooting (admin platform)

| Symptom | Likely cause | Fix |
|---|---|---|
| Redirected to `/login` immediately after signing in | Token stored but rejected: wrong API base baked into build, or backend `401` chain (refresh failed → session cleared). Check devtools Network target host | Rebuild with correct `NEXT_PUBLIC_KOVA_API_BASE_URL`; sign in again; confirm backend reachable |
| `403 Access denied` on every action | Account role is not ADMIN/MODERATOR in the DB (fresh check per request), or account suspended/demoted mid-session | Confirm role backend-side; UI presence can't override it. Sign-in succeeding does not imply admin rights |
| `401 Session revoked` | `tokenVersion` bumped (suspend/block/role/password change) revoked this session's tokens | Sign in again to mint current-version tokens |
| Bounced to login after a while, repeatedly | Refresh token expired (7d) or revoked; or browser storage cleared (private mode / storage full) | Sign in fresh; use a persistent browser profile; check "Remember" state |
| 2FA code always rejected | Clock skew on device/browser host, wrong code entry, or challenge expired (5 min) | Re-sync time, request a fresh challenge by signing in again |
| Dashboard/users/reports lists empty or error toasts | API base wrong (build-time), backend down, or CORS origin not allowlisted on backend (`CORS_ORIGINS` must include this origin for credentialed calls) | Verify Network tab URL host; fix backend `CORS_ORIGINS`; rebuild export if base changed |
| Actions work in dev (`pnpm dev`) but not in deployed export | Env drift: dev read `.env.local`, export baked the build-time value | Set `NEXT_PUBLIC_KOVA_API_BASE_URL` **before** `pnpm run build`; redeploy artifact |
| Stale UI after redeploy (old screens/buttons) | Host/CDN caching stale HTML referencing old bundles | Purge HTML cache on deploy; hard-refresh; keep hashed assets immutable |
| Login succeeds vs local backend but cookies/CORS errors in console | Backend `CORS_ORIGINS` missing `http://127.0.0.1:3100` (or deployed origin) | Restart backend with the origin listed (see README local-backend flow) |
| `pnpm run test:e2e` failures in stub suite | Stub shapes drifted from UI expectations (`tests/e2e/stub-api.ts`) or a real regression | Read the failing spec name; fix stub or code — never weaken assertions to pass |
| Typecheck/lint failures after edits | Strict TS/ESLint (Next config) | Fix types properly (no `any` casts to silence); run `pnpm run typecheck && pnpm run lint` |

## Where the truth lives

- API behavior/statuses: backend repo `docs/api/administration.md` + `authentication.md`.
- Session/refresh mechanics: `lib/api.ts` in this repo (note the stale cookie-precedence
  comment flagged in [api-integration.md](api-integration.md) — backend prefers Bearer).
- Build/deploy shape: `next.config.ts` (`output: 'export'`) + [deployment.md](deployment.md).
