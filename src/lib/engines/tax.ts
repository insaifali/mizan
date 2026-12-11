/**
 * TAX ENGINE — pure functions only (no database, no React).
 * See SYSTEM.md section 6. Every change here must keep `npm test` green.
 */
import { Decimal, ZERO, roundMoney, type MoneyInput } from "../money";

export type TaxBracketInput = {
  /** Size of the band. null = "balance" (everything above), allowed on the LAST bracket only. */
  width: MoneyInput | null;
  /** Rate as a fraction: 0.06 = 6%. */
  rate: MoneyInput;
};

export type TaxRules = {
  personalRelief: MoneyInput;
  brackets: TaxBracketInput[];
};

export type BracketResult = {
  order: number;
  slice: Decimal;
  rate: Decimal;
  tax: Decimal;
};

export type TaxResult = {
  grossIncome: Decimal;
  taxableIncome: Decimal;
  totalTax: Decimal;
  /** totalTax ÷ grossIncome (0 when income is 0). */
  effectiveRate: Decimal;
  /** Rate applied to the next unit of income. */
  marginalRate: Decimal;
  breakdown: BracketResult[];
};

export class TaxRulesError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TaxRulesError";
  }
}

export function validateTaxRules(rules: TaxRules): void {
  const relief = new Decimal(rules.personalRelief);
  if (relief.isNaN() || relief.isNegative()) {
    throw new TaxRulesError("Personal relief must be 0 or more.");
  }
  if (rules.brackets.length === 0) {
    throw new TaxRulesError("At least one bracket is required.");
  }
  rules.brackets.forEach((b, i) => {
    const isLast = i === rules.brackets.length - 1;
    const rate = new Decimal(b.rate);
    if (rate.isNaN() || rate.isNegative() || rate.greaterThan(1)) {
      throw new TaxRulesError(`Bracket ${i + 1}: rate must be between 0% and 100%.`);
    }
    if (b.width === null) {
      if (!isLast) throw new TaxRulesError(`Bracket ${i + 1}: only the last bracket can be "balance".`);
      return;
    }
    const width = new Decimal(b.width);
    if (width.isNaN() || width.lessThanOrEqualTo(0)) {
      throw new TaxRulesError(`Bracket ${i + 1}: width must be greater than 0.`);
    }
  });
  if (rules.brackets[rules.brackets.length - 1].width !== null) {
    throw new TaxRulesError('The last bracket must be "balance" (no upper limit).');
  }
}

/** Progressive tax on a full year's income. */
export function calculateAnnualTax(grossIncome: MoneyInput, rules: TaxRules): TaxResult {
  validateTaxRules(rules);
  const gross = new Decimal(grossIncome);
  if (gross.isNaN() || gross.isNegative()) throw new TaxRulesError("Income must be 0 or more.");

  const taxable = Decimal.max(gross.minus(rules.personalRelief), ZERO);
  let remaining = taxable;
  let total = ZERO;
  let marginalRate = taxable.isZero() ? ZERO : new Decimal(rules.brackets[0].rate);
  const breakdown: BracketResult[] = [];

  for (const [i, b] of rules.brackets.entries()) {
    if (remaining.lessThanOrEqualTo(0)) break;
    const rate = new Decimal(b.rate);
    const slice = b.width === null ? remaining : Decimal.min(remaining, b.width);
    const tax = slice.times(rate);
    breakdown.push({ order: i + 1, slice, rate, tax: roundMoney(tax) });
    total = total.plus(tax);
    remaining = remaining.minus(slice);
    marginalRate = rate;
    // If this band is exactly filled, the next unit of income falls in the next band.
    if (remaining.isZero() && b.width !== null && slice.equals(b.width) && rules.brackets[i + 1]) {
      marginalRate = new Decimal(rules.brackets[i + 1].rate);
    }
  }

  const totalTax = roundMoney(total);
  return {
    grossIncome: gross,
    taxableIncome: taxable,
    totalTax,
    effectiveRate: gross.isZero() ? ZERO : totalTax.div(gross),
    marginalRate,
    breakdown,
  };
}

