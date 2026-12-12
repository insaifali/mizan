import { beforeEach, expect, it, vi } from "vitest";

const f = vi.hoisted(() => ({
  requireMembership: vi.fn(),
  requireUser: vi.fn(),
  transaction: vi.fn(),
  lockForRoles: vi.fn(),
  writeAudit: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/auth", () => ({
  requireMembership: f.requireMembership,
  requireUser: f.requireUser,
}));
vi.mock("@/lib/db", () => ({ prisma: { $transaction: f.transaction } }));
vi.mock("@/server/audit", () => ({ writeAudit: f.writeAudit }));
vi.mock("../organisation-lock", () => ({ lockForRoles: f.lockForRoles }));

import { savePurchase, saveExpense, changePurchaseStatus, changeExpenseStatus } from "../spending";
import { purchaseSchema, expenseSchema } from "@/lib/business/spending";
import { sumPurchaseDocument } from "@/lib/engines/business/purchases";

const supplier = "00000000-0000-4000-8000-000000000001";
const purchase = {
  partyId: supplier,
  supplierInvoiceNo: "SUP-01",
  invoiceDate: "2026-12-01",
  isImport: false,
  lines: [
    {
      description: "Stock",
      net: "100",
      vat: "18",
      inputVatStatus: "CLAIMABLE",
      deductibility: "FULL",
      isCapitalAsset: false,
    },
  ],
};
const expense = {
  date: "2026-12-01",
  category: "Utilities",
  description: "",
  amount: "100",
  deductibility: "PARTIAL",
  deductiblePct: "40",
};

function form(input: unknown) {
  const out = new FormData();
  out.set("payload", JSON.stringify(input));
  return out;
}

beforeEach(() => {
  vi.resetAllMocks();
  f.requireMembership.mockResolvedValue({ organisationId: "org-a" });
  f.requireUser.mockResolvedValue({ id: "user-a" });
});

it("requires a write role on purchases and expenses", async () => {
  f.requireMembership.mockRejectedValue(new Error("Denied"));
  for (const action of [savePurchase, saveExpense, changePurchaseStatus, changeExpenseStatus]) {
    await expect(action("other-org", form({}))).rejects.toThrow("Denied");
  }
  expect(f.requireMembership).toHaveBeenCalledWith("other-org", [
    "OWNER",
    "ACCOUNTANT",
    "BOOKKEEPER",
  ]);
  expect(f.transaction).not.toHaveBeenCalled();
});

it("validates import evidence and partial percentages", () => {
  expect(purchaseSchema.safeParse({ ...purchase, isImport: true }).success).toBe(false);
  expect(
    purchaseSchema.safeParse({ ...purchase, isImport: true, customsDeclDate: "2026-12-02" })
      .success,
  ).toBe(true);
  for (const deductiblePct of [undefined, "0", "100", "garbage"]) {
    expect(expenseSchema.safeParse({ ...expense, deductiblePct }).success).toBe(false);
  }
  expect(expenseSchema.safeParse(expense).success).toBe(true);
});

it("blocks a purchase in a closed VAT or CIT period before looking up its supplier", async () => {
  const tx = { taxPeriod: { findFirst: vi.fn().mockResolvedValue({ id: "locked" }) } };
  f.transaction.mockImplementation((operation) => operation(tx));
  expect((await savePurchase("my-org", form(purchase))).error).toContain("no longer open");
  expect(tx.taxPeriod.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({ organisationId: "org-a", taxType: { in: ["VAT", "CIT"] } }),
    }),
  );
  expect(f.writeAudit).not.toHaveBeenCalled();
});

it("scopes supplier lookup to the active organisation", async () => {
  const tx = {
    taxPeriod: {
      findFirst: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
    },
    party: { findFirst: vi.fn().mockResolvedValue(null) },
  };
  f.transaction.mockImplementation((operation) => operation(tx));
  expect((await savePurchase("my-org", form(purchase))).error).toContain("this workspace");
  expect(tx.party.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({ where: { organisationId: "org-a", id: supplier, isSupplier: true } }),
  );
});

it("posts a quick expense in the same transaction as both audit events", async () => {
  const tx = {
    taxPeriod: {
      findFirst: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
    },
    expense: { create: vi.fn().mockResolvedValue({ id: "expense", status: "POSTED" }) },
  };
  f.transaction.mockImplementation((operation) => operation(tx));
  await expect(saveExpense("my-org", form({ ...expense, postNow: true }))).resolves.toEqual({
    success: true,
  });
  expect(tx.expense.create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        organisationId: "org-a",
        status: "POSTED",
        deductiblePct: "40",
      }),
    }),
  );
  expect(f.writeAudit).toHaveBeenCalledWith(
    tx,
    expect.objectContaining({ organisationId: "org-a", action: "create_expense" }),
  );
  expect(f.writeAudit).toHaveBeenCalledWith(
    tx,
    expect.objectContaining({ organisationId: "org-a", action: "post_expense" }),
  );
});

it("adds the amounts from the supplier's document without inventing VAT", () => {
  const result = sumPurchaseDocument([
    { net: "100.01", vat: "18.02" },
    { net: "0.10", vat: "0" },
  ]);
  expect([result.net, result.vat, result.gross].map((value) => value.toFixed(2))).toEqual([
    "100.11",
    "18.02",
    "118.13",
  ]);
});
