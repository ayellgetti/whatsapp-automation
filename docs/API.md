# API contract (initial scaffold)

All dashboard routes must require JWT authentication and tenant membership. The current sample uses `x-tenant-id` only for local scaffolding; do not expose it as production authorization.

| Method | Route | Purpose |
|---|---|---|
| GET | `/health` | Liveness |
| GET | `/api/dashboard/summary` | Tenant metrics |
| GET | `/api/leads` | Lead list |
| POST | `/api/leads` | Create lead |
| PATCH | `/api/leads/:id/status` | Change pipeline status |
| POST | `/api/leads/:id/followups` | Schedule follow-up |
| POST | `/api/ai/reply-preview` | Preview grounded AI reply |

Recommended next routes:
- `/api/auth/login`, `/api/auth/refresh`, `/api/auth/logout`
- `/api/conversations`, `/api/conversations/:id/messages`
- `/api/conversations/:id/assign`, `/api/conversations/:id/mode`
- `/api/whatsapp/sessions`, `/api/whatsapp/sessions/:id/qr`
- `/api/automations`, `/api/knowledge`
- `/api/bookings`, `/api/customers`
- `/api/analytics`

Use cursor pagination, Zod request validation, tenant-scoped lookups, rate limits and audit logs.
