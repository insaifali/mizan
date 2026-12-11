import { describe, expect, it } from "vitest";
import {
  TaxRulesError,
  calculateAnnualTax,
  daysElapsed,
  daysInRange,
  getTaxYearRange,
  monthlySetAside,
  monthsRemaining,
  projectAnnualIncome,
  taxFundingProgress,
  type TaxRules,
} from "../tax";

// Sri Lanka YA 2026/27 (enacted): relief 1,800,000; 6/18/24/30% bands, 36% balance.
const LK_2026_27: TaxRules = {
  personalRelief: "1800000",
  brackets: [
    { width: "1000000", rate: "0.06" },
    { width: "500000", rate: "0.18" },
    { width: "500000", rate: "0.24" },
    { width: "500000", rate: "0.30" },
    { width: null, rate: "0.36" },
  ],
};

const tax = (income: string) => calculateAnnualTax(income, LK_2026_27).totalTax.toFixed(2);

describe("calculateAnnualTax — Sri Lanka 2026/27 worked examples (SYSTEM.md 6.5)", () => {
  it("income below relief pays nothing", () => expect(tax("1500000")).toBe("0.00"));
  it("income exactly at relief pays nothing", () => expect(tax("1800000")).toBe("0.00"));
  it("3,000,000 → 96,000 (1,000,000×6% + 200,000×18%)", () => expect(tax("3000000")).toBe("96000.00"));
  it("4,300,000 → 420,000 (published Daily FT example)", () => expect(tax("4300000")).toBe("420000.00"));
  it("6,000,000 → 1,032,000 (420,000 + 1,700,000×36%)", () => expect(tax("6000000")).toBe("1032000.00"));
  it("handles cents exactly: 1,800,000.50 → 0.03", () => expect(tax("1800000.50")).toBe("0.03"));
  it("zero income", () => expect(tax("0")).toBe("0.00"));

  it("returns a bracket breakdown that adds up to the total", () => {
    const r = calculateAnnualTax("6000000", LK_2026_27);
    expect(r.taxableIncome.toFixed(2)).toBe("4200000.00");
    expect(r.breakdown.map((b) => b.tax.toFixed(2))).toEqual([
      "60000.00",
      "90000.00",
      "120000.00",
      "150000.00",
      "612000.00",
    ]);
    expect(r.marginalRate.toString()).toBe("0.36");
    expect(r.effectiveRate.toDecimalPlaces(4).toString()).toBe("0.172");
  });

  it("marginal rate moves to the next band when a band is exactly full", () => {
    expect(calculateAnnualTax("2800000", LK_2026_27).marginalRate.toString()).toBe("0.18");
  });
});

describe("validateTaxRules", () => {
  const bad = (rules: TaxRules) => () => calculateAnnualTax("1000", rules);
  it("rejects a balance bracket that is not last", () =>
    expect(bad({ personalRelief: 0, brackets: [{ width: null, rate: 0.1 }, { width: null, rate: 0.2 }] })).toThrow(TaxRulesError));
  it("rejects a last bracket with a width", () =>
    expect(bad({ personalRelief: 0, brackets: [{ width: 100, rate: 0.1 }] })).toThrow(TaxRulesError));
  it("rejects negative rates", () =>
    expect(bad({ personalRelief: 0, brackets: [{ width: null, rate: -0.1 }] })).toThrow(TaxRulesError));
  it("rejects rates above 100%", () =>
    expect(bad({ personalRelief: 0, brackets: [{ width: null, rate: 1.5 }] })).toThrow(TaxRulesError));
  it("rejects zero-width bands", () =>
    expect(bad({ personalRelief: 0, brackets: [{ width: 0, rate: 0.1 }, { width: null, rate: 0.2 }] })).toThrow(TaxRulesError));
  it("rejects negative income", () => expect(() => calculateAnnualTax("-1", LK_2026_27)).toThrow(TaxRulesError));
});

describe("tax year helpers", () => {
  const d = (iso: string) => new Date(`${iso}T00:00:00Z`);

  it("Sri Lanka year runs 1 Apr – 31 Mar", () => {
    const r = getTaxYearRange(4, 1, d("2026-12-11"));
    expect(r.start.toISOString().slice(0, 10)).toBe("2026-04-01");
    expect(r.end.toISOString().slice(0, 10)).toBe("2027-03-31");
    expect(r.label).toBe("2026/27");
  });

  it("dates before 1 April belong to the previous year", () => {
    expect(getTaxYearRange(4, 1, d("2027-03-31")).label).toBe("2026/27");
    expect(getTaxYearRange(4, 1, d("2027-04-01")).label).toBe("2027/28");
  });

  it("calendar-year countries are labelled with one year", () => {
    const r = getTaxYearRange(1, 1, d("2026-06-15"));
    expect(r.label).toBe("2026");
    expect(daysInRange(r)).toBe(365);
  });

  it("counts days elapsed including today, clamped to the year", () => {
    const r = getTaxYearRange(4, 1, d("2026-04-01"));
    expect(daysElapsed(r, d("2026-04-01"))).toBe(1);
    expect(daysElapsed(r, d("2028-01-01"))).toBe(365);
  });

  it("projects income in a straight line", () => {
    const r = getTaxYearRange(4, 1, d("2026-04-01"));
    // 73 days in (1 Apr – 12 Jun 2026), 730,000 earned → 10,000/day × 365
    expect(projectAnnualIncome("730000", r, d("2026-06-12")).toFixed(2)).toBe("3650000.00");
  });

  it("monthly set-aside spreads outstanding tax over the months left", () => {
    const r = getTaxYearRange(4, 1, d("2026-12-11"));
    expect(monthsRemaining(r, d("2026-12-11"))).toBe(4); // Dec, Jan, Feb, Mar
    expect(monthlySetAside("420000", "100000", r, d("2026-12-11")).toFixed(2)).toBe("80000.00");
    expect(monthlySetAside("100", "500", r, d("2026-12-11")).toFixed(2)).toBe("0.00");
  });
});

describe("taxFundingProgress", () => {
  it("computes exact coverage and outstanding tax", () => {
    const progress = taxFundingProgress("420000.00", "105000.00");
    expect(progress.coveredFraction?.toString()).toBe("0.25");
    expect(progress.remaining.toFixed(2)).toBe("315000.00");
  });

  it("keeps remaining tax at zero if payments exceed the estimate", () => {
    const progress = taxFundingProgress("100.00", "125.00");
    expect(progress.coveredFraction?.toString()).toBe("1.25");
    expect(progress.remaining.isZero()).toBe(true);
  });

  it("leaves coverage undefined for a zero estimate", () => {
    const progress = taxFundingProgress("0", "10");
    expect(progress.coveredFraction).toBeNull();
    expect(progress.remaining.isZero()).toBe(true);
  });
});
