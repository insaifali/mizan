import { describe, expect, it } from "vitest";
import { hawlsOverlap, reconcileZakatHistory, type ZakatHistoryRow } from "../zakat-page";

const paid: ZakatHistoryRow = {
  id: "original",
  hawlStart: "2025-12-11",
  hawlEnd: "2026-12-11",
  amountDue: "91891.00",
  amountPaid: "91891.00",
  paidAt: "2026-12-11",
};
const duplicate: ZakatHistoryRow = {
  ...paid,
  id: "duplicate",
  hawlStart: "2025-12-09",
  amountDue: "341891.00",
  amountPaid: "0.00",
  paidAt: null,
};

describe("completed hawls", () => {
  it("keeps the paid record and excludes unpaid estimates created by revising the start date", () => {
    const secondDuplicate = { ...duplicate, id: "second-copy", hawlStart: "2025-12-10" };
    expect(reconcileZakatHistory([duplicate, secondDuplicate, paid])).toEqual([paid]);
  });

  it("keeps the original estimate if overlapping records are all unpaid", () => {
    const original = { ...paid, amountPaid: "0.00", paidAt: null };
    expect(reconcileZakatHistory([duplicate, original])).toEqual([original]);
  });

  it("allows the next hawl to begin on the previous completion date", () => {
    const next = { ...duplicate, id: "next", hawlStart: paid.hawlEnd, hawlEnd: "2027-11-30" };
    expect(hawlsOverlap(paid, next)).toBe(false);
    expect(reconcileZakatHistory([next, duplicate, paid])).toEqual([next, paid]);
  });

  it("preserves both records when each has a real payment", () => {
    const partial = { ...duplicate, amountPaid: "100.00" };
    expect(reconcileZakatHistory([partial, paid])).toEqual([partial, paid]);
  });
});
