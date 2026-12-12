import { addMonths, type DateRange } from "./dates";

export type VatFrequency = "MONTHLY" | "QUARTERLY";

export function vatPeriodFor(date: string, frequency: VatFrequency): DateRange {
  const months = frequency === "MONTHLY" ? 1 : 3;
  const month = Number(date.slice(5, 7));
  const startMonth = Math.floor((month - 1) / months) * months + 1;
  const start = `${date.slice(0, 4)}-${String(startMonth).padStart(2, "0")}-01`;
  const next = addMonths(start, months);
  const end = new Date(Date.parse(next) - 86_400_000).toISOString().slice(0, 10);
  return { start, end };
}

export function vatPeriodsForYear(year: number, frequency: VatFrequency) {
  const step = frequency === "MONTHLY" ? 1 : 3;
  return Array.from({ length: 12 / step }, (_, index) =>
    vatPeriodFor(`${year}-${String(1 + index * step).padStart(2, "0")}-01`, frequency),
  );
}
