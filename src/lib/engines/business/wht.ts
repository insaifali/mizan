import { d, roundMoney, sum, ZERO } from "@/lib/money";
import { RuleNeedsVerification } from "@/lib/rules/errors";
import type { RuleParams } from "@/lib/rules/schemas";
import { inRange, nextMonthDue, type DateRange } from "./dates";
import type { Amount } from "./thresholds";

export function computeWhtPayment(
  payment: {
    gross: Amount;
    category: string;
    resident: boolean;
    individual: boolean;
    paymentDate: string;
    priorMonthlyGross?: Amount;
  },
  rule: RuleParams<"LK_WHT">,
) {
  const category = rule.categories.find(({ key }) => key === payment.category);
  if (!category) throw new RuleNeedsVerification(`WHT category ${payment.category}`);

  const applies =
    (category.residency === "ANY" ||
      category.residency === (payment.resident ? "RESIDENT" : "NON_RESIDENT")) &&
    (category.payeeType === "ANY" ||
      category.payeeType === (payment.individual ? "INDIVIDUAL" : "COMPANY"));
  const gross = roundMoney(payment.gross);
  let appliesAfterThreshold = applies;
  if (applies && category.monthlyThreshold !== undefined) {
    if (!category.thresholdMethod || payment.priorMonthlyGross === undefined)
      throw new RuleNeedsVerification("WHT monthly aggregation");
    appliesAfterThreshold = gross.plus(payment.priorMonthlyGross).gt(category.monthlyThreshold);
  }
  const rate = appliesAfterThreshold ? d(category.rate) : ZERO;
  const wht = roundMoney(gross.times(rate));
  return {
    gross,
    rate,
    wht,
    net: gross.minus(wht),
    certificateRequired: !wht.isZero() && rule.certificateRequired,
    remittanceDue: wht.isZero() ? null : whtRemittanceDue(payment.paymentDate, rule),
  };
}

export function whtReceiptAmounts(grossAmount: Amount, deduction: Amount) {
  const gross = roundMoney(grossAmount);
  const wht = roundMoney(deduction);
  if (gross.lte(0) || wht.lte(0) || wht.gt(gross)) return null;
  return { gross, wht, net: gross.minus(wht), rate: wht.div(gross).toDecimalPlaces(4) };
}

export function whtPaymentTotal(amounts: Amount[]) {
  return roundMoney(sum(amounts));
}

export function whtAssessmentYear(date: string): DateRange {
  const year = Number(date.slice(0, 4)) - (date.slice(5, 10) < "04-01" ? 1 : 0);
  return { start: `${year}-04-01`, end: `${year + 1}-03-31` };
}

export function whtRemittanceDue(
  paymentDate: string,
  rule: Pick<RuleParams<"LK_WHT">, "remittanceDueDay">,
) {
  return nextMonthDue(paymentDate, rule.remittanceDueDay);
}

export function sumWhtCredits<
  Entry extends {
    direction: "DEDUCTED_FROM_US" | "DEDUCTED_BY_US";
    paymentDate: string;
    certificateNo?: string | null;
    wht: Amount;
  },
>(entries: Entry[], year: DateRange) {
  const certificates = entries.filter(
    (entry) =>
      entry.direction === "DEDUCTED_FROM_US" &&
      entry.certificateNo?.trim() &&
      inRange(entry.paymentDate, year),
  );
  return { certificates, credit: roundMoney(sum(certificates.map((entry) => entry.wht))) };
}
