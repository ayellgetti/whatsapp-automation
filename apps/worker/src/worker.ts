import { Worker } from "bullmq";
import { PrismaClient } from "@prisma/client";
import { redis } from "@crm/automation/src/queue.js";
import { startWhatsApp } from "./whatsapp.js";

const db = new PrismaClient();

// Connect a tenant-specific WhatsApp gateway registry here.
// This worker deliberately fails closed until a session adapter is configured.
const worker = new Worker("followups", async job => {
  const { tenantId, leadId, stage } = job.data as {
    tenantId: string; leadId: string; stage: string;
  };

  const followup = await db.followUp.findFirst({
    where: { tenantId, leadId, stage, status: "PENDING" },
    include: { lead: { include: { customer: true } } }
  });
  if (!followup) return { skipped: "Follow-up not pending" };

  const serviceConsent = await db.consent.findFirst({
    where: { customerId: followup.lead.customerId, category: "SERVICE", status: "GRANTED" }
  });
  if (!serviceConsent) {
    await db.followUp.update({ where: { id: followup.id }, data: { status: "CANCELLED", lastError: "No recorded messaging consent" } });
    return { skipped: "No recorded consent" };
  }

  // TODO: check latest inbound message, booking state, opt-out, send-window/template eligibility,
  // and human takeover before invoking the tenant's WhatsApp adapter.
  // Never send a follow-up merely because a delayed queue job became due.
  await db.followUp.update({
    where: { id: followup.id },
    data: { status: "CANCELLED", lastError: "WhatsApp sender adapter not configured; fail-closed safety" }
  });
  return { skipped: "Sender adapter not configured" };
}, { connection: redis, concurrency: 10 });

worker.on("failed", (job, err) => console.error("Follow-up job failed", job?.id, err));
console.log("Follow-up worker started");
startWhatsApp().catch(err => console.error("WhatsApp failed to start", err));
