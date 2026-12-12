import { expect, it } from "vitest";
import { encodeVatCsv } from "./vat-csv";

it("escapes spreadsheet formulas and quotes while preserving numeric credits", () => {
  expect(encodeVatCsv([["  =1+1", 'A, "Ltd"', { amount: "-18.00" }]])).toBe(
    '"\'  =1+1","A, ""Ltd""",-18.00\r\n',
  );
});
