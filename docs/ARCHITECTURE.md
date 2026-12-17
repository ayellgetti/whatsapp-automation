# Architecture

## Runtime components
- `apps/api`: authenticated REST API and tenant-scoped business operations.
- `apps/worker`: BullMQ processors for follow-ups and asynchronous jobs.
- `apps/web`: React CRM dashboard.
- `packages/whatsapp`: Baileys transport adapter. Keep provider-specific JIDs and socket objects inside this package.
- `packages/ai`: structured AI response generation grounded in tenant knowledge.
- `packages/automation`: durable queues and deterministic workflow primitives.
- `packages/database`: Prisma schema and migrations.

## Message flow
1. Baileys emits `messages.upsert`.
2. Gateway normalizes message to an internal event.
3. Ingestion service deduplicates by provider message ID and tenant/session.
4. CRM resolves or creates customer and conversation.
5. Consent, opt-out, human takeover and automation settings are checked.
6. Rule engine handles deterministic intents first.
7. AI may draft a grounded reply for permitted cases.
8. Outbound service persists a queued message before sending.
9. Provider status events update message state.

## Multi-tenant boundaries
Resolve tenant identity from authenticated user membership for dashboard requests. For inbound WhatsApp messages, resolve it from the registered session ID, never from user-controlled message text. Every database query must include tenantId. Add PostgreSQL row-level security as defense in depth before SaaS launch.

## Reliability
Use an inbox/outbox pattern, unique provider message IDs, idempotent jobs, retry with exponential backoff, dead-letter monitoring and health checks. Run one active Baileys connection per registered WhatsApp device/session. Do not run two replicas against the same auth state.
