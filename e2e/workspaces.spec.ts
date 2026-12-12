import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, test, type Page } from "@playwright/test";

const token = () => randomUUID().slice(0, 10);
const testEmail = (role: string, run: string) => `mizan-e2e-${role}+clerk_test_${run}@example.com`;

async function signUp(page: Page, email: string) {
  await setupClerkTestingToken({ page });
  await page.goto("/sign-up", { waitUntil: "domcontentloaded" });
  const form = page.locator(".cl-signUp-root");
  try {
    await form.waitFor({ state: "visible" });
  } catch {
    // Retry loading the hosted component if Clerk's assets were temporarily unavailable.
    await page.reload({ waitUntil: "domcontentloaded" });
    await form.waitFor({ state: "visible" });
  }
  for (const [name, value] of [
    ["firstName", "Release"],
    ["lastName", "Test"],
    ["username", `mizan${token().replace("-", "")}`],
  ]) {
    const field = form.locator(`input[name="${name}"]`);
    if (await field.isVisible()) await field.fill(value);
  }
  await form.getByLabel("Email address", { exact: true }).fill(email);
  await form.getByLabel("Password", { exact: true }).fill(`Mizan-A4-${randomUUID()}`);
  const accepted = form.locator('input[name="legalAccepted"]');
  if (await accepted.isVisible()) await accepted.check();
  const verificationSent = page.waitForResponse(
    (response) => response.url().includes("prepare_verification") && response.ok(),
    { timeout: 25_000 },
  );
  await Promise.all([
    verificationSent,
    form.getByRole("button", { name: "Continue", exact: true }).click(),
  ]);
  await page.getByRole("textbox", { name: "Enter verification code" }).pressSequentially("424242");
  await page.waitForURL("**/onboarding", { waitUntil: "domcontentloaded" });
}

async function newBusiness(page: Page, name: string) {
  await page.getByRole("link", { name: /^Business Set up/ }).click();
  await page.getByLabel("Legal business name").fill(name);
  await page.getByLabel("Entity type").selectOption("COMPANY");
  await page.getByLabel("Business sector").selectOption("STANDARD");
  await page.getByLabel("VAT registered").check();
  await page.getByLabel("VAT filing frequency").selectOption("MONTHLY");
  await page.getByRole("button", { name: "Create business workspace" }).click();
  await page.waitForURL("**/b/*/dashboard", { waitUntil: "domcontentloaded" });
  return new URL(page.url()).pathname.replace(/\/dashboard$/, "");
}

async function addContact(page: Page, base: string, kind: "customer" | "supplier", name: string) {
  await page.goto(`${base}/${kind}s`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: `Add ${kind}` }).click();
  await page.getByRole("dialog").getByLabel("Name", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Save contact" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByText(name, { exact: true })).toBeVisible();
}

function previousMonth() {
  const [year, month] = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
  })
    .format(new Date())
    .split("-")
    .map(Number);
  return new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 7);
}

