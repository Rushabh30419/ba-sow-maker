import { prisma } from "./prisma";
import { seedDocumentTypes } from "./seed-document-types";
import { seedPricing } from "./usage";

export async function seedAll(): Promise<void> {
  console.log("Seeding pricing data...");
  await seedPricing();
  console.log("Seeding document types...");
  await seedDocumentTypes();
  console.log("Seed complete.");
}

seedAll()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
