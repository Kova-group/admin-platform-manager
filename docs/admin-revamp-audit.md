# Kova Admin Platform — Revamp Audit & Baseline

Date: 2026-12-18 · Branch: `feat/admin-platform-revamp` (from `feat/reports-reviews` @ 8d513fb)
Repo: https://github.com/Kova-group/admin-platform-manager

## 1. Initial audit

### Technology (before)
- Vanilla JS SPA, no build, no `package.json`. 13 classic scripts loaded at end of
  `index.html`, all eager (even on the login screen). ~322 KB HTML/CSS/JS source.
- Hash routing: `#dashboard | #users | #reports`, custom pub/sub store (`js/store.js`),
  full `innerHTML` re-render on every state change.
- CSS: 3 hand-written files, token-based `:root` in `css/main.css:7-88`
  (emerald `#10b981`, slate surfaces, Plus Jakarta Sans via CSS `@import`).
- No tests, no lint, no typecheck, no CI in repo. `server.ps1`/`run_kova.ps1` are
  single-threaded PowerShell dev servers; `test_endpoints.ps1` only checks static 200s.

### Routes & features
| Route | Features | Data source |
|---|---|---|
| `#dashboard` | stat cards, date-range chips, SVG chart w/ metric tabs, top vendors/agents, best categories, recent transactions, recent activity | **mock fixture** (`js/data.js`) |
| `#users` | filters (search/type/category/subscription/status/rating), 12-col table, status actions, top performers | **mock fixture** |
| `#reports` | incident reports inbox (search/tag/status/target, pagination), ratings moderation (hide/restore) | **real API** |
| login | email/password, optional 2FA challenge, remember-me (unread), forgot-password (toast-only span) | **real API** |
| drawers/modals | user profile (5 tabs), subscription change, report detail (status/notes/history, listing take-down), transaction detail, global search (Ctrl+K), platform-fee settings | mock except report drawer |

### Backend reality (verified in sibling `kova-backend`, branch `feat/reports-reviews`)
The backend already exposes everything the mock UI pretends to show, under
`https://api.kovadml.com/api/v1` (envelope `{success, data, page, limit, total, hasNext}`):
- Auth: `POST /auth/signin/email` → `{access_token, refresh_token}` or `{requires2fa, challengeToken}`;
  `POST /auth/2fa/challenge {challengeToken, code}` (`src/Auth/auth.controller.ts:185,189`).
- Dashboard: `GET /admin/analytics/overview|chart|top-merchants|top-categories|funnel`,
  `GET /admin/dashboard/recent-transactions` (amounts are **kobo** BigInt strings;
  rollup maps `amount → grossKobo` in `analytics.rollup.service.ts:149`).
- Users: `GET /admin/users` (search/role/kind/categoryId/planId/accountStatus/minRating),
  `GET /admin/users/:id[/listings|transactions|reviews|reports|subscription-history]`,
  `POST .../suspend|unsuspend|block|restore` (`merchantId == userId`: Merchant.id is the FK to User.id).
- Subscriptions: `GET /admin/plans`, `GET /admin/subscriptions`, `POST /admin/subscriptions/assign {merchantId, planId, reason}` (ADMIN-only).
- Settings: `GET|PATCH /admin/settings/platform-fee {ratePercent, reason}` (ADMIN-only).
- Search: `GET /admin/search?q=&limit=` (users/listings/transactions/reports).
- Transactions: `GET /admin/transactions[/:id]` (shape includes payer/payee/platformCharge).
- Reports/Reviews: list/detail/status-PATCH/notes/history; reviews list + `PATCH /admin/reviews/:id {moderationStatus, reason?}`.
- Posts: `POST /admin/posts/:id/remove|restore {reason}`.
- Every `/admin/*` route: fresh DB role check ADMIN|MODERATOR (`admin.routes.ts:26`).

### Major problems found
**Architecture/perf**
1. Dashboard/Users/chart/user-drawer/global-search are 100% fixture-backed with hard-coded
   2026 dates and a fake admin identity — mutations vanish on reload. Reports/login are real.
2. Every keystroke/filter re-renders the whole view via `innerHTML` (focus/caret loss in
   search inputs); `notify()` fires a badge network call each render; reports fire 7 count
   probes per load cycle, uncached, no abort/timeout anywhere.
3. Chart creates a new instance + listeners per render (leak) and `attachEvents()` references
   out-of-scope `strokeColor` (`js/chart.js:217`) — hovering throws, tooltip broken.
4. Font loaded via serial CSS `@import` (6 weights); all 13 scripts eager; no caching
   headers in dev servers. Token storage: access+refresh in `localStorage`, refresh never
   used, remember-me checkbox never read, password silently `trim()`ed at login.

**Design/responsive** (baseline screenshots in `docs/baseline/`)
5. Desktop: sidebar "Search Anything" button stretches into a tall empty tile
   (button in flex column stretches full height).
6. Mobile (390px): timeframe chips clipped ("This Year/Custom" cut off), stat cards forced
   1-column at ≤480px, no sub-360px rules (320px untested).
7. Pervasive inline styles + hard-coded hex bypassing tokens; `--text-subtle #94a3b8` and the
   red nav badge fail WCAG AA contrast for small text.

**Accessibility/security**
8. Primary navigation via `<div>/<span onclick>` (dashboard cards, user rows, global-search
   results) — keyboard-inoperable. No labels on Users filters. No focus trap/return-focus/
   Escape in 4 of 5 drawers/modals. `window.prompt()` for moderation/listing reasons.
   SVG chart has no text alternative and mouse-only interaction.
9. Mock renderers interpolate names/ids into `innerHTML` + inline `onclick="fn('${id}')"`
   unescaped (XSS the moment real data lands; tokens sit in localStorage). API-base override
   read from localStorage can redirect the Bearer token. 117 inline handlers/styles block CSP.
10. Global `input,button{outline:none}` reset with no visible focus ring replacement;
    touch targets down to 28–32px; no `prefers-reduced-motion` handling; login overlay
    remains focusable while hidden.

### Baseline metrics
- `node --check` on all 13 JS files: pass. No build/lint/tests existed to run.
- Browser (Playwright, fake-token session): login + dashboard render at 1440×900 and
  390×844 with no horizontal page overflow and no console errors; defects are the visual
  ones in `docs/baseline/` (stretched nav tile, clipped chips, 1-col cards).
- Lighthouse: **unmeasured** (no build output to audit; re-measured after migration).

## 2. Migration plan (approved spec)
Scaffold Next.js **16.5.3** + React **19.3.1** (latest stable at implementation time,
verified via npm registry) in the repo root, App Router, TypeScript, static export
(keeps the current "serve from anywhere" deployment model; no server runtime assumptions).
Port the existing design tokens/classes into `app/globals.css`, fixing the defects above
in place. Wire every screen to the real API contracts listed here; where the backend has
no equivalent (mock "recent activity" feed), substitute the real funnel endpoint and note it.
Legacy static files are removed after migration (preserved in git history from 8d513fb).
