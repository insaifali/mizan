import { expect, it, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";

vi.mock("server-only", () => ({}));
vi.mock("@/server/audit", () => ({ writeAudit: vi.fn() }));

import { assertOpenPeriods } from "../period-lock";
import { writeAudit } from "@/server/audit";

function fixture(closed: { id: string } | null) {
  const taxPeriod = {
    findFirst: vi.fn().mockResolvedValue(closed),
    findMany: vi.fn().mockResolvedValue([{ id: "reviewed" }]),
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
  };
  return { taxPeriod, tx: { taxPeriod } as unknown as Prisma.TransactionClient };
}

it("changes a reviewed period to in review while retaining its last computation", async () => {
  const { tx, taxPeriod } = fixture(null);
  const date = new Date("2026-11-15");
  await assertOpenPeriods(tx, "org", [date], ["VAT"], "actor");
  expect(taxPeriod.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: {
        organisationId: "org",
        taxType: { in: ["VAT"] },
        status: "REVIEWED",
        OR: [{ periodStart: { lte: date }, periodEnd: { gte: date } }],
      },
    }),
  );
  expect(taxPeriod.updateMany).toHaveBeenCalledWith({
    where: { organisationId: "org", id: "reviewed", status: "REVIEWED" },
    data: { status: "IN_REVIEW", reviewedAt: null, reviewedById: null },
  });
  expect(writeAudit).toHaveBeenCalledWith(
    tx,
    expect.objectContaining({
      organisationId: "org",
      actorUserId: "actor",
      action: "period_figures_changed",
    }),
  );
});

it("blocks a document affecting a filed or locked period before changing any review", async () => {
  const { tx, taxPeriod } = fixture({ id: "locked" });
  await expect(
    assertOpenPeriods(tx, "org", [new Date("2026-11-15")], ["CIT"], "actor"),
  ).rejects.toThrow(/filed or locked/);
  expect(taxPeriod.findMany).not.toHaveBeenCalled();
  expect(taxPeriod.updateMany).not.toHaveBeenCalled();
});
