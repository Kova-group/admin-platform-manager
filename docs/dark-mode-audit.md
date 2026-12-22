# Kova Admin — Dark Mode Audit

Date: 2026-12-22 · Branch: `fix/admin-dark-mode` · App: Next.js 16 static export, vanilla CSS tokens

## Headline finding

**The admin platform had no dark mode at all.** There was no theme toggle, no
`data-theme`, no `prefers-color-scheme` handling, and no persistence. With the
OS/browser set to dark, every page rendered the light theme unchanged.

The washed-out dark screenshots circulating in `media/final-dark.png` are from
the legacy static prototype that was deleted in `a6a3f64` ("remove legacy static
app superseded by Next.js port") — its flaws (white date pill, white icon tiles,
white timeframe track, flat grey cards, dark logo on dark sidebar) are recorded
below as the anti-reference, copied to `docs/dark-mode/legacy-static-prototype-dark.png`.

## Method

- Real-browser baseline with the project's own Playwright setup
  (`tests/e2e/stub-api.ts` network stub, static export served on :3100),
  `prefers-color-scheme: dark` emulated, console/pageerror capture.
- Baseline probe result: `hasDarkToggle: false`, `colorScheme: "normal"`,
  body background `rgb(248, 250, 252)` (#f8fafc), `localStorage` theme `null`,
  zero console errors.
- Viewports: 1440 (desktop), 768 (tablet), 390 (mobile); 320/1024 covered by
  the existing light overflow tests.

## Routes & states inspected

| Route/state | Baseline | After fix |
|---|---|---|
| `/login` (credentials + 2FA states via existing tests) | light-only | token surfaces, toggle captured |
| `/dashboard` (KPIs, chart, timeframe, subscription cards) | light-only | captured 1440/768/390 |
| `/users` (filters, selects, table, pagination) | light-only | captured 1440 |
| User drawer (tabs, stat boxes, moderation actions) | light-only | captured 1440 |
| `/reports` (stat cards, alerts chip, subtabs, table) | light-only | captured 1440 |
| Transaction modal (Paystack-backed) | light-only | asserted dark surface |
| Global search modal, fee modal | light-only | token surfaces (shared `.modal-dialog`); fee modal not screen-captured |

No routes were invented; the app has exactly these three authed sections plus login.

## Confirmed issues (baseline)

1. **No dark theme exists** — no toggle, token, or media-query branch anywhere
   (`grep dark|theme` over `app/`+`components/` → only `--kova-emerald-dark`).
2. **72 hardcoded light hexes** in `app/globals.css` (3009 lines) plus 21 inline
   hexes in TSX — `#ffffff` modals/drawers/toasts, `#f1f5f9`/`#e2e8f0` chips and
   hovers, `#f8fafc` table heads/login, light badge borders (`#a7f3d0`, `#fecaca`, …).
   Any naive `[data-theme=dark]` override would leave these glowing light.
3. **Native widgets locked light**: `color-scheme: light` on date inputs
   (`globals.css:1244`), no `color-scheme` on `:root`, light scrollbar colours,
   no placeholder/caret/selection theming.
4. **Chart hardcoded for light**: grid `#e2e8f0`, axis fill `#64748b`, point fill
   `#fff` (`MetricChart.tsx:106,115,130`) — invisible/wrong on dark.
5. **Inline TSX hexes** bypass tokens: toast icons, drawer stat colours,
   reports danger text, search modal kbd/error.
6. **Legacy prototype flaws to avoid** (from `media/final-dark.png`): white
   pills/tiles inside dark UI, cards with no elevation step over the page,
   near-black logo on dark sidebar, light-green badge fills.

## Accessibility findings

- Existing light muted text was already AA-hardened (`--text-muted #526073`,
  `--text-subtle #64748b` on white ≈ 4.8–7:1) — preserved untouched.
- Dark palette was chosen and verified numerically (WCAG contrast):
  text-main `#eef3fb` on card 15.4:1 · muted `#a9bad1` 8.7:1 · subtle `#93a7c2`
  7.0:1 (5.9:1 on inset surface) · emerald text `#34d399` 8.9:1 · amber `#fbbf24`
  10.3:1 · red `#f87171` 6.2:1 · cyan `#22d3ee` 9.5:1 — all ≥ AA for small text.
- Pre-existing (not introduced, not fixed here): white bold text on the emerald
  primary-button gradient is ~3.8:1 at the deep end. Dark gradient end was
  deepened to `#047857`→`#065f46` on hover; light theme unchanged.

## Paystack check (backend)

- `kova-backend/src/PaymentProviders/paystack.service.ts:141-172` —
  `initiatePayment` posts only `email, amount, split/subaccount, metadata`
  to `/transaction/initialize`. **No theme/colour field exists or was added.**
- It returns `authorization_url` on `checkout.paystack.com` — Paystack's own
  hosted checkout document. Admin CSS variables cannot reach a cross-origin
  document, and the admin embeds no Paystack iframe/link (asserted in
  `tests/e2e/dark-mode.spec.ts`).
- Backend working tree untouched; `tests/platform-fee.test.ts` re-run: **31/31 pass**.

## Limitations

- API is stubbed at the network layer (existing project convention); no live
  backend/credentials were used. Auth-bypassing was not attempted.
- Automated checks only (Playwright + computed-style contrast math + detector);
  no screen-reader pass was performed.
- Fee modal and global-search modal verified by shared token surface +
  existing light tests, not individually screenshot-captured in dark.

## Pre-existing failures (not caused by this change)

Reproduced on the clean baseline (changes stashed) before being attributed:

1. `admin.spec.ts:14` login test — strict-mode violation: `getByText('Adaeze Vendor')`
   resolves to 3 dashboard elements.
2. `admin.spec.ts:90` mobile navigation test — sidebar "Users" click does not
   navigate in the static export (stays on `/dashboard/`).
3. `admin.spec.ts:80` global-search Ctrl+K test — intermittent: the keypress
   can fire before the handler hydrates (passed 3 of 4 observed runs,
   including an isolated rerun with the dark-mode changes applied).

None involve theme code. All remain open as separate fixes on the old base —
note they no longer reproduce after merging `origin/main` (38/38 pass,
2026-12-22), whose rewritten admin tests superseded them.
