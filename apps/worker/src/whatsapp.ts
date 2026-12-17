import { PrismaClient } from "@prisma/client";
import QRCode from "qrcode";
import path from "node:path";
import { Worker } from "bullmq";
import { redis } from "@crm/automation/src/queue.js";
import { BaileysGateway } from "@crm/whatsapp/src/index.js";
import { generateReply } from "@crm/ai/src/agent.js";
import { FILES, type FileKey } from "@crm/ai/src/files.js";

const db = new PrismaClient();

// shortcut: single tenant from DEFAULT_TENANT_SLUG, one gateway; move to a per-tenant registry for multi-tenant.
export async function startWhatsApp() {
  const tenant = await db.tenant.findUnique({ where: { slug: process.env.DEFAULT_TENANT_SLUG ?? "eternity-banquet" } });
  if (!tenant) throw new Error("Default tenant not found; run db:seed");

  const session = (await db.whatsAppSession.findFirst({ where: { tenantId: tenant.id } }))
    ?? (await db.whatsAppSession.create({ data: { tenantId: tenant.id } }));
  const setStatus = (status: string) =>
    db.whatsAppSession.update({
      where: { id: session.id },
      data: { status, ...(status === "CONNECTED" && { lastConnectedAt: new Date() }) }
    }).catch(console.error);

  const tenantId = tenant.id;
  const groupName = process.env.WHATSAPP_GROUP_NAME ?? "EB * Charkop Hall - Clients";

  // Merge what the AI extracted into the customer/lead; once name, date, type and guests are all known,
  // post the enquiry to the staff group exactly once, only after the customer confirms the bot's summary (lead NEW -> QUALIFIED marks "already posted").
  async function saveDetailsAndNotify(
    customer: { id: string; name: string | null; phone: string },
    lead: { id: string; status: string; requirements?: unknown; eventType: string | null; eventDate: Date | null; expectedGuests: number | null } | null,
    x: { customerName?: string; eventSlot?: string; eventType?: string; eventDate?: string; expectedGuests?: number },
    pn?: string,
    confirm?: { confirmed: boolean; summary?: string }
  ) {
    const date = x.eventDate && !isNaN(Date.parse(x.eventDate)) ? new Date(x.eventDate) : undefined;
    const name = x.customerName ?? customer.name ?? undefined;
    if (x.customerName && x.customerName !== customer.name) await db.customer.update({ where: { id: customer.id }, data: { name: x.customerName } });
    if (!x.eventType && !date && !x.expectedGuests && !x.eventSlot && !(confirm?.confirmed && lead)) return;
    const requirements = x.eventSlot ? { ...(lead?.requirements as object | null), eventSlot: x.eventSlot } : undefined;
    const data = { requirements, eventType: x.eventType ?? undefined, eventDate: date, expectedGuests: x.expectedGuests ?? undefined };
    const saved = lead
      ? await db.lead.update({ where: { id: lead.id }, data })
      : await db.lead.create({ data: { tenantId: tenantId, customerId: customer.id, ...data } });
    if (!confirm?.confirmed || saved.status !== "NEW" || !saved.eventType || !saved.eventDate || !saved.expectedGuests) return;
    const mobile = pn ?? (customer.phone.length <= 13 ? customer.phone : "not available (hidden by WhatsApp)");
    try {
      await gw.sendToGroup(groupName, [
        "*New enquiry (WhatsApp bot) - confirmed by customer*",
        `Client: ${name ?? "Not provided"}`,
        `Mobile: ${mobile}`,
        `Event: ${saved.eventType}`,
        `Date: ${saved.eventDate.toISOString().slice(0, 10)}`,
        `Slot: ${(saved.requirements as { eventSlot?: string } | null)?.eventSlot ?? "Not provided"}`,
        `Guests: ${saved.expectedGuests}`,
        ...(confirm.summary ? ["", `Summary: ${confirm.summary}`] : [])
      ].join("\n"));
      await db.lead.update({ where: { id: saved.id }, data: { status: "QUALIFIED" } });
    } catch (err) { console.error("Could not post enquiry to group; will retry on the customer's next message", err); }
  }

  const gw: BaileysGateway = new BaileysGateway(
    tenant.id,
    path.resolve(process.env.WHATSAPP_AUTH_DIR ?? ".auth", tenant.id),
    async m => { try {
      const phone = m.jid.split("@")[0]!;
      const customer = (await db.customer.findFirst({ where: { tenantId: tenant.id, phone } }))
        ?? (await db.customer.create({ data: { tenantId: tenant.id, phone } }));
      const convo = (await db.conversation.findFirst({ where: { tenantId: tenant.id, customerId: customer.id } }))
        ?? (await db.conversation.create({ data: { tenantId: tenant.id, customerId: customer.id } }));

      // Dedupe on the (conversationId, providerMessageId) unique key.
      const dup = await db.message.findFirst({ where: { conversationId: convo.id, providerMessageId: m.providerMessageId } });
      if (dup) return;
      await db.message.create({
        data: { conversationId: convo.id, providerMessageId: m.providerMessageId, direction: "INBOUND", content: m.text, status: "RECEIVED", createdAt: m.timestamp, metadata: { jid: m.jid, pn: m.phoneNumber } }
      });
      await db.conversation.update({ where: { id: convo.id }, data: { lastMessageAt: m.timestamp } });

      if (convo.mode !== "BOT") return; // human takeover / paused: never auto-reply

      const [history, docs] = await Promise.all([
        db.message.findMany({ where: { conversationId: convo.id }, orderBy: { createdAt: "desc" }, take: 11 }),
        db.knowledgeDocument.findMany({ where: { tenantId: tenant.id, isActive: true } })
      ]);
      const lead = await db.lead.findFirst({ where: { tenantId: tenant.id, customerId: customer.id }, orderBy: { createdAt: "desc" } });
      const collected = [
        customer.name && `name: ${customer.name}`,
        lead?.eventType && `event type: ${lead.eventType}`,
        lead?.eventDate && `event date: ${lead.eventDate.toISOString().slice(0, 10)}`,
        lead?.expectedGuests && `guests: ${lead.expectedGuests}`,
        (lead?.requirements as { eventSlot?: string } | null)?.eventSlot && `slot: ${(lead!.requirements as { eventSlot: string }).eventSlot}`
      ].filter(Boolean).join(", ");
      const sentBefore = await db.message.findMany({ where: { conversationId: convo.id, direction: "OUTBOUND" }, orderBy: { createdAt: "desc" }, take: 50, select: { metadata: true } });
      const filesSent = [...new Set(sentBefore.flatMap(x => ((x.metadata as { files?: string[] } | null)?.files ?? [])))];
      const result = await generateReply(m.text, {
        businessName: tenant.name,
        collected,
        filesSent,
        knowledge: docs.map(d => `${d.title}: ${d.content}`),
        conversationHistory: history.slice(1).reverse().map(h => ({
          role: h.direction === "INBOUND" ? "user" as const : "assistant" as const,
          content: h.content
        }))
      });

      const sentId = await gw.sendText(m.jid, result.reply);
      await db.message.create({
        data: { conversationId: convo.id, providerMessageId: sentId, direction: "OUTBOUND", content: result.reply, status: "SENT", sentAt: new Date(), metadata: { files: result.sendFiles } }
      });
      for (const key of (result.sendFiles as FileKey[]).filter(k => !filesSent.includes(k))) { // never resend a file
        const f = FILES[key];
        try {
          if (f.kind === "document") await gw.sendDocument(m.jid, f.url, f.fileName, f.mimetype);
          else for (const [i, url] of f.urls.entries()) await gw.sendImage(m.jid, url, i === 0 ? f.caption : undefined);
        } catch (err) { console.error(`Could not send ${key}`, err); }
      }
      await saveDetailsAndNotify(customer, lead, result.extracted, m.phoneNumber, { confirmed: result.confirmed, summary: result.summary });
      // Send the handoff reply first, then stop the bot so a person takes over.
      if (result.needsHuman) await db.conversation.update({ where: { id: convo.id }, data: { mode: "HUMAN" } });
    } catch (err) { console.error("Failed to handle incoming message", err); } // a bad AI call must not crash the worker
    },
    qr => QRCode.toString(qr, { type: "terminal", small: true }).then(s => console.log("Scan with WhatsApp > Linked Devices:\n" + s)),
    status => {
      console.log("WhatsApp:", status); void setStatus(status);
      if (status === "CONNECTED") setTimeout(() => gw.groupExists(groupName).then(
        ok => console.log(ok ? `Staff group "${groupName}" found` : `WARNING: staff group "${groupName}" NOT found; enquiries cannot be posted. Add this number to the group.`)
      ).catch(() => {}), 5000);
    }
  );
  await gw.start();


  // Auto follow-up: when the customer goes quiet, nudge every 2h, max 3 per silence, never 22:00-10:00 IST.
  // shortcut: fixed text, 5-min poll, no opt-out keyword detection; use the BullMQ followup queue if per-lead schedules are needed.
  let ticking = false;
  setInterval(async () => {
    const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false }).format(new Date()));
    if (ticking || hour < 10 || hour >= 22) return;
    ticking = true;
    try {
      const convos = await db.conversation.findMany({
        where: { tenantId, mode: "BOT", lastMessageAt: { gt: new Date(Date.now() - 24 * 3600e3) } },
        include: { customer: true }, take: 200
      });
      for (const c of convos) {
        const last = await db.message.findFirst({ where: { conversationId: c.id }, orderBy: { createdAt: "desc" } });
        if (!last || last.direction !== "OUTBOUND" || last.status !== "SENT" || Date.now() - last.createdAt.getTime() < 2 * 3600e3) continue;
        const lead = await db.lead.findFirst({ where: { tenantId, customerId: c.customerId }, orderBy: { createdAt: "desc" } });
        if (lead && (lead.status === "BOOKED" || lead.status === "LOST")) continue;
        const inbound = await db.message.findFirst({ where: { conversationId: c.id, direction: "INBOUND" }, orderBy: { createdAt: "desc" } });
        if (!inbound) continue;
        const sent = await db.message.findMany({ where: { conversationId: c.id, direction: "OUTBOUND", createdAt: { gt: inbound.createdAt } }, select: { metadata: true } });
        if (sent.filter(x => (x.metadata as { followup?: boolean } | null)?.followup).length >= 3) continue;
        const text = `Hi${c.customer.name ? " " + c.customer.name : ""}, just checking in. Are you still planning your event at ${tenant.name}? Reply here and we will be happy to help.`;
        const p = c.customer.phone; // old rows have no stored jid; >13 digits are LIDs (same rule as the outbox)
        const jid = (inbound.metadata as { jid?: string } | null)?.jid ?? `${p}@${p.length > 13 ? "lid" : "s.whatsapp.net"}`;
        const id = await gw.sendText(jid, text);
        await db.message.create({ data: { conversationId: c.id, providerMessageId: id, direction: "OUTBOUND", content: text, status: "SENT", sentAt: new Date(), metadata: { followup: true } } });
      }
    } catch (err) { console.error("Follow-up tick failed", err); } finally { ticking = false; }
  }, 5 * 60e3);

  // Outbox: lets the API/scripts send a message through the single live WhatsApp socket.
  const outbox = new Worker("outbox", async job => {
    const { conversationId, text, messageId } = job.data as { conversationId: string; text: string; messageId?: string };
    const row = messageId ? await db.message.findUnique({ where: { id: messageId } }) : null;
    if (row && row.status === "SENT") return; // a stalled job was re-run after it already went out: never send twice
    const convo = await db.conversation.findFirst({ where: { id: conversationId, tenantId: tenant.id }, include: { customer: true } });
    if (!convo) throw new Error("Conversation not found");
    const last = await db.message.findFirst({ where: { conversationId, direction: "INBOUND" }, orderBy: { createdAt: "desc" } });
    // shortcut: old rows have no stored jid; >13 digits are WhatsApp LIDs, not phone numbers. Drop once all rows have metadata.jid.
    const p = convo.customer.phone;
    const jid = (last?.metadata as { jid?: string } | null)?.jid ?? `${p}@${p.length > 13 ? "lid" : "s.whatsapp.net"}`;
    const sentId = await gw.sendText(jid, text);
    const done = { providerMessageId: sentId, status: "SENT" as const, sentAt: new Date() };
    if (row) await db.message.update({ where: { id: row.id }, data: done });
    else await db.message.create({ data: { conversationId, direction: "OUTBOUND", content: text, ...done } });
  }, { connection: redis });
  // After the last retry, show the failure in the chat instead of losing the reply.
  outbox.on("failed", (job, err) => {
    console.error("Outbox send failed", job?.id, err.message);
    const id = job?.data?.messageId as string | undefined;
    if (id && job && job.attemptsMade >= (job.opts.attempts ?? 1)) void db.message.update({ where: { id }, data: { status: "FAILED" } }).catch(console.error);
  });
  return gw;
}
