import { Decimal, d, roundMoney, sum, ZERO } from "@/lib/money";
import { RuleNeedsVerification } from "@/lib/rules/errors";
import type { RuleParams } from "@/lib/rules/schemas";
import type { Amount } from "./thresholds";
import type { DateRange } from "./dates";

type Expense = {
  amount: Amount;
  deductibility: "FULL" | "NONE" | "PARTIAL";
  deductiblePct?: Amount;
};
type Adjustment = { kind: "ADD_BACK" | "DEDUCTION" | "EXEMPT_INCOME" | "LOSS_BF"; amount: Amount };
type Stream = {
  sectorCode: string;
  figures: {
    revenue: Amount;
    expenses: Expense[];
    accountingProfit?: Amount;
    accountingDepreciation?: Amount;
  };
  adjustments?: Adjustment[];
  capitalAllowances?: Amount[];
};

function nonDeductible(expense: Expense) {
  if (expense.deductibility === "FULL") return ZERO;
  if (expense.deductibility === "NONE") return d(expense.amount);
  if (expense.deductiblePct === undefined) throw new RangeError("Enter the deductible percentage.");
  const pct = d(expense.deductiblePct);
  if (!pct.isFinite() || pct.lt(0) || pct.gt(100))
    throw new RangeError("Deductible percentage must be between 0 and 100.");
  return d(expense.amount).times(d(1).minus(pct.div(100)));
}

export function applyCitLossSetOff(loss: Amount) {
  if (!d(loss).isZero()) throw new RuleNeedsVerification("CIT loss set-off");
  return ZERO;
}

export function computeCit(input: {
  ya: DateRange;
  entityType: "COMPANY" | "PARTNERSHIP" | "SOLE_PROPRIETOR";
  streams: Stream[];
  credits: { wht: Amount; instalments: Amount };
  rule: RuleParams<"LK_CIT">;
}) {
  if (input.entityType !== "COMPANY")
    throw new RuleNeedsVerification("Income tax for this entity type");
  if (new Set(input.streams.map((stream) => stream.sectorCode)).size !== input.streams.length) {
    throw new RangeError("Aggregate figures into one stream per CIT rate category.");
  }
  const breakdown = input.streams.map(
    ({ sectorCode, figures, adjustments = [], capitalAllowances = [] }) => {
      const ruleRate = input.rule.rates.find((item) => item.sectorCode === sectorCode);
      if (!ruleRate) throw new RuleNeedsVerification(`CIT sector ${sectorCode}`);
      const adjustment = (kind: Adjustment["kind"]) =>
        sum(adjustments.filter((row) => row.kind === kind).map((row) => row.amount));
      const accountingProfit =
        figures.accountingProfit === undefined
          ? d(figures.revenue).minus(sum(figures.expenses.map((expense) => expense.amount)))
          : d(figures.accountingProfit);
      const addBacks = sum(figures.expenses.map(nonDeductible))
        .plus(figures.accountingDepreciation ?? ZERO)
        .plus(adjustment("ADD_BACK"));
      if (capitalAllowances.some((amount) => !d(amount).isZero())) {
        throw new RuleNeedsVerification("CIT capital allowances");
      }
      const deductions = adjustment("DEDUCTION");
      const exemptIncome = adjustment("EXEMPT_INCOME");
      const adjustedProfit = accountingProfit.plus(addBacks).minus(deductions).minus(exemptIncome);
      const lossSetOff = applyCitLossSetOff(adjustment("LOSS_BF"));
      const afterLosses = adjustedProfit.minus(lossSetOff);
      const taxableIncome = Decimal.max(afterLosses, ZERO);
      const lossCarriedForward = Decimal.max(afterLosses.negated(), ZERO);
      const rate = d(ruleRate.rate);
      return {
        sectorCode,
        accountingProfit,
        addBacks,
        deductions,
        exemptIncome,
        adjustedProfit,
        taxableIncome,
        lossCarriedForward,
        rate,
        grossTax: taxableIncome.times(rate),
      };
    },
  );
  if (
    breakdown.some((row) => row.taxableIncome.gt(0)) &&
    breakdown.some((row) => row.lossCarriedForward.gt(0))
  ) {
    throw new RuleNeedsVerification("CIT loss allocation across income streams");
  }
  const grossTax = roundMoney(sum(breakdown.map((row) => row.grossTax)));
  const taxCredits = roundMoney(d(input.credits.wht).plus(input.credits.instalments));
  return {
    ya: input.ya,
    breakdown,
    grossTax,
    taxCredits,
    taxableIncome: sum(breakdown.map((row) => row.taxableIncome)),
    lossCarriedForward: sum(breakdown.map((row) => row.lossCarriedForward)),
    balancePayable: grossTax.minus(taxCredits),
  };
}

export function citInstalmentSchedule(ya: DateRange, rule: RuleParams<"LK_CIT_INSTALMENT_DATES">) {
  let year = Number(ya.start.slice(0, 4));
  let previous = ya.start.slice(5);
  const dates = rule.instalmentDates.map((monthDay) => {
    if (monthDay < previous) year += 1;
    previous = monthDay;
    return `${year}-${monthDay}`;
  });
  if (
    new Set(rule.instalmentDates).size !== 4 ||
    dates.slice(0, 3).some((date) => date < ya.start || date > ya.end) ||
    dates[3] <= ya.end
  ) {
    throw new RuleNeedsVerification("CIT instalment schedule");
  }
  return dates;
}

export function computeInstalments(input: {
  ya: DateRange;
  precedingYearLiability: Amount;
}): never {
  throw new RuleNeedsVerification(`CIT instalment formula for YA starting ${input.ya.start}`);
}

export function sumCitAmounts(amounts: Amount[]) {
  return roundMoney(sum(amounts));
}
