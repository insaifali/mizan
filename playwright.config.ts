import { defineConfig } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const baseURL = process.env.E2E_BASE_URL;
if (!baseURL || !["localhost", "127.0.0.1"].includes(new URL(baseURL).hostname)) {
  throw new Error("Set E2E_BASE_URL to the local Mizan server backed by a test database.");
}
const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
if (
  !process.env.CLERK_SECRET_KEY?.startsWith("sk_test_") ||
  !publishableKey?.startsWith("pk_test_")
) {
  throw new Error("The release suite requires Clerk development keys.");
}
process.env.CLERK_PUBLISHABLE_KEY = publishableKey;

export default defineConfig({
  testDir: "./e2e",
  timeout: 180_000,
  workers: 1,
  use: {
    baseURL,
    browserName: "chromium",
    acceptDownloads: true,
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    viewport: { width: 1280, height: 900 },
    timezoneId: "Asia/Colombo",
    channel: process.env.E2E_BROWSER_CHANNEL,
  },
  projects: [
    { name: "auth", testMatch: "**/clerk.setup.ts" },
    { name: "release", testMatch: "**/*.spec.ts", dependencies: ["auth"] },
  ],
});
