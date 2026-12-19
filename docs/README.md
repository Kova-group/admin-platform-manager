# Admin platform documentation

Documentation for the Kova **admin platform** (`admin-platform-manager`): the internal
operator portal for analytics, user moderation, and incident reports. This is not the
public website (`kova-for-web`) and not a customer/merchant app.

| Document | Audience / contents |
|---|---|
| [setup.md](setup.md) | Developers: install, env, run against live or local backend |
| [architecture.md](architecture.md) | Developers: app structure, providers, API client, static-export constraints |
| [api-integration.md](api-integration.md) | Developers: screen → `/admin/*` endpoint map, session + refresh behavior |
| [authentication-and-permissions.md](authentication-and-permissions.md) | Operators + developers: sign-in, 2FA, token storage, what the backend actually enforces |
| [admin-user-guide.md](admin-user-guide.md) | Administrators/moderators: task-by-task operation of every screen |
| [testing.md](testing.md) | QA/developers: typecheck, lint, stub-API Playwright e2e, local-backend flow |
| [deployment.md](deployment.md) | Operators: static-export hosting, build-time env, cache/rollback notes |
| [troubleshooting.md](troubleshooting.md) | Symptom → cause → fix for common operator/dev problems |

Pre-existing records kept as-is:

- [admin-revamp-audit.md](admin-revamp-audit.md) — migration audit & baseline (history).
- `baseline/*.png` — pre-revamp screenshots referenced by the audit.

Backend contract of record lives in the `kova-backend` repo:
`docs/api/administration.md` (75 `/admin/*` endpoints with per-route access),
`docs/api/authentication.md`, and `docs/admin-reports-reviews.md` (Reports & Reviews
contract). If a screen here contradicts the backend docs, the backend code wins — file
the discrepancy against both repos' docs.
