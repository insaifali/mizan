import "server-only";
import type { Organisation } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { citInstalmentSchedule } from "@/lib/engines/business/cit";
import { addMonths, monthEnd, nextMonthDue } from "@/lib/engines/business/dates";
import { obligationStatus, vatDueDates } from "@/lib/engines/business/deadlines";
import { vatPeriodFor } from "@/lib/engines/business/vat-periods";
import { whtAssessmentYear } from "@/lib/engines/business/wht";
import { optionalCitRule } from "./cit-data";
import { getScopedRule } from "./rules";

export const calendarWriteRoles = ["OWNER", "ACCOUNTANT"] as const;
export const calendarLabels = {
  VAT_PAYMENT: "VAT payment",
  VAT_RETURN: "VAT return",
  WHT_REMITTANCE: "WHT remittance",
  CIT_INSTALMENT: "CIT instalment",
};

type Item = {
  id: string;
  kind: keyof typeof calendarLabels;
  dueDate: string;
  periodStart: string;
  completed?: boolean;
};

export async function loadCalendarMonth(
  org: Pick<
    Organisation,
    "id" | "countryCode" | "vatRegistered" | "vatFrequency" | "ssclRegistered" | "entityType"
  >,
  month: string,
  today: string,
) {
  const organisationId = org.id;
  const scope = { organisationId, countryCode: org.countryCode };
  const previous = addMonths(month + "-01", -1);
  const periodEnd = monthEnd(new Date(previous));
  const items: Item[] = [];
  const notices: string[] = [];
  const [vatPeriod, whtEntries, marked] = await Promise.all([
    prisma.taxPeriod.findFirst({
      where: { organisationId, taxType: "VAT", periodEnd: new Date(periodEnd) },
      select: { periodStart: true, filedAt: true },
    }),
    prisma.whtEntry.findMany({
      where: {
        organisationId,
        direction: "DEDUCTED_BY_US",
        wht: { gt: 0 },
        paymentDate: { gte: new Date(previous), lte: new Date(periodEnd) },
      },
      select: { remittedInPaymentId: true },
    }),
    prisma.calendarPayment.findMany({
      where: { organisationId, obligationKey: { endsWith: ":" + month } },
      select: { obligationKey: true },
    }),
  ]);

  const generatedVat = org.vatFrequency && vatPeriodFor(previous, org.vatFrequency);
  if (vatPeriod || (org.vatRegistered && generatedVat && generatedVat.end === periodEnd)) {
    const rule = await optionalCitRule(getScopedRule(scope, "VAT", periodEnd, "LK_VAT_DEADLINES"));
    if (rule) {
      const dates = vatDueDates(periodEnd, rule.params);
      const periodStart = vatPeriod?.periodStart.toISOString().slice(0, 10) ?? generatedVat!.start;
      items.push(
        {
          id: "vat-payment-" + periodEnd,
          kind: "VAT_PAYMENT",
          dueDate: dates.paymentDue,
          periodStart,
        },
        {
          id: "vat-return-" + periodEnd,
          kind: "VAT_RETURN",
          dueDate: dates.returnDue,
          periodStart,
          completed: Boolean(vatPeriod?.filedAt),
        },
      );
    } else notices.push("VAT deadlines");
  } else if (org.vatRegistered && !org.vatFrequency) notices.push("VAT filing frequency");

  if (whtEntries.length) {
    const rule = await optionalCitRule(getScopedRule(scope, "WHT", periodEnd, "LK_WHT"));
    if (rule) {
      items.push({
        id: "wht-" + previous.slice(0, 7),
        kind: "WHT_REMITTANCE",
        dueDate: nextMonthDue(previous, rule.params.remittanceDueDay),
        periodStart: previous,
        completed: whtEntries.every((entry) => entry.remittedInPaymentId !== null),
      });
    } else notices.push("WHT remittance deadline");
  }

  if (org.ssclRegistered) notices.push("SSCL payment and return deadlines");
  if (org.entityType === "COMPANY") {
    notices.push("CIT return deadline");
    const years = [whtAssessmentYear(month + "-01")];
    // The last instalment of the preceding assessment year can fall in this one.
    if (month.slice(5) < "07" && month.slice(5) >= "04") {
      years.push(whtAssessmentYear(addMonths(month + "-01", -3)));
    }
    for (const ya of years) {
      const dates = await optionalCitRule(
        (async () => {
          const rule = await getScopedRule(scope, "CIT", ya.start, "LK_CIT_INSTALMENT_DATES");
          return citInstalmentSchedule(ya, rule.params);
        })(),
      );
      if (!dates) {
        if (!notices.includes("CIT instalment dates")) notices.push("CIT instalment dates");
        continue;
      }
      for (const dueDate of dates.filter((date) => date.startsWith(month + "-"))) {
        items.push({
          id: "cit-instalment-" + dueDate,
          kind: "CIT_INSTALMENT",
          dueDate,
          periodStart: ya.start,
        });
      }
    }
  }

  const completed = new Set(marked.map((row) => row.obligationKey));
  return {
    notices,
    items: items
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .map((item) => {
        const key = item.id + ":" + month;
        return {
          ...item,
          key,
          status: obligationStatus(
            item.dueDate,
            today,
            Boolean(item.completed) || completed.has(key),
          ),
        };
      }),
  };
}
