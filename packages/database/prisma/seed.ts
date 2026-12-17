import { PrismaClient } from "@prisma/client";
import { knowledge } from "./knowledge.js";
const db = new PrismaClient();

async function main() {
  await db.tenant.upsert({
    where: { slug: "eternity-banquet" },
    update: {},
    create: {
      name: "Eternity Banquet",
      slug: "eternity-banquet",
      timezone: "Asia/Kolkata",
      settings: {
        address: "Charkop, Kandivali West, Mumbai, Maharashtra 400067",
        seatingCapacity: 250,
        runningCapacity: 400,
        websiteMenu: "https://banquet-manager.netlify.app/menu-selection",
        maps: "https://maps.app.goo.gl/HheP6zr9LLzHH3M56"
      },
      knowledge: {
        create: [
          { title: "Venue capacity", category: "VENUE", content: "Eternity Banquet has seating capacity for 250 chairs and running capacity for approximately 400 guests." },
          { title: "Location", category: "VENUE", content: "Eternity Banquet is in Charkop, Kandivali West, Mumbai, Maharashtra 400067. Near Tulsi Vihar and Sahyadri Nagar bus stop." },
          { title: "Services", category: "SERVICES", content: "Weddings, birthdays, engagements, baby showers, anniversaries, corporate events, family functions, food packages, decoration, venue visits and food tasting." }
        ]
      }
    }
  });
  const tenant = await db.tenant.findUniqueOrThrow({ where: { slug: "eternity-banquet" } });
  for (const k of knowledge) {
    const existing = await db.knowledgeDocument.findFirst({ where: { tenantId: tenant.id, title: k.title } });
    if (existing) await db.knowledgeDocument.update({ where: { id: existing.id }, data: k });
    else await db.knowledgeDocument.create({ data: { ...k, tenantId: tenant.id } });
  }
}
main().finally(() => db.$disconnect());
