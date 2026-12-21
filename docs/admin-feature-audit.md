# Kova Admin Platform — Feature Blueprint Audit

**Baseline:** the 141-feature blueprint pasted by the product owner (sections A–O).
**Method:** every claim below was checked against (1) the actual frontend pages/drawers in this repo and (2) the backend route inventory (`../kova-backend/src/Admin/*`, 17 modules), re-verified 2026-12-21. "Verified" means exercised in Playwright against a real local backend in this session; "Implemented" means shipped in the UI but not re-exercised this session.

**Status key:** ✅ verified working · 🟡 partial · 🔌 backend exists, no UI · ⛔ needs backend first · ⏸ n/a/defer for Kova's model

---

## 1. Coverage summary by blueprint section

| § | Section (items) | Verdict | Headline |
|---|---|---|---|
| A | Dashboard & business overview (7) | 🟡 Mostly there | Overview/chart/funnel/retention/search/recent-tx live; no previous-period compare, no unified live feed, no anomaly alerts |
| B | User & account management (10) | ✅ Strong | Full lifecycle in Users + drawer; staff = user filters (no dedicated Staff page) |
| C | Merchant & storefront mgmt (10) | 🟡 Partial | Merchant oversight via Users kind filters + drawer + Verifications; no storefront-scoped page |
| D | Product & listing mgmt (8) | ✅ Strong | Listings page + drawer moderation complete; "featured/availability" concepts don't exist backend-side |
| E | Orders & fulfilment (9) | 🟡 Read-only | Orders list/detail only; no status mutation, cancellations, returns, or fulfilment tooling (no backend) |
| F | Payments & financial ops (13) | 🟡 Core solid, edges missing | Explorer/detail/fee/refund/exports ✅; settlements, reconciliation, chargebacks ⛔ |
| G | Reports, reviews & T&S (10) | ✅ Strong | Triage, assignment, escalation, notes/history, alerts, review moderation, audit — appeals ⛔ |
| H | Customer support & comms (10) | 🟡 Support-by-conversation | Conversations oversight ✅; tickets/help-centre ⛔ (no backend module exists) |
| I | Marketing, discovery & growth (9) | ⛔ Absent | No promotions/coupons/campaigns backend; referrals backend exists customer-side, no admin surface |
| J | Analytics, reporting & exports (9) | 🟡 Backend rich, UI partial | 7 analytics endpoints; UI surfaces overview/chart/funnel/retention/search/top-merchants/categories; CSV exports ✅ (3 pages) |
| K | Platform settings & configuration (10) | 🟡 One setting done well | Tiered platform fee ✅; everything else ⛔ (only `platform-fee` setting exists) |
| L | Admin users, roles & permissions (10) | 🟡 Roles yes, permissions no | Role hierarchy incl. SUPERADMIN ✅; no permission matrix/capability model backend-side |
| M | System health & integrations (9) | ⛔ Absent | No admin health/integrations endpoints; Prometheus metrics exist internally, unexposed |
| N | Privacy, compliance & governance (8) | 🟡 Audit strong, rest absent | Audit logs ✅; deletion-request queue, retention, DSAR tooling ⛔ |
| O | Admin usability & QoL (9) | ✅ Mostly done | URL-synced filters, bulk actions, shortcuts, dark mode, collapsible sidebar, mobile-safe |

**Rough score:** of the 30 fully-enumerated blueprint items (A=7, F=13, G=10), ~19 verified, ~7 partial, ~4 blocked on backend. The remaining ~111 items (sections collapsed in the blueprint paste) are rated at capability level above.

---

## 2. Backend endpoint inventory → UI mapping (source of truth)

17 admin modules in `kova-backend/src/Admin/`. Global gate: `requireAuth + requireFreshRoles(['ADMIN','MODERATOR'])` + `rateLimit('admin', 300/15min)`; SUPERADMIN satisfies ADMIN via `roleSatisfies`; money/identity mutations add per-route `requireFreshRoles(['ADMIN'])`.

