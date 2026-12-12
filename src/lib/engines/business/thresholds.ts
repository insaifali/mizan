import { d, ZERO, type Decimal } from "@/lib/money";
import { addMonths, inRange, type DateRange } from "./dates";

export type Amount = string | Decimal;

export function thresholdStatus(amount: Amount, limit: Amount): "OK" | "WARN_80" | "EXCEEDED" {
  const total = d(amount);
  const threshold = d(limit);
  if (total.gte(threshold)) return "EXCEEDED";
  return total.gte(threshold.times("0.8")) ? "WARN_80" : "OK";
}

type Supply = {
  date: string;
  amount: Amount;
  treatment: "STANDARD" | "ZERO_RATED" | "EXEMPT" | "OUT_OF_SCOPE";
  status: "POSTED" | "DRAFT" | "VOID";
};

export function monitorVatRegistration(
  supplies: Supply[],
  period: DateRange,
  asOf: string,
  rule: { thresholdAnnual: Amount; thresholdPerPeriod: Amount },
) {
  const eligible = supplies.filter(
    (row) =>
      row.status === "POSTED" &&
      (row.treatment === "STANDARD" || row.treatment === "ZERO_RATED") &&
      row.date <= asOf,
  );
  const daily = new Map<string, Decimal>();
  for (const row of eligible) daily.set(row.date, (daily.get(row.date) ?? ZERO).plus(row.amount));
  const datedAmounts = [...daily.entries()].sort(([left], [right]) => left.localeCompare(right));

  let annual = ZERO;
  let periodTotal = ZERO;
  let firstInWindow = 0;
  let annualCrossedOn: string | null = null;
  let periodCrossedOn: string | null = null;
  for (const [date, amount] of datedAmounts) {
    annual = annual.plus(amount);
    const cutoff = addMonths(date, -12);
    while (datedAmounts[firstInWindow][0] <= cutoff) {
      annual = annual.minus(datedAmounts[firstInWindow++][1]);
    }
    if (annualCrossedOn === null && annual.gte(rule.thresholdAnnual)) annualCrossedOn = date;
    if (inRange(date, period)) {
      periodTotal = periodTotal.plus(amount);
      if (periodCrossedOn === null && periodTotal.gte(rule.thresholdPerPeriod))
        periodCrossedOn = date;
    }
  }

  const finalCutoff = addMonths(asOf, -12);
  for (const [date, amount] of datedAmounts.slice(firstInWindow)) {
    if (date > finalCutoff) break;
    annual = annual.minus(amount);
  }
  return {
    annual: {
      total: annual,
      status: thresholdStatus(annual, rule.thresholdAnnual),
      crossedOn: annualCrossedOn,
    },
    period: {
      total: periodTotal,
      status: thresholdStatus(periodTotal, rule.thresholdPerPeriod),
      crossedOn: periodCrossedOn,
    },
  };
}
