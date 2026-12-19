# platform-management-admin

Kova Admin Dashboard for platform management and user administration.

Internal web management system for monitoring platform listings, transactions,
users, subscriptions, revenue, and reports. Talks to the Kova backend API at
`https://api.kovadml.com/api/v1` (override at build time with
`NEXT_PUBLIC_KOVA_API_BASE_URL`, see `.env.example`).

## Stack

- **Next.js 16.5.3** (App Router, static export) + **React 19.3.1** + TypeScript
- Package manager: **pnpm**
- Icons: **Hugeicons** (`@hugeicons/react` + `@hugeicons/core-free-icons`, stroke-rounded)
- Styling: the original Kova design-system CSS (tokens in `app/globals.css`),
  ported from the pre-Next.js static app and preserved

## Develop

```bash
pnpm install
pnpm dev        # http://localhost:3000
```

## Build (static export to `out/`)

```bash
pnpm run build
pnpm run start  # serves the production build (next start)
# or serve the export directly:
node scripts/serve-out.mjs 3100
```

## Check

```bash
pnpm run typecheck
pnpm run lint
pnpm run test:e2e   # Playwright; API is stubbed, no backend/credentials needed
```

## Routes

| Route | Purpose |
|---|---|
| `/login` | Administrator sign-in (email/password + optional 2FA challenge) |
| `/dashboard` | Analytics overview, chart, top vendors/agents, categories, recent transactions, engagement funnel |
| `/users` | User directory with filters, pagination, profile drawer (listings/transactions/ratings/reports/subscription history), moderation actions |
| `/reports` | Incident reports inbox (status transitions, notes, history, assignees, repeat-report alerts) and ratings moderation |

See `docs/admin-revamp-audit.md` for the migration audit, backend contracts,
and baseline notes.
