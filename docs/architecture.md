# Architecture (admin platform)

## Shape of the app

Next.js 16 App Router with **static export** (`output: 'export'` in `next.config.ts`,
`trailingSlash: true`). There is no Next server runtime in production: the browser
talks **directly** to the Kova backend API (`lib/api.ts`). Consequences:

- `NEXT_PUBLIC_KOVA_API_BASE_URL` is substituted at **build** time — change the API
  target by rebuilding, never by editing a running deployment's env.
- No API routes, no server actions, no middleware-based auth: route protection here is
  a client guard (`AuthGuard`); real authorization is the backend's (see
  [authentication-and-permissions.md](authentication-and-permissions.md)).
- Images use plain `<img>` with `images.unoptimized: true` (remote avatars/media).

## Rendering & shell

```
app/page.tsx (root) ─┐
app/login/page.tsx ──┼─> app/layout.tsx -> <Providers>
app/(app) group ─────┘        └─> AuthGuard (redirects signed-out to /login?next=…)
                                   └─> AppShell (sidebar/header, global search,
                                        fee modal, pending-reports badge)
                                       └─> page (dashboard | users | reports)
Drawers/modals (mounted by Providers):
  UserDrawer · ReportDrawer · TransactionModal · GlobalSearchModal · FeeModal
```

- **`components/providers.tsx`** — `AuthContext` (token state, `loginRequest`,
  `loginChallenge`, `logout`) + `UiContext` (toasts, `dataVersion` refresh signal,
  drawer/modal openers). Token state is synced via `useSyncExternalStore` + a custom
  `kova-admin-auth-change` event and cross-tab `storage` events.
- **`components/AuthGuard.tsx`** — while auth is resolving (or signed out) renders a
  skeleton; signed-out visitors are redirected to `/login?next=<path>` (preserved
  through sign-in). It only keeps unauthenticated visitors out of the shell UI.
- **`components/AppShell.tsx`** — navigation, pending-reports count probe
  (`GET /admin/reports?status=PENDING&limit=1`), platform-fee display
  (`GET /admin/settings/platform-fee`), global search + fee modal entry points.

## API client (`lib/api.ts`)

- `apiFetch(path, options)` — JSON fetch to `API_BASE_URL` (default
  `https://api.kovadml.com/api/v1`), `credentials: 'include'`, 20s timeout,
  `Authorization: Bearer <token>` unless `unauthenticated`. Throws `ApiError`
  (message from the server payload when present, else `Request failed (<status>)`;
  status `0` for timeout/network failures).
- **401 handling:** one silent refresh attempt (`POST /auth/refresh` with the stored
  refresh token) then a single retry; a second 401 ends the session
  (`clearSession()` + hard redirect to `/login?next=…`).
- **Token storage:** access + refresh tokens under `kova_admin_token` /
  `kova_admin_refresh_token` — `sessionStorage` by default, `localStorage` when
  "Remember this session" is checked (legacy keys reused). Storage failures
  (private mode) degrade to a non-persistent session.
- `qs()` query builder skips empty/`"all"` values; `Paginated<T>` mirrors the backend
  `{success,data,page,limit,total,hasNext}` envelope where present.

Endpoint map per screen: [api-integration.md](api-integration.md).

## Styling & icons

- Design-system CSS ported from the pre-Next static app; tokens live in
  `app/globals.css`. Preserve class names when touching markup.
- Icons: Hugeicons stroke-rounded via `components/Icons.tsx` wrappers
  (`@hugeicons/react`, `@hugeicons/core-free-icons`). Don't mix icon sets.
- Brand assets: `public/images/kova_logo.svg` (canonical logo; PNG sibling used on the
  login screen with SVG fallback). Reuse, don't redraw.

## State & data flow patterns

- Server data loads in effects through `apiFetch` (AbortSignal-aware via
  `lib/useAsyncData.ts` where used); mutations toast on success and call
  `bumpDataVersion()` so lists refetch.
- Errors surface as toasts (success/error/info) and inline `role="alert"` boxes on
  forms (login, drawer actions). Loading uses skeletons (`components/States.tsx`),
  not spinners, in lists.
- Dialogs/drawers: `lib/useDialog.ts` focus/esc handling; drawers are mounted once by
  `Providers` and driven through `UiContext` openers (`openUser/openReport/...`).

## What this app deliberately does not do

- No user-facing registration/password-reset flows (operators are provisioned
  backend-side; compromised credentials are handled by backend admins, not self-service UI).
- NoOffline/PWA behavior, no SSR data fetching — auth-gated SPA over a static export.
- No direct DB access of any kind; every read/write is a backend `/admin/*` call.
