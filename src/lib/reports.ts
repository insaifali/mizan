import { z } from "zod";

export const reportDatesSchema = z
  .object({
    from: z.iso.date({ error: "Choose a valid start date." }),
    to: z.iso.date({ error: "Choose a valid end date." }),
  })
  .refine(({ from, to }) => from <= to, {
    message: "End date must be on or after the start date.",
    path: ["to"],
  });

type CsvEntry = {
  date: string;
  type: "INCOME" | "EXPENSE";
  category: string;
  amount: string;
  taxable: boolean;
  note: string | null;
};

function spreadsheetText(value: string) {
  // Excel recognizes a leading tab in a quoted field as text for formula-like values.
  return /^[=+\-@＝＋－＠]/u.test(value.trimStart()) ? `\t${value}` : value;
}

export function entriesCsv(entries: readonly CsvEntry[], currency: string) {
  const rows = [
    ["Date", "Type", "Category", "Amount", "Currency", "Taxable income", "Note"],
    ...entries.map((entry) => [
      entry.date,
      entry.type === "INCOME" ? "Income" : "Expense",
      spreadsheetText(entry.category),
      entry.amount,
      currency,
      entry.type === "INCOME" ? (entry.taxable ? "Yes" : "No") : "",
      spreadsheetText(entry.note ?? ""),
    ]),
  ];
  return (
    "\uFEFF" +
    rows
      .map((row) => row.map((value) => `"${value.replaceAll('"', '""')}"`).join(","))
      .join("\r\n") +
    "\r\n"
  );
}

export function parseReportYear(input: unknown) {
  return typeof input === "string" && /^[1-9][0-9]{3}$/.test(input) && input !== "9999"
    ? Number(input)
    : undefined;
}
