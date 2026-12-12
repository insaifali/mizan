import type { RuleParams } from "@/lib/rules/schemas";
import { addMonths, nextMonthDue } from "./dates";
import { citInstalmentSchedule } from "./cit";
import type { DateRange } from "./dates";

export type Obligation = { id: string; kind: string; dueDate: string };

export function vatDueDates(periodEnd: string, rule: RuleParams<"LK_VAT_DEADLINES">) {
  return {
    paymentDue: nextMonthDue(periodEnd, rule.paymentDueDay),
    returnDue: nextMonthDue(periodEnd, 31),
  };
}

export function obligationStatus(
  dueDate: string,
  today: string,
  done: boolean,
): "DONE" | "OVERDUE" | "DUE_SOON" | "UPCOMING" {
  if (done) return "DONE";
  if (dueDate < today) return "OVERDUE";
  const days = (Date.parse(dueDate) - Date.parse(today)) / 86_400_000;
  return days <= 7 ? "DUE_SOON" : "UPCOMING";
}

export function buildDeadlines(input: {
  today: string;
  ya: DateRange;
  vatRegistered: boolean;
  vatFrequency?: "MONTHLY" | "QUARTERLY";
  ssclRegistered: boolean;
  whtPaymentDates: string[];
  citApplicable: boolean;
  rules: {
    vat?: RuleParams<"LK_VAT_DEADLINES">;
    wht?: Pick<RuleParams<"LK_WHT">, "remittanceDueDay">;
    citInstalments?: RuleParams<"LK_CIT_INSTALMENT_DATES">;
  };
  completedIds: string[];
}) {
  const obligations: Obligation[] = [];
  const needsVerification: string[] = [];
  if (input.vatRegistered) {
    const rule = input.rules.vat;
    if (!rule || !input.vatFrequency) needsVerification.push("VAT deadlines");
    else {
      const step = input.vatFrequency === "MONTHLY" ? 1 : 3;
      for (let month = 0; month < 12; month += step) {
        const nextPeriod = addMonths(input.ya.start, month + step);
        const last = new Date(Date.parse(nextPeriod) - 86_400_000).toISOString().slice(0, 10);
        const { paymentDue, returnDue } = vatDueDates(last, rule);
        obligations.push(
          { id: `vat-payment-${last}`, kind: "VAT_PAYMENT", dueDate: paymentDue },
          { id: `vat-return-${last}`, kind: "VAT_RETURN", dueDate: returnDue },
        );
      }
    }
  }
  if (input.ssclRegistered) needsVerification.push("SSCL payment and return deadlines");
  const wht = input.rules.wht;
  if (input.whtPaymentDates.length && !wht) needsVerification.push("WHT remittance deadline");
  if (wht) {
    const months = [...new Set(input.whtPaymentDates.map((date) => date.slice(0, 7)))];
    for (const month of months) {
      obligations.push({
        id: `wht-${month}`,
        kind: "WHT_REMITTANCE",
        dueDate: nextMonthDue(month + "-01", wht.remittanceDueDay),
      });
    }
  }
  if (input.citApplicable) {
    const rule = input.rules.citInstalments;
    if (!rule) needsVerification.push("CIT instalment dates");
    else {
      citInstalmentSchedule(input.ya, rule).forEach((dueDate) => {
        obligations.push({ id: `cit-instalment-${dueDate}`, kind: "CIT_INSTALMENT", dueDate });
      });
    }
    needsVerification.push("CIT return deadline");
  }
  const completed = new Set(input.completedIds);
  return {
    obligations: obligations
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .map((item) => ({
        ...item,
        status: obligationStatus(item.dueDate, input.today, completed.has(item.id)),
      })),
    needsVerification,
  };
}
