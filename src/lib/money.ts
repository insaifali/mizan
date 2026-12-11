/**
 * Money helpers. RULE: never use JavaScript `number` for money maths.
 * Use Decimal everywhere and convert to number only for display/charts.
 */
import Decimal from "decimal.js";

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export { Decimal };
export type MoneyInput = Decimal.Value;

export const ZERO = new Decimal(0);

export function d(value: MoneyInput): Decimal {
  return new Decimal(value);
}

/** Round to 2 decimal places, half-up (standard for currency). */
export function roundMoney(value: MoneyInput): Decimal {
  return new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

/** Sum a list of money values exactly. */
export function sum(values: MoneyInput[]): Decimal {
  return values.reduce<Decimal>((acc, v) => acc.plus(v), ZERO);
}

/** Format for display, e.g. formatMoney("1032000", "LKR") → "LKR 1,032,000.00". */
export function formatMoney(value: MoneyInput, currency: string, locale = "en-LK"): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(roundMoney(value).toNumber());
}

/** Format a rate stored as a fraction (0.06) as a percentage string ("6%"). */
export function formatRate(rate: MoneyInput, fractionDigits = 2): string {
  const pct = new Decimal(rate).times(100);
  return `${pct.toDecimalPlaces(fractionDigits).toString()}%`;
}
