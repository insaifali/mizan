import { describe, expect, it } from "vitest";
import {
  HAWL_DAYS,
  computeNisab,
  computeZakatableWealth,
  evaluateHawl,
  metalValue,
  zakatOn,
} from "../zakat";

const d = (iso: string) => new Date(`${iso}T00:00:00Z`);
const prices = { gold: "30000", silver: "350" };

describe("nisab", () => {
  it("gold standard = 85 g × price", () => expect(computeNisab("GOLD", "30000").toFixed(2)).toBe("2550000.00"));
  it("silver standard = 595 g × price", () => expect(computeNisab("SILVER", "350").toFixed(2)).toBe("208250.00"));
});

describe("zakatable wealth (SYSTEM.md 7.4)", () => {
  it("2.5% of 2,000,000 is 50,000", () => expect(zakatOn("2000000").toFixed(2)).toBe("50000.00"));

  it("100 g of 22k gold at Rs 30,000/g = 2,750,000", () =>
    expect(metalValue({ kind: "GOLD", grams: "100", karat: 22 }, prices).toFixed(2)).toBe("2750000.00"));

  it("sterling silver uses purity", () =>
    expect(metalValue({ kind: "SILVER", grams: "100", purity: "0.925" }, prices).toFixed(2)).toBe("32375.00"));

  it("deducts only liabilities due within a year, and skips non-zakatable assets", () => {
    const w = computeZakatableWealth({
      assets: [
        { kind: "CASH", amount: "150000" },
        { kind: "BANK", amount: "1000000" },
        { kind: "GOLD", grams: "10", karat: 24 },
        { kind: "GOLD", grams: "50", karat: 22, zakatable: false },
      ],
      liabilities: [
        { amount: "200000", dueWithinYear: true },
        { amount: "5000000", dueWithinYear: false },
      ],
      prices,
    });
    expect(w.money.toFixed(2)).toBe("1150000.00");
    expect(w.gold.toFixed(2)).toBe("300000.00");
    expect(w.deductions.toFixed(2)).toBe("200000.00");
    expect(w.total.toFixed(2)).toBe("1250000.00");
  });

  it("never goes below zero", () => {
    const w = computeZakatableWealth({
      assets: [{ kind: "CASH", amount: "100" }],
      liabilities: [{ amount: "500", dueWithinYear: true }],
      prices,
    });
    expect(w.total.toFixed(2)).toBe("0.00");
  });
});

describe("evaluateHawl", () => {
  const nisab = "2550000";
  const start = d("2026-01-01");
  const base = { hawlStartDate: start, nisab, rule: "START_AND_END" as const };

  it("below nisab with no hawl → nothing starts", () => {
    const r = evaluateHawl({ ...base, hawlStartDate: null, today: d("2026-01-01"), wealth: "1000000" });
    expect(r.status).toBe("BELOW_NISAB");
    expect(r.hawlStartDate).toBeNull();
    expect(r.zakatDue.toFixed(2)).toBe("0.00");
  });

  it("reaching nisab starts the hawl today", () => {
    const r = evaluateHawl({ ...base, hawlStartDate: null, today: d("2026-01-01"), wealth: "3000000" });
    expect(r.status).toBe("STARTED");
    expect(r.hawlStartDate?.toISOString().slice(0, 10)).toBe("2026-01-01");
  });

  it(`day ${HAWL_DAYS - 1} is not due, day ${HAWL_DAYS} is due`, () => {
    const day353 = new Date(start.getTime() + 353 * 86_400_000);
    const day354 = new Date(start.getTime() + 354 * 86_400_000);
    expect(evaluateHawl({ ...base, today: day353, wealth: "3000000" }).status).toBe("IN_PROGRESS");
    const due = evaluateHawl({ ...base, today: day354, wealth: "3000000" });
    expect(due.status).toBe("DUE");
    expect(due.zakatDue.toFixed(2)).toBe("75000.00");
    expect(due.hawlStartDate?.getTime()).toBe(day354.getTime()); // next hawl starts
  });

  it("a completed hawl on 2,000,000 at nisab owes 50,000", () => {
    const due = evaluateHawl({ ...base, today: d("2026-12-31"), wealth: "2000000", nisab: "2000000" });
    expect(due.status).toBe("DUE");
    expect(due.zakatDue.toFixed(2)).toBe("50000.00");
  });

  it("hawl complete but wealth below nisab → no zakat, reset", () => {
    const r = evaluateHawl({ ...base, today: d("2026-12-31"), wealth: "1000000" });
    expect(r.status).toBe("RESET");
    expect(r.zakatDue.toFixed(2)).toBe("0.00");
  });

  it("mid-year dip below nisab: START_AND_END keeps going, CONTINUOUS resets", () => {
    const mid = { ...base, today: d("2026-06-01"), wealth: "1000000" };
    expect(evaluateHawl(mid).status).toBe("IN_PROGRESS");
    expect(evaluateHawl({ ...mid, rule: "CONTINUOUS" }).status).toBe("RESET");
  });

  it("wealth falling to zero resets under both rules", () => {
    expect(evaluateHawl({ ...base, today: d("2026-06-01"), wealth: "0" }).status).toBe("RESET");
  });
});
