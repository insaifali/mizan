import { describe, expect, it } from "vitest";
import { sum } from "@/lib/money";
import { computeSalesTotals } from "../sales";

const rule = { standardRate: "0.18", zeroRate: "0" as const };
const standard = { quantity: "1", unitPrice: "118", vatTreatment: "STANDARD" as const };

describe("sales documents", () => {
  it("derives VAT-inclusive or exclusive totals from the passed issue-date rule", () => {
    const inclusive = computeSalesTotals([standard], rule, true, false);
    expect(
      [inclusive.net, inclusive.vat, inclusive.gross].map((value) => value.toFixed(2)),
    ).toEqual(["100.00", "18.00", "118.00"]);
    const exclusive = computeSalesTotals([{ ...standard, quantity: "2" }], rule, false, false);
    expect(exclusive.gross.toFixed(2)).toBe("278.48");
  });

  it("stores credit notes as negative and retains the enacted rate snapshot", () => {
    const credit = computeSalesTotals([standard], rule, true, true);
    expect(credit.gross.toFixed(2)).toBe("-118.00");
    expect(credit.breakdown[0].vat.toFixed(2)).toBe("-18.00");
    expect(credit.breakdown[0].rate.toString()).toBe("0.18");
  });

  it("allocates document rounding across saved lines so they reconcile to the document", () => {
    for (const inclusive of [false, true]) {
      for (const credit of [false, true]) {
        const document = computeSalesTotals(
          [
            { ...standard, quantity: "1.5", unitPrice: "0.03" },
            { ...standard, quantity: "0.333", unitPrice: "0.10" },
            { ...standard, quantity: "1.005", unitPrice: "0.01", vatTreatment: "ZERO_RATED" },
          ],
          rule,
          inclusive,
          credit,
        );
        expect(sum(document.breakdown.map((line) => line.net)).toFixed(2)).toBe(
          document.net.toFixed(2),
        );
        expect(sum(document.breakdown.map((line) => line.vat)).toFixed(2)).toBe(
          document.vat.toFixed(2),
        );
        expect(document.net.plus(document.vat).toFixed(2)).toBe(document.gross.toFixed(2));
      }
    }
  });
});