| Module | Endpoints (highlights) | UI today |
|---|---|---|
| Dashboard/Analytics | overview, chart, top-merchants, top-categories, retention, search, funnel, recent-transactions | ✅ all surfaced on Dashboard |
| Users | list/detail, listings/txns/reviews/reports/sub-history tabs, suspend/unsuspend/block/restore, bulk-suspend/unsuspend, role, 2fa/reset, export, create | ✅ Users page + drawer (all of it) |
| Posts | list/detail, PATCH moderation/visibility, remove/restore | ✅ Listings + PostDrawer |
| Orders | list/detail (read-only) | ✅ Orders page + modal |
| Transactions | list/detail/**refund (ADMIN)**, export (ADMIN) | ✅ Transactions page + modal |
| Reports | list/alerts/bulk(PATCH)/detail/notes/history | ✅ Reports page + drawer |
| Reviews | list/detail, PATCH moderation | ✅ Reports → Ratings Moderation |
| Conversations | list/messages (ADMIN, audited view) | ✅ Conversations page |
| Media | list, PATCH status | ✅ Media page |
| Categories | list/create/PATCH (ADMIN) | ✅ Categories page |
| Plans | list/**includeInactive**/create/PATCH/deactivate (ADMIN mutations) | ✅ Plans page |
| Subscriptions | list (per-user), assign/extend/revoke (ADMIN) | ✅ User drawer |
| Verifications | list/detail/override/revoke-badge (ADMIN) | ✅ Verifications page |
| Settings | GET/PATCH platform-fee (+derived tiers) (ADMIN) | ✅ FeeModal + topbar pill |
| Search | global q across users/listings/txns/reports | ✅ Global search (sidebar + topbar + Ctrl+K) |
| Audit | list/export (ADMIN) | ✅ Audit Logs page |
| Seed | plan/feature seeding (dev/self-host only) | ⏸ intentionally no UI |

**Backend modules that do not exist at all:** tickets/support, notifications admin, fraud/disputes-as-cases, settlements/payouts, reconciliation, chargebacks, promotions/coupons/campaigns, feature flags, system health/integrations, settings beyond `platform-fee`, permission matrix, appeals, returns/cancellations workflows, referral admin analytics, merchant quality scoring.

---

## 3. Section-by-section findings

### A. Dashboard & business overview
- ✅ Business overview, time-range chips + custom range, metric tabs (value/volume/revenue/profit), funnel, retention heatmap, search analytics, ops widgets (pending verifications, new reports), recent transactions.
- 🟡 **Live activity**: only transactions feed exists. Registrations/reviews/refunds/account-changes feed would need either client-side composition (users sorted by createdAt, reviews list, txns type=REFUND — all endpoints exist) or one small backend feed endpoint.
- 🟡 **Comparison vs previous period**: overview/chart accept arbitrary `from/to`; UI lacks the compare toggle (frontend-only).
- 🟡 **Alerts/anomalies**: report threshold alerts ✅ (Reports page). Transaction-spike/failure-rate alerts ⛔ (no backend detection).
- 🟡 **Personalised dashboards**: one dashboard for all roles; moderator sees widgets linking to ADMIN-only pages (403). Frontend-only fix: gate widgets by role.

### B. User & account management — strongest area
- ✅ List/filter (role, kind, status, category, plan, rating, search), drawer with 5 tabs, suspend/block/restore (+bulk), subscription assign/extend/revoke, profile edit, role change, 2FA reset, create user, CSV export.
- 🟡 **Staff** is a Users filter (`role=ADMIN/SUPERADMIN`), not a dedicated page — acceptable, but a "Staff" preset view is a cheap frontend win.
- 🟡 Account restrictions beyond suspend/block (e.g. listing freeze, payout hold) ⛔ no backend primitives.

### C. Merchant & storefront management
- ✅ Merchant oversight via Users (`kind=vendor|agent`), drawer merchant block, Verifications queue, top-merchants analytics.
- 🟡 **Storefronts**: public storefront (slug/subdomain) exists customer-side; admin has no storefront-scoped view (views, slug health, featured state). Needs a small backend aggregation or drawer enrichment.
- ⏸ Merchant onboarding *flows* live in the mobile app by design; admin verifies outcomes (Verifications page) rather than duplicating them.

### D. Product & listing management — complete for the current model
- ✅ Listings explorer with status/moderation/visibility/category filters, drawer moderation + take-down/restore, global-search deep link, media linkage.
- ⏸ "Availability / featured content / discovery ranking" blueprint items map to mobile-app and public-web concerns; no admin backend exists and none is needed until featured placement becomes a business lever (then: `featured` flag endpoints).

### E. Orders, bookings & fulfilment — read-only by backend design
- ✅ Orders explorer + detail with buyer/merchant/listing context.
- ⛔ Order status transitions, cancellations, returns, fulfilment issues: **no mutation endpoints exist** (Orders routes are GET-only). Any write workflow here is backend-first work.
- ⏸ "Bookings/reservations" = Kova orders; no accommodation-style reservation lifecycle to port.

