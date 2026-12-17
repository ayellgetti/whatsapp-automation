import express from "express";
import cors from "cors";
import helmet from "helmet";
import { z } from "zod";
import { PrismaClient } from "@prisma/client";
import { enqueueFollowup, outboxQueue } from "@crm/automation/src/queue.js";
import { generateReply } from "@crm/ai/src/agent.js";

const app = express();
const db = new PrismaClient();
app.use(helmet());
app.use(cors({ origin: process.env.WEB_ORIGIN?.split(",") ?? "http://localhost:5173" }));
app.use(express.json({ limit: "1mb" }));

// Demo tenant resolver. Replace with verified JWT middleware before production.
app.use((req, _res, next) => {
  (req as any).tenantId = req.header("x-tenant-id") || "";
  next();
});
function requireTenant(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (!(req as any).tenantId) return res.status(401).json({ error: "Tenant context required" });
  next();
}
app.get("/health", (_req, res) => res.json({ ok: true }));

app.get("/api/leads", requireTenant, async (req, res) => {
  const tenantId = (req as any).tenantId as string;
  const leads = await db.lead.findMany({
    where: { tenantId },
    include: { customer: true },
    orderBy: { updatedAt: "desc" },
    take: 100
  });
  res.json(leads);
});

app.post("/api/leads", requireTenant, async (req, res) => {
  const tenantId = (req as any).tenantId as string;
  const schema = z.object({
    name: z.string().optional(),
    phone: z.string().min(8),
    eventType: z.string().optional(),
    eventDate: z.string().datetime().optional(),
    expectedGuests: z.number().int().positive().optional()
  });
  const input = schema.parse(req.body);
  const customer = await db.customer.upsert({
    where: { tenantId_phone: { tenantId, phone: input.phone } },
    update: { name: input.name },
    create: { tenantId, phone: input.phone, name: input.name }
  });
  const lead = await db.lead.create({
    data: {
      tenantId, customerId: customer.id, eventType: input.eventType,
      eventDate: input.eventDate ? new Date(input.eventDate) : undefined,
      expectedGuests: input.expectedGuests
    },
    include: { customer: true }
  });
  res.status(201).json(lead);
});

app.patch("/api/leads/:id/status", requireTenant, async (req, res) => {
  const tenantId = (req as any).tenantId as string;
  const { status } = z.object({ status: z.enum(["NEW","QUALIFIED","QUOTATION_SENT","FOLLOWUP","SITE_VISIT","NEGOTIATION","BOOKED","LOST"]) }).parse(req.body);
  const updated = await db.lead.updateMany({ where: { id: req.params.id, tenantId }, data: { status } });
  if (!updated.count) return res.status(404).json({ error: "Lead not found" });
  res.json({ ok: true });
});

app.post("/api/leads/:id/followups", requireTenant, async (req, res) => {
  const tenantId = (req as any).tenantId as string;
  const body = z.object({ stage: z.string(), message: z.string(), scheduledAt: z.string().datetime() }).parse(req.body);
  const lead = await db.lead.findFirst({ where: { id: req.params.id, tenantId } });
  if (!lead) return res.status(404).json({ error: "Lead not found" });
  const followup = await db.followUp.create({
    data: { tenantId, leadId: lead.id, stage: body.stage, message: body.message, scheduledAt: new Date(body.scheduledAt) }
  });
  await enqueueFollowup({ tenantId, leadId: lead.id, stage: body.stage, delayMs: Math.max(0, new Date(body.scheduledAt).getTime() - Date.now()) });
  res.status(201).json(followup);
});

app.post("/api/ai/reply-preview", requireTenant, async (req, res) => {
  const body = z.object({ message: z.string().min(1), businessName: z.string().default("Eternity Banquet") }).parse(req.body);
  const knowledge = await db.knowledgeDocument.findMany({
    where: { tenantId: (req as any).tenantId, isActive: true },
    take: 30
  });
  const result = await generateReply(body.message, {
    businessName: body.businessName,
    knowledge: knowledge.map(k => `${k.title}: ${k.content}`),
    conversationHistory: []
  });
  res.json(result);
});

// Dev-only: lets the dashboard find the default tenant without login. Remove when JWT auth lands.
app.get("/api/dev/tenant", async (_req, res) => {
  const t = await db.tenant.findUnique({ where: { slug: process.env.DEFAULT_TENANT_SLUG ?? "eternity-banquet" } });
  if (!t) return res.status(404).json({ error: "Tenant not found; run db:seed" });
  res.json({ id: t.id, name: t.name });
});

// shortcut: status is the last value the worker wrote; it can read CONNECTED if the worker died. Add a heartbeat later.
app.get("/api/whatsapp/status", requireTenant, async (req, res) => {
  const s = await db.whatsAppSession.findFirst({ where: { tenantId: (req as any).tenantId }, orderBy: { updatedAt: "desc" } });
  res.json({ status: s?.status ?? "DISCONNECTED", lastConnectedAt: s?.lastConnectedAt ?? null });
});

