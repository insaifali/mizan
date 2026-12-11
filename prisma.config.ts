// Prisma 7 configuration. Prisma 7 does NOT load env files by itself,
// so we load .env.local here (the same file Next.js uses).
import { config } from "dotenv";
import { defineConfig } from "prisma/config";

config({ path: ".env.local" });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Migrations use the DIRECT (non-pooled) Neon connection when available.
    url: process.env.DIRECT_URL || process.env.DATABASE_URL || "",
  },
});
