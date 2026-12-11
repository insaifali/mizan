import { describe, expect, it } from "vitest";
import { entriesCsv, reportDatesSchema } from "../reports";

describe("entries CSV", () => {
  it("preserves UTF-8 text, quotes, embedded newlines, and decimal amounts", () => {
    const csv = entriesCsv(
      [
        {
          date: "2026-12-11",
          category: 'Café, "Supplies"',
          type: "EXPENSE",
          amount: "100.25",
          taxable: false,
          note: "First line\nSecond line",
        },
      ],
      "LKR",
    );

    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain(
      '\r\n"2026-12-11","Expense","Café, ""Supplies""","100.25","LKR","","First line\nSecond line"\r\n',
    );
  });

  it("keeps formula-like notes and categories as spreadsheet text", () => {
    const csv = entriesCsv(
      [
        {
          date: "2026-12-11",
          category: "  =1+1",
          type: "INCOME",
          amount: "100.00",
          taxable: true,
          note: "@example",
        },
      ],
      "LKR",
    );

    expect(csv).toContain('"\t  =1+1","100.00","LKR","Yes","\t@example"');
  });

  it("accepts single-day exports and rejects reversed or invalid dates", () => {
    expect(reportDatesSchema.safeParse({ from: "2026-12-11", to: "2026-12-11" }).success).toBe(
      true,
    );
    expect(reportDatesSchema.safeParse({ from: "2026-12-11", to: "2026-12-10" }).success).toBe(
      false,
    );
    expect(reportDatesSchema.safeParse({ from: "2026-02-29", to: "2026-12-10" }).success).toBe(
      false,
    );
  });
});