app.get("/api/conversations", requireTenant, async (req, res) => {
  const tenantId = (req as any).tenantId as string;
  const [rows, counts] = await Promise.all([
    db.conversation.findMany({
      where: { tenantId },
      include: { customer: true, messages: { orderBy: { createdAt: "desc" }, take: 1 } },
      orderBy: { lastMessageAt: "desc" },
      take: 100
    }),
    db.$queryRaw<{ id: string; n: number }[]>`
      SELECT m."conversationId" AS id, COUNT(*)::int AS n FROM "Message" m
      JOIN "Conversation" c ON c.id = m."conversationId"
      WHERE c."tenantId" = ${tenantId} AND m.direction = 'INBOUND' AND m."createdAt" > c."lastReadAt"
      GROUP BY m."conversationId"`
  ]);
  const unread = new Map(counts.map(c => [c.id, c.n]));
  res.json(rows.map(r => ({ ...r, unread: unread.get(r.id) ?? 0 })));
});

app.post("/api/conversations/:id/read", requireTenant, async (req, res) => {
  const r = await db.conversation.updateMany({ where: { id: String(req.params.id), tenantId: (req as any).tenantId }, data: { lastReadAt: new Date() } });
  if (!r.count) return res.status(404).json({ error: "Conversation not found" });
  res.json({ ok: true });
});

app.get("/api/conversations/:id/messages", requireTenant, async (req, res) => {
  const convo = await db.conversation.findFirst({ where: { id: String(req.params.id), tenantId: (req as any).tenantId } });
  if (!convo) return res.status(404).json({ error: "Conversation not found" });
  res.json(await db.message.findMany({ where: { conversationId: convo.id }, orderBy: { createdAt: "asc" }, take: 200 }));
});

// Human reply: queued to the worker (it owns the WhatsApp socket) and the bot is paused so it won't talk over the person.
app.post("/api/conversations/:id/messages", requireTenant, async (req, res) => {
  const { text } = z.object({ text: z.string().trim().min(1).max(4000) }).parse(req.body);
  const convo = await db.conversation.findFirst({ where: { id: String(req.params.id), tenantId: (req as any).tenantId } });
  if (!convo) return res.status(404).json({ error: "Conversation not found" });
  // Save first (QUEUED) so the reply is visible and recoverable even if Redis or WhatsApp is down; the worker flips it to SENT or FAILED.
  const msg = await db.message.create({ data: { conversationId: convo.id, direction: "OUTBOUND", content: text, status: "QUEUED" } });
  await db.conversation.update({ where: { id: convo.id }, data: { mode: "HUMAN", lastMessageAt: msg.createdAt } });
  try {
    await outboxQueue.add("send", { conversationId: convo.id, text, messageId: msg.id }, {
      jobId: msg.id, attempts: 5, backoff: { type: "exponential", delay: 5000 }, removeOnComplete: 100, removeOnFail: 500
    });
  } catch (err) {
    await db.message.update({ where: { id: msg.id }, data: { status: "FAILED" } });
    return res.status(503).json({ error: "Queue unavailable" });
  }
  res.status(202).json({ ok: true, id: msg.id });
});

app.post("/api/messages/:id/retry", requireTenant, async (req, res) => {
  const msg = await db.message.findFirst({
    where: { id: String(req.params.id), direction: "OUTBOUND", status: "FAILED", conversation: { tenantId: (req as any).tenantId } }
  });
  if (!msg) return res.status(404).json({ error: "No failed message to retry" });
  await db.message.update({ where: { id: msg.id }, data: { status: "QUEUED" } });
  try {
    // New jobId: the failed job with id = msg.id is still kept in Redis, and BullMQ ignores a duplicate id.
    await outboxQueue.add("send", { conversationId: msg.conversationId, text: msg.content, messageId: msg.id }, {
      jobId: `${msg.id}-r${Date.now()}`, attempts: 5, backoff: { type: "exponential", delay: 5000 }, removeOnComplete: 100, removeOnFail: 500
    });
  } catch {
    await db.message.update({ where: { id: msg.id }, data: { status: "FAILED" } });
    return res.status(503).json({ error: "Queue unavailable" });
  }
  res.status(202).json({ ok: true });
});

app.patch("/api/conversations/:id/mode", requireTenant, async (req, res) => {
  const { mode } = z.object({ mode: z.enum(["BOT", "HUMAN", "PAUSED"]) }).parse(req.body);
  const r = await db.conversation.updateMany({ where: { id: String(req.params.id), tenantId: (req as any).tenantId }, data: { mode } });
  if (!r.count) return res.status(404).json({ error: "Conversation not found" });
  res.json({ ok: true });
});

app.get("/api/dashboard/summary", requireTenant, async (req, res) => {
  const tenantId = (req as any).tenantId as string;
  const [totalLeads, booked, open, followups] = await Promise.all([
    db.conversation.count({ where: { tenantId } }), // enquiries = WhatsApp conversations (leads are not auto-created yet)
    db.lead.count({ where: { tenantId, status: "BOOKED" } }),
    db.lead.count({ where: { tenantId, status: { notIn: ["BOOKED","LOST"] } } }),
    db.followUp.count({ where: { tenantId, status: "PENDING" } })
  ]);
  res.json({ totalLeads, booked, open, pendingFollowups: followups });
});

const port = Number(process.env.PORT || 4000);
app.listen(port, () => console.log(`CRM API listening on ${port}`));
