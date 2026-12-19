# API integration (admin platform)

How each screen consumes the Kova backend (`https://api.kovadml.com/api/v1` by default).
Authoritative per-endpoint contract (fields, statuses, access): the backend repo's
`docs/api/administration.md` + `docs/api/authentication.md`. This file is the
frontend-side map; endpoint paths below are relative to the API base.

## Session behavior (client)

- Sign-in: `POST /auth/signin/email` (unauthenticated) → stores `access_token` +
  `refresh_token` (sessionStorage, or localStorage when "Remember" is checked).
  2FA accounts: `POST /auth/2fa/challenge` with `{challengeToken, code}` instead.
- Every other call sends `Authorization: Bearer <access>` **and** `credentials: 'include'`
  (the backend also sets httpOnly cookies on auth responses).
  > Note: a comment in `lib/api.ts` claims the backend prefers the cookie when both are
  > present. The backend actually prefers **Bearer** (`auth.middleware.ts`: cookie is
  > fallback only). Behavior is unaffected in practice (both carry the same session),
  > but trust the backend code over that comment.
- On `401`: `apiFetch` attempts **one** `POST /auth/refresh` (body `{refreshToken}`),
  saves the new pair, retries the original request once; a second `401` clears the
  session and hard-redirects to `/login?next=<current path>`.
- Logout is client-side only (`clearSession()` — there is no admin logout endpoint used).

## Screen → endpoint map

### Shell (all signed-in pages)

| UI | Endpoint(s) |
|---|---|
| Pending-reports badge | `GET /admin/reports?status=PENDING&limit=1` |
| Platform-fee display / Fee modal | `GET` + `PATCH /admin/settings/platform-fee` |
| Global search modal | `GET /admin/search?q=…&limit=5` |

### Dashboard (`/dashboard`)

Range/bucket/metric-driven reads (all `GET`, abortable):

- `/admin/analytics/overview`, `/admin/analytics/chart` (bucket+metric),
  `/admin/analytics/top-merchants?kind=vendors|agents&limit=5`,
  `/admin/analytics/top-categories?limit=5`, `/admin/analytics/funnel`,
  `/admin/dashboard/recent-transactions?limit=8`.

### Users (`/users` + UserDrawer)

- Directory: `GET /admin/users` (filters incl. role/status/search, pagination).
  Filter data: `GET /admin/categories`, `GET /admin/plans`, top-merchants probes.
- Row/drawer moderation: `POST /admin/users/:id/{suspend,block,unsuspend,restore}`
  (reason required for suspend/block in the UI).
- Drawer detail: `GET /admin/users/:id` plus tabbed
  `GET /admin/users/:id/{listings,transactions,ratings,reports,subscription-history}`
  (page/limit), `GET /admin/plans` for assignment.
- Subscription assign: `POST /admin/subscriptions/assign`.

### Reports (`/reports` + ReportDrawer)

- Inbox counts: parallel `GET /admin/reports?status=<PENDING|IN_REVIEW|ESCALATED|RESOLVED|DISMISSED>&limit=1`;
  list: `GET /admin/reports` (status/filter/pagination).
- Repeat-report alerts strip: `GET /admin/reports/alerts?threshold=5`.
- Drawer: `GET /admin/reports/:id`, `GET /admin/reports/:id/history`,
  `PATCH /admin/reports/:id` (status transition + reason/assignee per backend contract),
  `POST /admin/reports/:id/notes`, assignees from
  `GET /admin/users?role=ADMIN|MODERATOR&limit=50`.
- Linked listing actions: `POST /admin/posts/:postId/{remove,restore}` (reason recorded).
- Ratings moderation tab: `GET /admin/reviews`, `PATCH /admin/reviews/:id`
  (hide requires a reason ≥3 chars in the UI; restore reverses).

### Transactions (via drawer/modal)

- `GET /admin/transactions/:id` (TransactionModal). Full list/export management is
  backend-only today (no dedicated admin UI screen) — see backend administration docs.

## Error surfacing

- HTTP/envelope failures → `ApiError` with the server `message` (or
  `data.message`); screens show it as toast or inline alert. Timeout/network → status 0
  message ("The request timed out…" / "Network error: …").
- `403` (insufficient fresh role / revoked session shapes from the backend) surfaces the
  backend message; a `401` that survives refresh ends the session (above) instead of
  showing an error. Operators blocked/suspended mid-session will see the backend's
  `403 Access denied` / `401 Session revoked` messages on the next action.

## Not consumed by this UI (backend-only today)

The backend exposes more `/admin/*` surface than this portal renders (e.g. plan CRUD,
seed endpoints, transaction export, media management, conversation reads, verification
override/revoke-badge, bulk suspend/unsuspend, user role changes, 2FA reset). Absence
here means "no screen", not "not implemented" — check the backend
`docs/api/administration.md` before assuming an endpoint doesn't exist.
