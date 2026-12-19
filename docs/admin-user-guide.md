# Administrator user guide

For authorized Kova staff (ADMIN / MODERATOR accounts) operating the admin platform.
If a button exists here but the backend rejects your action with `403`, your role is
insufficient for that operation (money/identity actions are ADMIN-only) — escalate to
an ADMIN instead of retrying. Account lifecycle (creating operator accounts, full
password resets) happens backend-side; this portal has no registration/reset screens.

## Signing in

1. Open the portal — you land on `/login` ("Administrator Portal").
2. Enter your **administrator email** and **password** (password is case/space-exact).
3. Leave **Remember this session** checked only on a personal, trusted device;
   uncheck it on shared machines (token then lives only for the browser session).
4. If your account has 2FA enabled, enter the 6-digit authenticator code
   (the challenge expires in 5 minutes — request a fresh login if it does).
5. You are redirected to `/dashboard` (or the page you originally tried to open).

Errors appear in a red alert box on the form (wrong credentials, network, timeout).
Repeated rapid attempts are rate-limited by the backend (429) — wait and retry.

## Dashboard (`/dashboard`)

Read-only analytics overview. Use the range/bucket/metric selectors, then:

- Stat cards + chart read `/admin/analytics/overview` and `/admin/analytics/chart`.
- **Top vendors / Top agents / Top categories** link into merchant activity.
- **Recent transactions** (latest 8) — click through for transaction detail when available.
- **Engagement funnel** summarizes the browse→act pipeline for the selected range.

Empty/error states show inline; a `403` here means your session role no longer qualifies.

## Users (`/users`)

1. **Find people:** filter by type (role), account status (all/active/suspended/blocked),
   category/plan and search text; results paginate. Row shows role badge and rating.
2. **Inspect a user:** click a row to open the profile drawer — tabs for
   **Listings, Transactions, Ratings, Reports, Subscription history**
   (paginated, 20/page). Use it before acting: check recent reports and transaction
   history first.
3. **Moderate (drawer or row menu):**
   - **Suspend** — temporary; a reason is required. The operator loses access
     immediately (fresh backend check) and other sessions are revoked.
   - **Block** — stronger removal; reason required. Prefer Block over Suspend only
     when reactivation is not expected soon.
   - **Unsuspend / Restore** — reverses suspension/block states available in the drawer.
   Confirm dialogs name the user; after success a toast confirms and lists refresh.
   Errors (e.g. `403`, validation) appear inline/toast — re-read them before retrying.
4. **Assign a plan:** from the drawer subscription area, pick a plan
   (`POST /admin/subscriptions/assign`) — ADMIN-gated backend-side.
5. **Open linked records:** transactions and reports inside the drawer open their
   own modal/drawer so context carries over.

## Reports & ratings (`/reports`)

1. **Triage counts** across the top: New (PENDING), Under Review (IN_REVIEW),
   Escalated (ESCALATED), Resolved, Dismissed. Click a card/filter to list that queue.
2. **Repeat-report alerts strip:** targets crossing the alert threshold (default 5
   reports) are flagged — open them first; patterns (same seller/listing) usually
   indicate coordinated abuse.
3. **Work a report:** open the drawer to see report detail, the linked listing/user,
   **investigation notes**, and **Action History** (every status change/note with actor).
   - Add a note: notes are append-only investigation records — write factual,
     timestampable text (what you checked, links/evidence), never credentials/PII dumps.
   - Change status: transitions follow the backend contract (see the backend repo's
     `docs/admin-reports-reviews.md` for allowed moves). Resolution requires a reason.
   - **Assign** the case to an ADMIN/MODERATOR from the assignee picker.
   - **Escalate** when senior attention or a finance/identity action may be needed.
   - **Take down / Restore** the linked listing from the drawer (reason recorded).
4. **Ratings moderation:** the reviews side lists ratings with **Hide / Restore**.
   Hiding requires a reason (≥3 characters, recorded in the audit trail) and removes
   the review from public lists immediately; restoring reverses it. Confirm the
   target identity in the row before acting — hides are visible to merchants promptly.

## Global search & platform fee (shell)

- **Search (header):** one-box search across backend-indexed records
  (`/admin/search`, limit 5/group) — use it to jump to a user/listing instead of
  paging the directory.
- **Platform fee:** the fee control opens the fee modal
  (`GET/PATCH /admin/settings/platform-fee`, percent). Changing the fee is a
  money-sensitive, ADMIN-only backend operation — double-check the percentage
  before confirming; the UI shows the current `ratePercent` on open.

## Signing out & session expiry

- Use the shell's logout to clear stored tokens. On shared machines always do this.
- Sessions expire silently: after 15 minutes the client refreshes once automatically;
  if refresh fails you are returned to `/login` (your intended page is preserved).
- If you are bounced unexpectedly (role suspended/demoted, password changed), sign in
  again — if sign-in succeeds but actions then `403`, your current role no longer
  permits them; contact an ADMIN.

## Common problems

| Symptom | What to do |
|---|---|
| Every action returns `403 Access denied` | Your DB role changed or account suspended — confirm with an ADMIN; signing in again won't fix role |
| Bounced to login after ~15 min once, then fine | Normal silent refresh boundary; if it recurs immediately, sign in fresh (refresh token revoked/expired) |
| "Request timed out" / Network error toasts | Backend/API unreachable or custom API base baked into this build is wrong — notify the team running the deployment |
| A control is visible but always `403`s | It's an ADMIN-only backend action and you're a MODERATOR — escalate |
| Drawer shows empty tabs after moderation | Data refresh lag — close/reopen the drawer; state is re-fetched per open |
