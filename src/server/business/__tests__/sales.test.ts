import { beforeEach, expect, it, vi } from "vitest";

const f = vi.hoisted(() => ({
  requireMembership: vi.fn(),
  requireUser: vi.fn(),
  transaction: vi.fn(),
  lockForRoles: vi.fn(),
  getRule: vi.fn(),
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
vi.mock("../rules", () => ({ getRule: f.getRule }));

import { changeSalesStatus, saveSalesInvoice } from "../sales";
import { saveParty } from "../parties";

const partyId = "00000000-0000-4000-8000-000000000001";
const invoice = {
  partyId,
  issueDate: "2026-12-01",
  pricesIncludeVat: true,
  lines: [
    {
      description: "Item",
      quantity: "1",
      unitPrice: "118",
      vatTreatment: "STANDARD",
      ssclActivity: "SERVICE",
    },
  ],
};
function form(payload: unknown) {
  const data = new FormData();
  data.set("payload", JSON.stringify(payload));
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  f.requireMembership.mockResolvedValue({ organisationId: "org-a", role: "OWNER" });
  f.requireUser.mockResolvedValue({ id: "user-a" });
});

it("requires a sales write role before reading through any sales mutation", async () => {
  f.requireMembership.mockRejectedValue(new Error("Not found"));
  for (const action of [saveSalesInvoice, changeSalesStatus, saveParty]) {
    await expect(action("some-org", form(invoice))).rejects.toThrow("Not found");
  }
  expect(f.requireMembership).toHaveBeenCalledWith("some-org", [
    "OWNER",
    "ACCOUNTANT",
    "BOOKKEEPER",
  ]);
  expect(f.transaction).not.toHaveBeenCalled();
});

it("rejects a closed affected period before looking up the customer or VAT rule", async () => {
  const tx = { taxPeriod: { findFirst: vi.fn().mockResolvedValue({ id: "locked" }) } };
  f.transaction.mockImplementation((operation) => operation(tx));
  expect((await saveSalesInvoice("my-org", form(invoice))).error).toContain("no longer open");
  expect(tx.taxPeriod.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({
        organisationId: "org-a",
        status: { in: ["FILED", "LOCKED"] },
      }),
    }),
  );
  expect(f.getRule).not.toHaveBeenCalled();
  expect(f.writeAudit).not.toHaveBeenCalled();
});

it("cannot create an invoice for a customer from another organisation", async () => {
  const tx = {
    taxPeriod: {
      findFirst: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
    },
    party: { findFirst: vi.fn().mockResolvedValue(null) },
  };
  f.transaction.mockImplementation((operation) => operation(tx));
  expect((await saveSalesInvoice("my-org", form(invoice))).error).toContain("this workspace");
  expect(tx.party.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { organisationId: "org-a", id: partyId, isCustomer: true },
    }),
  );
  expect(f.getRule).not.toHaveBeenCalled();
});
