// Prisma 7 configuration. Prisma 7 does NOT load env files by itself,
// so we load .env.local here (the same file Next.js uses).
import { config } from "dotenv";
import { defineConfig } from "prisma/config";

config({ path: ".env.local" });

// Keep Prisma's direct connection open long enough for a Neon compute to wake.
let migrationUrl = process.env.DIRECT_URL || process.env.DATABASE_URL || "";
if (migrationUrl.startsWith("postgresql://") || migrationUrl.startsWith("postgres://")) {
  const url = new URL(migrationUrl);
  if (url.hostname.endsWith(".neon.tech") && !url.searchParams.has("connect_timeout")) {
    url.searchParams.set("connect_timeout", "20");
    migrationUrl = url.href;
  }
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Migrations use the DIRECT (non-pooled) Neon connection when available.
    url: migrationUrl,
  },
});