// ─── Tax year helpers (all dates handled in UTC, date-only) ───

const DAY_MS = 86_400_000;

function utcDate(y: number, m0: number, d: number) {
  return new Date(Date.UTC(y, m0, d));
}

function startOfUtcDay(date: Date) {
  return utcDate(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

export type TaxYearRange = {
  start: Date; // inclusive
  end: Date; // inclusive
  /** e.g. "2026/27", or "2026" when the tax year is the calendar year. */
  label: string;
};

/** The tax year that contains `date`. startMonth is 1-12. */
export function getTaxYearRange(startMonth: number, startDay: number, date: Date): TaxYearRange {
  if (startMonth < 1 || startMonth > 12 || startDay < 1 || startDay > 31) {
    throw new TaxRulesError("Invalid tax-year start date.");
  }
  const day = startOfUtcDay(date);
  let startYear = day.getUTCFullYear();
  if (day < utcDate(startYear, startMonth - 1, startDay)) startYear -= 1;
  const start = utcDate(startYear, startMonth - 1, startDay);
  const end = new Date(utcDate(startYear + 1, startMonth - 1, startDay).getTime() - DAY_MS);
  const calendarYear = startMonth === 1 && startDay === 1;
  const label = calendarYear
    ? `${startYear}`
    : `${startYear}/${String((startYear + 1) % 100).padStart(2, "0")}`;
  return { start, end, label };
}

export function daysInRange(range: TaxYearRange): number {
  return Math.round((range.end.getTime() - range.start.getTime()) / DAY_MS) + 1;
}

/** Days of the tax year that have passed, counting `asOf` itself (clamped to the year). */
export function daysElapsed(range: TaxYearRange, asOf: Date): number {
  const day = startOfUtcDay(asOf);
  if (day < range.start) return 0;
  if (day > range.end) return daysInRange(range);
  return Math.round((day.getTime() - range.start.getTime()) / DAY_MS) + 1;
}

/** Straight-line projection of the year's income from income so far. */
export function projectAnnualIncome(incomeToDate: MoneyInput, range: TaxYearRange, asOf: Date): Decimal {
  const elapsed = daysElapsed(range, asOf);
  if (elapsed === 0) return ZERO;
  return roundMoney(new Decimal(incomeToDate).div(elapsed).times(daysInRange(range)));
}

/** Calendar months left in the tax year, counting the current month (minimum 1). */
export function monthsRemaining(range: TaxYearRange, asOf: Date): number {
  const day = startOfUtcDay(asOf);
  const from = day < range.start ? range.start : day;
  const months =
    (range.end.getUTCFullYear() - from.getUTCFullYear()) * 12 +
    (range.end.getUTCMonth() - from.getUTCMonth()) +
    1;
  return Math.max(months, 1);
}

/** How much to put aside each month to cover the projected tax. */
export function monthlySetAside(
  projectedTax: MoneyInput,
  alreadyPaid: MoneyInput,
  range: TaxYearRange,
  asOf: Date,
): Decimal {
  const outstanding = taxOutstanding(projectedTax, alreadyPaid);
  return roundMoney(outstanding.div(monthsRemaining(range, asOf)));
}

/** How much of an estimate is covered by payments recorded so far. */
export function taxFundingProgress(projectedTax: MoneyInput, alreadyPaid: MoneyInput) {
  const projected = new Decimal(projectedTax);
  return {
    remaining: taxOutstanding(projected, alreadyPaid),
    coveredFraction: projected.gt(0) ? new Decimal(alreadyPaid).div(projected) : null,
  };
}

function taxOutstanding(projectedTax: MoneyInput, alreadyPaid: MoneyInput) {
  return Decimal.max(new Decimal(projectedTax).minus(alreadyPaid), ZERO);
}
