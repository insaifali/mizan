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
  },
  rule: RuleParams<"LK_WHT">,
) {
  const category = rule.categories.find(({ key }) => key === payment.category);
  if (!category) throw new RuleNeedsVerification(`WHT category ${payment.category}`);
  if (category.monthlyThreshold !== undefined)
    throw new RuleNeedsVerification("WHT monthly aggregation");

  const applies =
    (category.residency === "ANY" ||
      category.residency === (payment.resident ? "RESIDENT" : "NON_RESIDENT")) &&
    (category.payeeType === "ANY" ||
      category.payeeType === (payment.individual ? "INDIVIDUAL" : "COMPANY"));
  const gross = roundMoney(payment.gross);
  const rate = applies ? d(category.rate) : ZERO;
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

export function whtRemittanceDue(
  paymentDate: string,
  rule: Pick<RuleParams<"LK_WHT">, "remittanceDueDay">,
) {
  return nextMonthDue(paymentDate, rule.remittanceDueDay);
}

export function sumWhtCredits(
  entries: {
    direction: "DEDUCTED_FROM_US" | "DEDUCTED_BY_US";
    paymentDate: string;
    certificateNo?: string | null;
    wht: Amount;
  }[],
  year: DateRange,
) {
  const certificates = entries.filter(
    (entry) =>
      entry.direction === "DEDUCTED_FROM_US" &&
      entry.certificateNo?.trim() &&
      inRange(entry.paymentDate, year),
  );
  return { certificates, credit: roundMoney(sum(certificates.map((entry) => entry.wht))) };
}
