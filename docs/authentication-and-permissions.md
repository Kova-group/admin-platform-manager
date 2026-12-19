# Authentication & permissions (admin platform)

## Sign-in flow (as implemented)

1. `/login` submits **email + password** to `POST /auth/signin/email`.
   - Validation in the form: both fields required ("Please provide your administrator
     email and password."). The password is sent exactly as typed (the legacy UI
     trimmed it, corrupting passwords with edge whitespace — noted in code).
   - **2FA accounts:** the response carries `requires2fa` + a 5-minute `challengeToken`;
     the form switches to a code field and calls `POST /auth/2fa/challenge`
     (`{challengeToken, code}` from the authenticator app).
   - Success without 2FA stores the returned `access_token`/`refresh_token` pair.
2. **Remember this session** (checked by default on the login form): tokens persist in
   `localStorage`; unchecked → `sessionStorage` (cleared when the tab session ends).
   Keys: `kova_admin_token`, `kova_admin_refresh_token` (reused legacy keys).
3. **Route guard:** `(app)` group is wrapped by `AuthGuard` — no token ⇒ redirect to
   `/login?next=<intended path>`; the `next` value is honored after sign-in
   (path-only values; anything not starting with `/` falls back to `/dashboard`).
   A valid-looking token in storage is enough to render the shell — the guard does
   **not** call the backend to verify role. A CUSTOMER/MERCHANT token would render
   the shell and then fail every `/admin/*` call with `403`; sign-in itself does not
   check roles client-side (backend fresh-role checks do, per request).
4. **Expiry:** access tokens live 15 minutes (backend). `apiFetch` silently refreshes
   once on `401` (refresh token: 7 days) and retries; unrecoverable `401` clears the
   session and hard-reloads to `/login?next=…`. Logout clears storage + auth event and
   closes drawers; there is no server logout call.

## Permissions model (backend-enforced)

The portal has two operator roles, enforced **by the backend**, not here:

| Backend rule | Effect in this UI |
|---|---|
| Every `/api/v1/admin/*` route: fresh DB check `ADMIN` or `MODERATOR` (`requireFreshRoles`), per request | A demoted/suspended/deleted operator loses access immediately, even with an unexpired token — next action returns `403 Access denied` or `401 Session revoked`, and the UI surfaces the message |
| Money/identity mutations narrowed to `ADMIN` routes (fee changes, refunds, seed/assignment-class actions — exact list in backend `administration.md`) | Moderators see the controls the UI renders, but the backend rejects `403` — treat a `403` toast on a finance/identity action as "needs an ADMIN", not a bug |
| `401` refresh/session-revoked handling | After suspend/block/role/password changes, `tokenVersion` bumps revoke other sessions; affected operators are bounced to login on next `401` that can't refresh |

Frontend visibility (menus, buttons, drawers) is convenience only. Never rely on it
for security decisions, and never document a backend restriction as a UI limitation.

## Account lifecycle notes for operators

- **No self-service registration, password reset, or 2FA enrollment UI exists here.**
  Operator accounts are provisioned backend-side (seed/admin flows). If you are locked
  out, an existing ADMIN must reset credentials/2FA via backend admin endpoints
  (e.g. `POST /admin/users/:id/2fa/reset` — see backend administration docs).
- **Shared/browser safety:** tokens in web storage are readable by any script running
  on this origin. Use dedicated admin browsers/profiles, prefer unchecked "Remember"
  on shared machines, and always log out when done.

## Troubleshooting pointers

- Signed in but every screen errors `403`: your account's current DB role is not
  ADMIN/MODERATOR (or you were suspended/demoted mid-session). Confirm role backend-side.
- Bounced to login repeatedly: refresh token expired/revoked (7d, or `tokenVersion`
  bump) — sign in again; check system clock skew for TOTP failures.
- `401` immediately after login: wrong API base baked into the build, or the backend's
  CORS/cookie posture rejects the origin — see [troubleshooting.md](troubleshooting.md).
