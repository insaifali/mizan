import { expect, it } from "vitest";
import { vatPeriodFor, vatPeriodsForYear } from "../vat-periods";

it("generates calendar VAT months and quarters with inclusive last days", () => {
  expect(vatPeriodFor("2028-02-15", "MONTHLY")).toEqual({ start: "2028-02-01", end: "2028-02-29" });
  expect(vatPeriodFor("2026-11-15", "QUARTERLY")).toEqual({
    start: "2026-10-01",
    end: "2026-12-31",
  });
  expect(vatPeriodsForYear(2026, "MONTHLY")).toHaveLength(12);
  expect(vatPeriodsForYear(2026, "QUARTERLY")).toHaveLength(4);
});
