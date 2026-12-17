import { Queue } from "bullmq";
import IORedis from "ioredis";

export const redis = new IORedis(process.env.REDIS_URL ?? "redis://localhost:6379", {
  maxRetriesPerRequest: null
});

export const followupQueue = new Queue("followups", { connection: redis });

export const outboxQueue = new Queue("outbox", { connection: redis });

export async function enqueueFollowup(input: {
  tenantId: string; leadId: string; stage: string; delayMs: number;
}) {
  return followupQueue.add("send-followup", input, {
    delay: input.delayMs,
    jobId: `${input.leadId}-${input.stage}`,
    attempts: 3,
    backoff: { type: "exponential", delay: 30_000 },
    removeOnComplete: 1000,
    removeOnFail: 5000
  });
}