### F. Payments & financial operations
- ✅ Transaction explorer (search/type/status/date), payment detail (gross/fee/net, parties, gateway ref, lifecycle events), **dynamic tiered fee** (server-driven schedule, audited PATCH), refund management (issue + audit; status tracked via tx list filters), financial CSV exports (transactions/users/audit, ADMIN-gated server-side), permission separation (fee/refund/export = ADMIN+; reads = ADMIN/MODERATOR+).
- 🟡 Payment verification: provider callback/verification state is visible per-transaction (events timeline) but there's no "stuck payments" queue — frontend-filterable via status=PENDING/PROCESSING aging; a backend aging endpoint would be cleaner.
- ⛔ Merchant settlements/payouts, reconciliation vs provider reports, chargebacks/disputes: no backend. These are the blueprint's biggest financial gaps and are **backend programs, not UI tasks**.
- ⏸ Fee transparency to customers is a checkout-surface concern (mobile app), out of admin scope; admin-side the effective tiers are fully visible.

### G. Reports, reviews & trust and safety — strongest T&S area
- ✅ Report triage (status/tag/target/age via filters + URL state), assignment incl. SUPERADMIN, escalation (`ESCALATED`), threshold alerts, investigation notes + chronological history, resolution reasons (audited), review moderation (hide/restore with reason), account enforcement from the same surfaces, full audit trail.
- 🟡 Fraud investigation linking is manual (global search + drawer tabs compose the picture); no entity-graph/case-linking backend.
- ⛔ Appeals workflow, dispute-case evidence management: no backend. Reports already function as the case system; appeals would be a new module.

### H. Customer support & communications
- ✅ Conversations oversight (ADMIN, audited views) doubles as support inspection; report escalations route to specialists via assignment.
- ⛔ Tickets, help centre, complaint SLAs, support macros: no backend module. **Decision needed:** adopt the existing Conversation+Report model as the support system (recommended; zero new backend) vs build a ticketing module (real backend program).

### I. Marketing, discovery & growth — absent
- ⛔ Promotions/coupons/campaigns/notifications management: no backend admin surface (referrals exist customer-side; no admin analytics endpoint).
- Recommendation: defer until growth experiments are funded; first step would be backend (coupon/promotion models + admin CRUD), not UI.

### J. Analytics, reporting & exports — backend ahead of UI
- ✅ Revenue/conversion/retention (§A), merchant performance (top vendors/agents), operational reporting via pages + 3 CSV exports.
- 🟡 Financial/operational *scheduled* reports, saved report configs: no backend scheduler/reporting module. Frontend-only partial win: dashboard range presets already cover ad-hoc reporting.
- Note: analytics history before the rollup pipeline shows `partialHistory` by design — honest empty states, no fabricated numbers.

### K. Platform settings & configuration
- ✅ The one setting that exists is done safely: validated, tier-aware, audited, ADMIN-only, cached backend-side.
- ⛔ Everything else (registration toggles, limits, SEO/discovery config, integration keys): no settings framework backend-side. A generic key/value settings endpoint + audit would unlock a Settings page; until then a settings page would be placeholders — explicitly not recommended.

### L. Admin users, roles & permissions
- ✅ Staff accounts via Users (create, role change, 2FA reset), role hierarchy SUPERADMIN > ADMIN > MODERATOR with server-side guards (e.g. only superadmins can demote superadmins; last-superadmin protection), role-aware navigation.
- ⛔ Granular permissions/capabilities (per-role feature matrix): backend auth is role-enum based. A capability layer is a backend auth redesign — defer until headcount forces it.

### M. System health & integrations — absent
- ⛔ No admin health endpoint (Prometheus metrics exist internally via `src/Metrics`, unexposed; no `/admin/health`, no provider-status surface for Paystack/Firebase/S3/Google).
- Cheap Phase-1 win: a small backend `GET /admin/system/health` aggregating DB/Redis/provider reachability + rollup freshness (`analyticsRollupLastSuccess` already tracked) → simple status page. Metrics-server exposure is the larger alternative.

