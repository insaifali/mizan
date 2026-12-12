import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireMembership, findMany } = vi.hoisted(() => ({
  requireMembership: vi.fn(),
  findMany: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/server/auth", () => ({ requireMembership }));
vi.mock("@/lib/db", () => ({ prisma: { taxRuleSet: { findMany } } }));

import { getRule } from "../rules";
import { rate, vatRates } from "@/lib/rules/schemas";

const global = {
  id: "baseline",
  organisationId: null,
  status: "ENACTED",
  version: 1,
  params: { standardRate: "0.18", zeroRate: "0" },
  sourceUrl: "https://example.com/source",
  sourceNote: "Test legislation",
};
const override = { ...global, id: "private", organisationId: "verified-org" };

beforeEach(() => {
  vi.resetAllMocks();
  requireMembership.mockResolvedValue({
    organisationId: "verified-org",
    organisation: { countryCode: "LK" },
  });
});

describe("business rule selection", () => {
  it("checks membership before reading overrides or global data", async () => {
    requireMembership.mockRejectedValue(new Error("not found"));
    await expect(getRule("someone-elses-org", "VAT", "2026-11-01")).rejects.toThrow("not found");
    expect(findMany).not.toHaveBeenCalled();
  });

  it("scopes by organisation, country, type and inclusive effective date", async () => {
    findMany.mockResolvedValue([global, override]);
    const result = await getRule("my-org", "VAT", "2026-11-01");
    const date = new Date("2026-11-01T00:00:00Z");
    expect(requireMembership).toHaveBeenCalledWith("my-org");
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          countryCode: "LK",
          taxType: "VAT",
          code: "LK_VAT_STANDARD",
          status: { in: ["ENACTED", "NEEDS_VERIFICATION"] },
          effectiveFrom: { lte: date },
          AND: [
            { OR: [{ effectiveTo: null }, { effectiveTo: { gte: date } }] },
            { OR: [{ organisationId: "verified-org" }, { organisationId: null }] },
          ],
        },
        orderBy: [{ effectiveFrom: "desc" }, { version: "desc" }],
      }),
    );
    expect(result).toMatchObject({
      id: "private",
      sourceUrl: global.sourceUrl,
      params: global.params,
    });
  });

  it("selects each VAT version only within its effective dates", async () => {
    const baseline = { ...global, effectiveFrom: "2026-01-01", effectiveTo: "2026-11-30" };
    const replacement = {
      ...global,
      id: "replacement",
      version: 2,
      effectiveFrom: "2026-12-01",
      effectiveTo: null,
    };
    findMany.mockImplementation(({ where }) => {
      const asOf = where.effectiveFrom.lte.toISOString().slice(0, 10);
      return Promise.resolve(
        [replacement, baseline].filter(
          (row) => row.effectiveFrom <= asOf && (!row.effectiveTo || row.effectiveTo >= asOf),
        ),
      );
    });
    await expect(getRule("my-org", "VAT", "2025-12-31")).rejects.toThrow("Rule needs verification");
    await expect(getRule("my-org", "VAT", "2026-01-01")).resolves.toMatchObject({ id: "baseline" });
    await expect(getRule("my-org", "VAT", "2026-11-30")).resolves.toMatchObject({ id: "baseline" });
    await expect(getRule("my-org", "VAT", "2026-12-01")).resolves.toMatchObject({
      id: "replacement",
    });
  });

  it("blocks an unverified override rather than falling back to an enacted global rule", async () => {
    findMany.mockResolvedValue([{ ...override, status: "NEEDS_VERIFICATION", params: {} }, global]);
    await expect(getRule("my-org", "VAT", "2026-11-01")).rejects.toThrow("Rule needs verification");
  });

  it("blocks unsupported or malformed rules, and ignores a foreign tenant row", async () => {
    findMany.mockResolvedValue([{ ...override, organisationId: "foreign-id" }]);
    await expect(getRule("my-org", "VAT", "2026-11-01")).rejects.toThrow("Rule needs verification");
    findMany.mockResolvedValue([{ ...global, params: { standardRate: 0.18, zeroRate: "0" } }]);
    await expect(getRule("my-org", "VAT", "2026-11-01")).rejects.toThrow("Rule needs verification");
    await expect(getRule("my-org", "VAT", "2026-02-30")).rejects.toThrow("Rule needs verification");
    await expect(getRule("my-org", "VAT", "2026-11-01", "LK_CIT")).rejects.toThrow(
      "Rule needs verification",
    );
  });

  it("requires a source and rejects proposed data", async () => {
    findMany.mockResolvedValue([{ ...global, sourceUrl: "" }]);
    await expect(getRule("my-org", "VAT", "2026-11-01")).rejects.toThrow("Rule needs verification");
    findMany.mockResolvedValue([{ ...global, status: "PROPOSED" }]);
    await expect(getRule("my-org", "VAT", "2026-11-01")).rejects.toThrow("Rule needs verification");
  });
});

describe("business rule parameters", () => {
  it.each(["invalid", "1e-2", "-0.2", "1.01", "0.01234", 0.18, {}, null])(
    "rejects %j as a rate",
    (input) => {
      expect(rate.safeParse(input).success).toBe(false);
    },
  );

  it("requires an exact zero-rate entry and the standard decimal rate", () => {
    expect(vatRates.safeParse({ standardRate: "0.18", zeroRate: "0" }).success).toBe(true);
    expect(vatRates.safeParse({ standardRate: "0.18", zeroRate: "0.1" }).success).toBe(false);
    expect(vatRates.safeParse({}).success).toBe(false);
  });
});
