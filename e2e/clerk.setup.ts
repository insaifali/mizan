import { clerkSetup } from "@clerk/testing/playwright";
import { test } from "@playwright/test";

test("obtain Clerk development testing token", async () => {
  await clerkSetup();
});