### N. Privacy, compliance & data governance
- ✅ Audit trail completeness (every admin mutation recorded with actor/reason/before/after; exports themselves audited).
- 🟡 User data export exists (filtered CSV); per-user DSAR-style export = same endpoint unfiltered — frontend-only.
- ⛔ Deletion-request queue (customer-initiated deletion exists auth-side; no admin view), retention policies, consent records: backend-first.

### O. Admin usability & QoL — largely delivered
- ✅ URL-synced filters, bulk actions (reports/users), keyboard shortcuts + help, dark mode, collapsible sidebar, session-expiry warning, responsive to 320px (verified), focus-trapped dialogs, live-region toasts, skeleton/empty/error states everywhere.
- 🟡 Saved views: URL state is shareable but not persisted/named (localStorage presets = small frontend task).
- 🟡 "Continue where I left off" (recently viewed entities): frontend-only, low priority.

---

## 4. Recommended navigation (blueprint IA, mapped to reality)

Re-group existing pages under blueprint headings — **no placeholder pages**:

- **Overview:** Dashboard *(existing)*
- **People & Accounts:** Users *(existing; Staff = preset filter)* · Verifications *(existing)*
- **Marketplace:** Listings · Categories · Media *(existing)*
- **Orders & Fulfilment:** Orders *(existing, read-only)*
- **Finance & Payments:** Transactions *(existing; fee via topbar/modal — consider a Fees section anchor)*
- **Trust & Safety:** Reports & Reviews *(existing)*
- **Customer Support:** Conversations *(existing)*
- **Platform Management:** Plans · Audit Logs *(existing)*
- **Analytics:** retention/search already live on Dashboard as cards *(existing)*

Future sections (Support tickets, Growth, System Health) appear in nav **only when their backend lands**.

---

## 5. Phased roadmap (reality-checked)

### Phase 1 — frontend-only wins (backend exists today)
1. Dashboard previous-period comparison toggle (overview + chart deltas).
2. Live-activity feed composed from existing endpoints (recent users/reviews/refunds) or one small aggregate endpoint.
3. Role-gate dashboard ops widgets (moderators shouldn't see links into 403 pages).
4. "Stuck payments" view = Transactions preset (`status=PENDING|PROCESSING`, aged) + counts on Dashboard.
5. Staff preset view on Users; per-user full export shortcut in drawer.
6. Saved filter presets (localStorage) on Users/Reports.
7. Nav regrouping per §4 (labels/grouping only).

### Phase 1 — backend-first (small, high-value)
8. `GET /admin/system/health` (DB/Redis/providers/rollup freshness) + status card. *(§M)*
9. Settings framework: generic audited key/value admin settings + Settings page (start: fee migrates in; add registration/limit toggles as needed). *(§K)*
10. Storefront oversight endpoint (slug, listing counts, views) + Storefronts page. *(§C)*

### Phase 2 — backend programs (each needs its own design)
11. Support ticketing **or** formalise Conversation+Report as the support system (decision first). *(§H)*
12. Order lifecycle mutations (status/cancel) + returns workflow. *(§E)*
13. Financial ops: settlements/payouts, reconciliation reports, chargeback tracking. *(§F)*
14. Deletion-request queue + DSAR tooling. *(§N)*
15. Referral/promotion admin analytics, then promotion CRUD. *(§I)*

### Phase 3 — intelligence (defer)
16. Anomaly/fraud detection alerts, merchant quality scoring, forecasting, automated case routing. *(§A/G/I/J)*
17. Permission-capability layer replacing role-enum checks. *(§L)*

### Explicitly not recommended
- Placeholder pages for backend-less sections — the audit trail and empty-state honesty are worth more than nav completeness.
- Duplicating mobile-app merchant workflows (product editing, onboarding) in admin — admin oversees outcomes, per the Kova web/mobile split.
- Accommodation-specific concepts (reservations, host payouts calendar) — Kova's equivalents are orders and (future) settlements.

---

## 6. Verification notes

- Frontend <--> backend contract mismatches found this session were fixed and re-verified (ratings→reviews endpoint, eager assignee fetch, `error.message` envelope parsing — see PR #3).
- Every ✅ above was exercised in Playwright against a real local backend (migrated test DB, seeded accounts incl. SUPERADMIN/MODERATOR) and/or is covered by the committed suite (`pnpm run test:e2e`, 29 passed, stubbed API).
- Production parity items still open: confirm prod `api.kovadml.com` runs backend ≥ `239b7e1` + tiered-fee/SUPERADMIN commits; the UI degrades to per-section error states if a deployed endpoint lags.