test("business onboarding, accountant invitation, VAT filing and locked document", async ({
  browser,
  page,
}) => {
  const run = token();
  const accountantEmail = testEmail("accountant", run);
  await signUp(page, testEmail("owner", run));
  const base = await newBusiness(page, `Release company ${run}`);
  await page.goto(`${base}/settings/members`, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Email address").fill(accountantEmail);
  await page.getByLabel("Role", { exact: true }).selectOption("ACCOUNTANT");
  await page.getByRole("button", { name: "Create invitation" }).click();
  const invitation = page.getByRole("textbox", { name: "Invitation link" });
  await expect(invitation).toBeVisible();
  const invite = await invitation.inputValue();
  const accountant = await browser.newContext({
    baseURL: process.env.E2E_BASE_URL,
    acceptDownloads: true,
  });
  try {
    const reviewer = await accountant.newPage();
    await setupClerkTestingToken({ page: reviewer });
    await reviewer.goto(invite, { waitUntil: "domcontentloaded" });
    await expect(reviewer.getByLabel("Invited email")).toHaveValue(accountantEmail);
    await reviewer.getByRole("button", { name: "Next", exact: true }).click();
    const password = `Mizan-A4-${randomUUID()}`;
    await reviewer.getByLabel("Choose a password").fill(password);
    await reviewer.getByLabel("Confirm password").fill(password);
    await reviewer.getByRole("button", { name: "Set password" }).click();
    await reviewer.getByLabel(/Verification code sent/).fill("424242");
    await reviewer.getByRole("button", { name: "Verify and join" }).click();
    await reviewer.waitForURL(`**${base}/dashboard`, { waitUntil: "domcontentloaded" });
    await expect(reviewer.getByText(/^accountant$/i)).toBeVisible();

    const month = previousMonth();
    const documentDate = `${month}-12`;
    const sample = "Example <release-note> & payment";
    await addContact(page, base, "customer", sample);
    await expect(page.locator("release-note")).toHaveCount(0);
    await addContact(page, base, "supplier", "Release Supplier");

    await page.goto(`${base}/sales`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "New invoice" }).click();
    let sheet = page.getByRole("dialog");
    await sheet.getByLabel("Customer", { exact: true }).selectOption({ label: sample });
    await sheet.getByLabel("Issue date").fill(documentDate);
    await sheet.getByLabel("Description").fill("Sale for release check");
    await sheet.getByLabel("Quantity").fill("1");
    await sheet.getByLabel(/Unit price/).fill("10000");
    await sheet.getByLabel("VAT treatment").selectOption("STANDARD");
    await sheet.getByRole("button", { name: "Save draft" }).click();
    await expect(sheet).toBeHidden();
    const sale = page.getByRole("button", { name: /^View / }).first();
    await sale.click();
    await sheet.getByRole("button", { name: "Post document" }).click();
    await expect(sheet).toBeHidden();

    await page.goto(`${base}/purchases`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /New purchase/ }).click();
    sheet = page.getByRole("dialog");
    await sheet.getByLabel("Supplier", { exact: true }).selectOption({ label: "Release Supplier" });
    await sheet.getByLabel("Supplier document number").fill("TEST-PURCHASE-001");
    await sheet.getByLabel("Invoice date").fill(documentDate);
    await sheet.getByLabel("Description").fill("Purchase for release check");
    await sheet.getByLabel(/Amount before VAT/).fill("5000");
    await sheet.getByLabel(/VAT on bill/).fill("900");
    await sheet.getByLabel("Input VAT").selectOption("CLAIMABLE");
    await sheet.getByRole("button", { name: "Save draft" }).click();
    await expect(sheet).toBeHidden();
    await page.getByRole("button", { name: "View TEST-PURCHASE-001" }).click();
    await sheet.getByRole("button", { name: "Post document" }).click();
    await expect(sheet).toBeHidden();

    const periodDate = `${month}-01`;
    await reviewer.goto(`${base}/tax/vat/${periodDate}`, { waitUntil: "domcontentloaded" });
    await reviewer.getByRole("link", { name: "Open period workflow" }).click();
    await reviewer.getByRole("button", { name: "Send for review" }).click();
    await expect(reviewer.getByRole("button", { name: "Mark reviewed" })).toBeVisible();
    await page.goto(`${base}/tax/periods/vat/${periodDate}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("button", { name: "Mark reviewed" })).toHaveCount(0);
    await reviewer.getByRole("button", { name: "Mark reviewed" }).click();
    await expect(reviewer.getByRole("heading", { name: /Frozen figures/ })).toBeVisible();
    const [frozenDownload] = await Promise.all([
      reviewer.waitForEvent("download"),
      reviewer.getByRole("link", { name: "Download frozen CSV" }).click(),
    ]);
    const frozenCsv = await readFile((await frozenDownload.path())!, "utf8");
    expect(frozenCsv).toContain('"Output VAT",1800.00');
    expect(frozenCsv).toContain('"Claimable input VAT",900.00');
    expect(frozenCsv).toContain('"Net VAT",900.00');
    await reviewer.getByLabel("IRD filing reference").fill(`TEST-IRD-${run}`);
    await reviewer.getByRole("button", { name: "Record filing" }).click();
    await expect(reviewer.getByText(`IRD filing reference TEST-IRD-${run}`)).toBeVisible();

    await page.goto(`${base}/tax/periods/vat/${periodDate}`, { waitUntil: "domcontentloaded" });
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Lock period" }).click();
    await expect(page.getByText("Documents in this period are locked.")).toBeVisible();

    await page.goto(`${base}/purchases`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "View TEST-PURCHASE-001" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Edit document" }).click();
    await page.getByRole("dialog").getByLabel("Description").fill("Blocked edit");
    await page.getByRole("dialog").getByRole("button", { name: "Save changes" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: /filed or locked|no longer open/ }),
    ).toBeVisible();
  } finally {
    await accountant.close();
  }
});

test("tenant isolation and personal-only income journey", async ({ browser, page }) => {
  const run = token();
  const outsider = await browser.newContext({
    baseURL: process.env.E2E_BASE_URL,
    acceptDownloads: true,
  });
  try {
    const personal = await outsider.newPage();
    await signUp(personal, testEmail("personal", run));
    await personal.getByRole("button", { name: /^Personal Track/ }).click();
    await personal.waitForURL("**/dashboard", { waitUntil: "domcontentloaded" });
    await expect(personal.getByRole("link", { name: "Entries", exact: true })).toBeVisible();
    const theme = personal.getByRole("button", { name: "Toggle light and dark mode" });
    const oldTheme = await personal.locator("html").getAttribute("class");
    await theme.click();
    await expect(personal.locator("html")).not.toHaveAttribute("class", oldTheme ?? "");
    await theme.click();
    for (const width of [375, 768, 1280]) {
      await personal.setViewportSize({ width, height: 900 });
      await expect(personal.getByRole("heading", { name: "Your dashboard" })).toBeVisible();
      await expect
        .poll(() => personal.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width);
    }

    await signUp(page, testEmail("second-owner", run));
    const base = await newBusiness(page, `Isolated company ${run}`);
    for (const path of [
      "dashboard",
      "sales",
      "audit",
      "settings/members",
      "reports/payments/download",
      "settings/privacy/export",
    ]) {
      expect((await personal.request.get(`${base}/${path}`, { timeout: 30_000 })).status()).toBe(
        404,
      );
    }
    await personal.goto("/entries", { waitUntil: "domcontentloaded" });
    const addEntry = personal
      .getByRole("main")
      .locator("header")
      .getByRole("button", { name: "Add entry", exact: true });
    const sheet = personal.getByRole("dialog");
    await expect(async () => {
      if (!(await sheet.isVisible())) await addEntry.click({ timeout: 3_000 });
      await expect(sheet).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 15_000 });
    await sheet.getByLabel("Category").selectOption({ label: "Salary" });
    await sheet.getByLabel("Date").fill("2026-06-15");
    await sheet.getByLabel(/^Amount/).fill("4300000");
    await sheet.getByLabel(/Note/).fill(`Personal release test ${run}`);
    await sheet.getByRole("button", { name: "Add entry" }).click();
    await expect(sheet).toBeHidden();
    await personal.goto("/tax?year=2026", { waitUntil: "domcontentloaded" });
    await expect(personal.getByText(/420,000\.00/).first()).toBeVisible();

    await personal.goto("/reports", { waitUntil: "domcontentloaded" });
    await personal.getByLabel("From", { exact: true }).fill("2026-06-01");
    await personal.getByLabel("To", { exact: true }).fill("2026-06-30");
    const [download] = await Promise.all([
      personal.waitForEvent("download"),
      personal.getByRole("button", { name: "Download CSV" }).click(),
    ]);
    const csvPath = await download.path();
    expect(csvPath).not.toBeNull();
    expect(await readFile(csvPath!, "utf8")).toContain(`Personal release test ${run}`);

    await personal.goto("/entries", { waitUntil: "domcontentloaded" });
    await personal.getByRole("button", { name: /^Edit Salary entry/ }).click();
    await sheet.getByRole("switch", { name: "Taxable income" }).click();
    await sheet.getByRole("button", { name: "Save changes" }).click();
    await expect(sheet).toBeHidden();
    await personal.goto("/tax?year=2026", { waitUntil: "domcontentloaded" });
    await expect(personal.getByText(/420,000\.00/)).toHaveCount(0);

    await personal.goto("/entries", { waitUntil: "domcontentloaded" });
    await personal.getByRole("button", { name: /^Delete Salary entry/ }).click();
    await personal.getByRole("dialog").getByRole("button", { name: "Delete entry" }).click();
    await expect(personal.getByRole("button", { name: /^Edit Salary entry/ })).toHaveCount(0);
  } finally {
    await outsider.close();
  }
});

test("scheduled jobs require a service secret", async ({ request }) => {
  for (const route of ["/api/cron/compliance", "/api/cron/privacy"]) {
    expect((await request.get(route, { timeout: 45_000 })).status()).toBe(401);
  }
});
