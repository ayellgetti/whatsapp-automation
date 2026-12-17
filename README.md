# WhatsApp Automation CRM

A multi-tenant-ready CRM starter for WhatsApp enquiries, AI-assisted replies, lead tracking and scheduled follow-ups. Eternity Banquet is the initial tenant.

## Important status
This is a runnable foundation and implementation scaffold, not a finished production CRM. Before real customer messaging, complete the production checklist in `docs/SECURITY.md` and the WhatsApp session registry/outbound sender integration. The follow-up worker deliberately fails closed rather than sending messages until consent, customer activity, human takeover and provider eligibility checks are implemented.

## Quick start
```bash
cp .env.example .env
docker compose up -d postgres redis
pnpm install
pnpm --filter @crm/database db:generate
pnpm --filter @crm/database db:migrate
pnpm --filter @crm/database db:seed
pnpm --filter @crm/api dev
pnpm --filter @crm/web dev
```

Open `http://localhost:5173`. For local dashboard API calls, set `localStorage.tenantId` in browser devtools to the seeded tenant ID. This is a development-only shortcut, not authentication.

## Next implementation milestones
1. Implement JWT auth, tenant membership middleware and roles.
2. Implement session registry and secure Baileys auth persistence.
3. Implement inbound message ingestion, deduplication and conversation history.
4. Implement outbox sender with status events and human takeover.
5. Complete follow-up eligibility checks and cancellation logic.
6. Complete inbox, leads, customer, booking and automation UI.
7. Add tests, observability, backups, rate limits and production deployment.

See `docs/` for architecture, database, API, automation, security and deployment notes.
# whatsapp-automation
