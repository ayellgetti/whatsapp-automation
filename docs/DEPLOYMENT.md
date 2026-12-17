# Local development and deployment

## Prerequisites
- Node.js 20+ (Node 22 LTS recommended)
- pnpm
- Docker Desktop or Docker Engine
- PostgreSQL and Redis (or use Compose)

## Local startup
1. Copy `.env.example` to `.env` and replace all secrets.
2. Run `docker compose up -d postgres redis`.
3. Run `pnpm install`.
4. Run `pnpm --filter @crm/database db:generate`.
5. Run `pnpm --filter @crm/database db:migrate`.
6. Run `pnpm --filter @crm/database db:seed`.
7. Start API: `pnpm --filter @crm/api dev`.
8. Start web: `pnpm --filter @crm/web dev`.
9. Start worker: `pnpm --filter @crm/worker dev`.

The Baileys package is a gateway library and still needs a tenant-session registry, secure auth persistence and a QR provisioning UI before it is operational end-to-end.

## Production
- Deploy behind Nginx/Caddy with HTTPS.
- Use managed PostgreSQL and Redis with backups.
- Run API, worker and web as separate containers.
- Mount encrypted persistent storage for session state, or implement a database-backed Baileys auth-state adapter.
- Use one active process per WhatsApp session.
- Configure process supervision, metrics, logs, alerting and dead-letter queue review.
- Do not expose Redis, PostgreSQL or the Baileys QR endpoint publicly.
