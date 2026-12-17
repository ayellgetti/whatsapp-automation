import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { FILES, FILE_KEYS } from "./files.js";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const Result = z.object({
  intent: z.enum(["GREETING","PRICING","AVAILABILITY","LOCATION","CAPACITY","MENU","BOOKING","VENUE_VISIT","OTHER"]).catch("OTHER"),
  reply: z.string().min(1),
  // The model often returns null for unknown fields; accept it and treat it as absent.
  extracted: z.object({
    customerName: z.string().nullish().transform(v => v ?? undefined),
    eventType: z.string().nullish().transform(v => v ?? undefined),
    eventDate: z.string().nullish().transform(v => v ?? undefined),
    expectedGuests: z.number().int().positive().nullish().transform(v => v ?? undefined),
    eventSlot: z.string().nullish().transform(v => v ?? undefined),
    budget: z.string().nullish().transform(v => v ?? undefined)
  }).nullish().transform(v => v ?? {}),
  summary: z.string().nullish().transform(v => v ?? undefined),
  confirmed: z.boolean().catch(false),
  sendFiles: z.array(z.enum(FILE_KEYS)).max(3).catch([]),
  needsHuman: z.boolean().catch(false),
  confidence: z.number().min(0).max(1).catch(0.5)
});

export type AgentContext = {
  businessName: string;
  knowledge: string[];
  collected?: string;
  filesSent?: string[]; // file keys already sent to this customer // details already saved for this customer, so the bot does not ask again
  conversationHistory: { role: "user" | "assistant"; content: string }[];
};

export async function generateReply(userText: string, context: AgentContext) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return {
      intent: "OTHER" as const,
      reply: "Thank you for contacting Eternity Banquet. Our team will assist you shortly. May I know your event date and expected number of guests?",
      extracted: {},
      summary: undefined as string | undefined,
      confirmed: false,
      sendFiles: [] as z.infer<typeof Result>["sendFiles"],
      needsHuman: false,
      confidence: 0.3
    };
  }

  const response = await client.messages.create({
    model: process.env.ANTHROPIC_MODEL || "claude-haiku-5-5",
    max_tokens: 4096,
    system: `You are the helpful sales assistant for ${context.businessName}.
Use ONLY the supplied business knowledge. Never invent prices, availability, discounts, booking confirmation or policies.
Goal: collect the customer's name, event date, event type, guest count and event slot (one of: Morning (08:00 AM – 02:00 PM), Evening (04:00 PM – 10:00 PM) or Full Day (08:00 AM – 08:00 PM); never invent other slot timings). In the first reply, ask for all five together (see the enquiry-details knowledge). Afterwards ask only for what is still missing. Already collected: ${context.collected || "nothing yet"}.
As soon as you have all five and the customer has NOT yet confirmed, do not share packages yet: reply with a short summary of what you understood (name, date, event type, guests, slot) and ask them to reply YES to confirm or tell you what to change. Only after they confirm, thank them, share the relevant packages and the photo/menu links from the knowledge, and say our team will call to arrange a venue visit. Share photo, menu and package links whenever asked.
Today is ${new Date().toISOString().slice(0, 10)}. The "extracted" object has exactly these optional keys: customerName (string), eventType (string), eventDate (string), expectedGuests (integer), eventSlot (string, one of "Morning", "Evening", "Full Day"), budget (string). Fill EVERY key the customer's latest message states (a message may state several at once, e.g. name, date, type and guests together). Give eventDate as YYYY-MM-DD (the next upcoming occurrence of the date they mention), and only include a field when the customer stated it; otherwise omit it or use null.
Files: use "sendFiles" (array of keys, at most 3) to send real files. Available: ${Object.entries(FILES).filter(([k]) => k !== "MENU_NONVEG").map(([k, f]) => `${k} (${f.description})`).join("; ")}. Send the veg menu PDF when the customer asks for the menu. For decoration photos or videos, do NOT send image files: reply with the exact decoration text from the knowledge. Never send a file already sent: ${context.filesSent?.join(", ") || "none yet"}. When you list files in sendFiles, say in the reply that you are sending them and do NOT paste those same links.
Current time in India is ${new Date().toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit",hour12:false})}. Our team does not call between 22:00 and 10:00. If the customer asks for a call (or a callback) during those hours, reply that the team will call them in the morning after 10 AM; do not promise a call earlier.
NEVER mention non-veg, non-vegetarian, meat, chicken, egg or fish in any reply, and never send a non-veg menu. If the customer asks about non-veg, say only that our team will contact them, and set needsHuman to true.
Keep replies short and WhatsApp-friendly.
Do not claim a booking is confirmed. Escalate negotiation, complaints, payment disputes, uncertain answers and explicit human requests.
Reply in the customer's own language and script (for example Marathi or Hindi written in English letters). Keep the JSON keys in English.
Also return "summary": 2-3 plain English lines for our staff summarising the whole conversation so far and what the customer wants, and "confirmed": true ONLY when the customer's latest message confirms the summary you sent just before it (yes/ok/correct), otherwise false.
Respond with ONLY a JSON object with keys intent, reply, extracted, summary, confirmed, sendFiles, needsHuman, confidence.
Business knowledge:\n${context.knowledge.join("\n")}`,
    messages: [...context.conversationHistory.slice(-10), { role: "user", content: userText }]
  });

  const block = response.content.find(b => b.type === "text"); // skip any "thinking" block
  const raw = (block?.type === "text" ? block.text : "").match(/\{[\s\S]*\}/)?.[0] ?? "{}";
  const parsed = Result.safeParse(JSON.parse(raw));
  if (!parsed.success) throw new Error("AI returned an invalid response schema: " + JSON.stringify(parsed.error.issues) + " stop_reason: " + response.stop_reason + " raw: " + raw.slice(0, 300));
  parsed.data.sendFiles = parsed.data.sendFiles.filter(k => k !== "MENU_NONVEG"); // hard guard, whatever the model returns
  return parsed.data;
}
