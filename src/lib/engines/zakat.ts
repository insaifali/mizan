/**
 * ZAKAT ENGINE — pure functions only (no database, no React).
 * See SYSTEM.md section 7. Defaults follow the widely used rulings;
 * alternatives are user settings. Every change must keep `npm test` green.
 */
import { Decimal, ZERO, roundMoney, type MoneyInput } from "../money";

export const ZAKAT_RATE = new Decimal("0.025");
export const HAWL_DAYS = 354; // one lunar year (approx.)
export const NISAB_GRAMS = { GOLD: new Decimal(85), SILVER: new Decimal(595) } as const;

export type NisabStandard = "GOLD" | "SILVER";
export type HawlRule = "START_AND_END" | "CONTINUOUS";

export type MoneyAsset = {
  kind: "CASH" | "BANK" | "INVESTMENT" | "BUSINESS_STOCK" | "RECEIVABLE" | "OTHER";
  amount: MoneyInput;
  zakatable?: boolean;
};

export type MetalAsset = {
  kind: "GOLD" | "SILVER";
  grams: MoneyInput;
  /** Gold purity in karats (24 = pure). Defaults to 24. */
  karat?: number;
  /** Silver purity as a fraction (0.925 = sterling). Defaults to 1. */
  purity?: MoneyInput;
  zakatable?: boolean;
};

export type ZakatAsset = MoneyAsset | MetalAsset;

export function isMetalAsset(asset: ZakatAsset): asset is MetalAsset {
  return asset.kind === "GOLD" || asset.kind === "SILVER";
}

export type ZakatLiability = { amount: MoneyInput; dueWithinYear: boolean };

/** Prices are for PURE metal, per gram, in the user's currency. */
export type MetalPrices = { gold: MoneyInput; silver: MoneyInput };

export type ZakatableWealth = {
  money: Decimal;
  gold: Decimal;
  silver: Decimal;
  deductions: Decimal;
  /** money + gold + silver − deductions, never below 0. */
  total: Decimal;
};

export class ZakatInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ZakatInputError";
  }
}

function nonNegative(value: MoneyInput, label: string): Decimal {
  const v = new Decimal(value);
  if (v.isNaN() || v.isNegative()) throw new ZakatInputError(`${label} must be 0 or more.`);
  return v;
}

export function metalValue(asset: MetalAsset, prices: MetalPrices): Decimal {
  const grams = nonNegative(asset.grams, "Grams");
  if (asset.kind === "GOLD") {
    const karat = asset.karat ?? 24;
    if (karat <= 0 || karat > 24) throw new ZakatInputError("Gold karat must be between 1 and 24.");
    // Multiply first, divide last, to keep the result exact.
    return roundMoney(grams.times(nonNegative(prices.gold, "Gold price")).times(karat).div(24));
  }
  const purity = new Decimal(asset.purity ?? 1);
  if (purity.lessThanOrEqualTo(0) || purity.greaterThan(1)) {
    throw new ZakatInputError("Silver purity must be between 0 and 1.");
  }
  return roundMoney(grams.times(nonNegative(prices.silver, "Silver price")).times(purity));
}

export function computeZakatableWealth(input: {
  assets: ZakatAsset[];
  liabilities: ZakatLiability[];
  prices: MetalPrices;
}): ZakatableWealth {
  let money = ZERO;
  let gold = ZERO;
  let silver = ZERO;

  for (const asset of input.assets) {
    if (asset.zakatable === false) continue;
    if (isMetalAsset(asset)) {
      const value = metalValue(asset, input.prices);
      if (asset.kind === "GOLD") gold = gold.plus(value);
      else silver = silver.plus(value);
    } else {
      money = money.plus(nonNegative(asset.amount, "Asset amount"));
    }
  }

  const deductions = input.liabilities
    .filter((l) => l.dueWithinYear)
    .reduce<Decimal>((acc, l) => acc.plus(nonNegative(l.amount, "Liability amount")), ZERO);

  const total = Decimal.max(money.plus(gold).plus(silver).minus(deductions), ZERO);
  return {
    money: roundMoney(money),
    gold: roundMoney(gold),
    silver: roundMoney(silver),
    deductions: roundMoney(deductions),
    total: roundMoney(total),
  };
}

export function computeNisab(standard: NisabStandard, pricePerGram: MoneyInput): Decimal {
  return roundMoney(NISAB_GRAMS[standard].times(nonNegative(pricePerGram, "Metal price")));
}

export function zakatOn(amount: MoneyInput): Decimal {
  return roundMoney(nonNegative(amount, "Amount").times(ZAKAT_RATE));
}

// ─── Hawl ───

const DAY_MS = 86_400_000;

function startOfUtcDay(date: Date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((startOfUtcDay(to).getTime() - startOfUtcDay(from).getTime()) / DAY_MS);
}

export type HawlStatus =
  | "BELOW_NISAB" // no hawl running, wealth below nisab
  | "STARTED" // wealth reached nisab today → hawl starts
  | "IN_PROGRESS" // hawl running
  | "RESET" // hawl cancelled (wealth fell below nisab under the chosen rule, or to zero)
  | "DUE"; // hawl complete and wealth ≥ nisab → zakat due

export type HawlEvaluation = {
  status: HawlStatus;
  /** Hawl start date to SAVE after this evaluation (null = no hawl running). */
  hawlStartDate: Date | null;
  /** Days since the hawl started (null when no hawl). */
  daysElapsed: number | null;
  daysRemaining: number | null;
  zakatDue: Decimal;
};

export function evaluateHawl(input: {
  hawlStartDate: Date | null;
  today: Date;
  wealth: MoneyInput;
  nisab: MoneyInput;
  rule: HawlRule;
}): HawlEvaluation {
  const wealth = new Decimal(input.wealth);
  const nisab = nonNegative(input.nisab, "Nisab");
  const today = startOfUtcDay(input.today);
  const aboveNisab = wealth.greaterThanOrEqualTo(nisab) && wealth.greaterThan(0);
  const none = { daysElapsed: null, daysRemaining: null, zakatDue: ZERO };

  if (input.hawlStartDate === null) {
    return aboveNisab
      ? { status: "STARTED", hawlStartDate: today, daysElapsed: 0, daysRemaining: HAWL_DAYS, zakatDue: ZERO }
      : { status: "BELOW_NISAB", hawlStartDate: null, ...none };
  }

  const start = startOfUtcDay(input.hawlStartDate);
  const elapsed = daysBetween(start, today);

  if (wealth.lessThanOrEqualTo(0)) {
    return { status: "RESET", hawlStartDate: null, ...none };
  }

  if (elapsed >= HAWL_DAYS) {
    return aboveNisab
      ? {
          status: "DUE",
          hawlStartDate: today, // the next hawl starts now
          daysElapsed: elapsed,
          daysRemaining: 0,
          zakatDue: zakatOn(wealth),
        }
      : { status: "RESET", hawlStartDate: null, ...none };
  }

  if (!aboveNisab && input.rule === "CONTINUOUS") {
    return { status: "RESET", hawlStartDate: null, ...none };
  }

  return {
    status: "IN_PROGRESS",
    hawlStartDate: start,
    daysElapsed: elapsed,
    daysRemaining: HAWL_DAYS - elapsed,
    zakatDue: ZERO,
  };
}
