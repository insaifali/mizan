import { d, roundMoney, sum } from "@/lib/money";
import { RuleNeedsVerification } from "@/lib/rules/errors";
import { ssclActivities, type RuleParams } from "@/lib/rules/schemas";
import { inRange, type DateRange } from "./dates";
import { thresholdStatus, type Amount } from "./thresholds";

type Activity = (typeof ssclActivities)[number];
type Sale = {
  id: string;
  date: string;
  status: "POSTED" | "DRAFT" | "VOID";
  activity: Activity | "EXEMPT" | "NOT_APPLICABLE";
  amount: Amount;
};

export function computeSsclPeriod<Line extends Sale>(
  sales: Line[],
  period: DateRange,
  rule: RuleParams<"LK_SSCL"> &
    Partial<Pick<RuleParams<"LK_SSCL_REGISTRATION">, "thresholdPerQuarter">>,
) {
  const posted = sales.filter((sale) => sale.status === "POSTED" && inRange(sale.date, period));
  const breakdown = ssclActivities.map((activity) => {
    const sales = posted.filter((sale) => sale.activity === activity);
    const turnover = sum(sales.map((sale) => sale.amount));
    return {
      activity,
      share: rule.liableShare[activity],
      turnover,
      liableTurnover: turnover.times(d(rule.liableShare[activity])),
      sales,
    };
  });
  const relevantTurnover = sum(breakdown.map((row) => row.turnover));
  const liableTurnover = sum(breakdown.map((row) => row.liableTurnover));
  const exempt = posted.filter((sale) => sale.activity === "EXEMPT");
  const notApplicable = posted.filter((sale) => sale.activity === "NOT_APPLICABLE");
  return {
    breakdown,
    relevantTurnover,
    liableTurnover,
    exempt,
    notApplicable,
    notApplicableTurnover: sum(notApplicable.map((sale) => sale.amount)),
    exemptTurnover: sum(exempt.map((sale) => sale.amount)),
    levy: roundMoney(liableTurnover.times(rule.rate)),
    threshold:
      rule.thresholdPerQuarter === undefined
        ? null
        : thresholdStatus(relevantTurnover, rule.thresholdPerQuarter),
  };
}

export function classifySsclExemption(): never {
  throw new RuleNeedsVerification("SSCL exemption schedule");
}
