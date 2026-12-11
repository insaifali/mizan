import { config } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { sriLankaBusinessRules } from "./business-rules";

config({ path: ".env.local", quiet: true });
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("Set DATABASE_URL before seeding business rules.");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
try {
  // Keep published rule versions immutable. Corrections go in a new version.
  const { count } = await prisma.taxRuleSet.createMany({
    data: sriLankaBusinessRules,
    skipDuplicates: true,
  });
  console.log(
    `Inserted ${count} of ${sriLankaBusinessRules.length} Sri Lanka business rule versions.`,
  );
} catch (error) {
  console.error("Business rule seed failed.", error instanceof Error ? error.name : "");
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
