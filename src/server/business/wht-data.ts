import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { DOCUMENT_WRITERS } from "@/lib/business/sales";
import { WHT_READ_ROLES, whtDate, whtMonth } from "@/lib/business/wht";
import { prisma } from "@/lib/db";
import {
  computeWhtPayment,
  sumWhtCredits,
  whtAssessmentYear,
  whtPaymentTotal,
  whtRemittanceDue,
} from "@/lib/engines/business/wht";
import { vatPeriodFor } from "@/lib/engines/business/vat-periods";
import { d } from "@/lib/money";
import { RuleNeedsVerification } from "@/lib/rules/errors";
import { whtParams } from "@/lib/rules/schemas";
import { requireMembership } from "@/server/auth";
import { notFound } from "next/navigation";
import { BusinessDocumentError } from "./period-lock";
import { getRule } from "./rules";
import { vatToday } from "./vat";

export const utcWhtDate = (date: string) => new Date(`${date}T00:00:00Z`);
export const whtIso = (date: Date) => date.toISOString().slice(0, 10);
export const parseWhtMonth = (value: unknown) => whtMonth.safeParse(value);

export async function whtRule(slug: string, date: string, tx?: Prisma.TransactionClient) {
  return getRule(slug, "WHT", date, "LK_WHT", tx);
}

export const receivedWhtSelect = {
  id: true,
  paymentDate: true,
  direction: true,
  certificateNo: true,
  gross: true,
  wht: true,
  net: true,
  party: { select: { name: true } },
} as const;

export async function loadWhtCredits(slug: string, date: string) {
  const { organisationId } = await requireMembership(slug, WHT_READ_ROLES);
  if (!whtDate.safeParse(date).success) notFound();
  const year = whtAssessmentYear(date);
  const rows = await prisma.whtEntry.findMany({
    where: {
      organisationId,
      direction: "DEDUCTED_FROM_US",
      paymentDate: { gte: utcWhtDate(year.start), lte: utcWhtDate(year.end) },
    },
    orderBy: [{ paymentDate: "desc" }, { id: "desc" }],
    select: receivedWhtSelect,
  });
  return {
    year,
    ...sumWhtCredits(
      rows.map((row) => ({
        ...row,
        paymentDate: whtIso(row.paymentDate),
        wht: row.wht.toFixed(2),
      })),
      year,
    ),
  };
}

export async function prepareOutgoingWht(
  slug: string,
  data: { partyId: string; date: string; gross: string; category: string },
  tx?: Prisma.TransactionClient,
) {
  const { organisationId } = await requireMembership(slug, DOCUMENT_WRITERS);
  const db = tx ?? prisma;
  const party = await db.party.findFirst({
    where: { id: data.partyId, organisationId, isSupplier: true },
    select: { resident: true, isIndividual: true },
  });
  if (!party) throw new BusinessDocumentError("Choose a supplier from this workspace.");
  if (d(data.gross).lte(0))
    throw new BusinessDocumentError("Enter a gross amount greater than zero.");
  const rule = await whtRule(slug, data.date, tx);
  const category = rule.params.categories.find(({ key }) => key === data.category);
  if (!category) throw new RuleNeedsVerification("WHT payment category");
  if (
    (category.residency !== "ANY" && (category.residency === "RESIDENT") !== party.resident) ||
    (category.payeeType !== "ANY" && (category.payeeType === "INDIVIDUAL") !== party.isIndividual)
  ) {
    throw new BusinessDocumentError(
      "This category does not match the supplier’s residency or payee type.",
    );
  }
  let priorMonthlyGross: string | undefined;
  if (category.monthlyThreshold && category.thresholdMethod) {
    const month = vatPeriodFor(data.date, "MONTHLY");
    const samePayee = await db.whtEntry.findMany({
      where: {
        organisationId,
        partyId: data.partyId,
        direction: "DEDUCTED_BY_US",
        category: data.category,
        paymentDate: { gte: utcWhtDate(month.start), lte: utcWhtDate(month.end) },
      },
      select: { gross: true, paymentDate: true, ruleSetId: true },
    });
    if (samePayee.some((row) => row.ruleSetId !== rule.id || whtIso(row.paymentDate) > data.date)) {
      throw new BusinessDocumentError(
        "This monthly threshold needs review because a later payment or different rule is already recorded.",
      );
    }
    priorMonthlyGross = whtPaymentTotal(samePayee.map((row) => row.gross.toFixed(2))).toFixed(2);
  }
  const result = computeWhtPayment(
    {
      ...data,
      paymentDate: data.date,
      resident: party.resident,
      individual: party.isIndividual,
      priorMonthlyGross,
    },
    rule.params,
  );
  return { rule, result, priorMonthlyGross, threshold: category.monthlyThreshold };
}

export async function loadWhtMonth(slug: string, query: unknown) {
  const { organisationId, role } = await requireMembership(slug, WHT_READ_ROLES);
  const currentMonth = vatToday().slice(0, 7);
  const parsed = parseWhtMonth(query ?? currentMonth);
  if (!parsed.success || parsed.data > currentMonth) notFound();
  const month = parsed.data;
  const period = vatPeriodFor(`${month}-01`, "MONTHLY");
  const [organisation, entries, parties] = await Promise.all([
    prisma.organisation.findUniqueOrThrow({
      where: { id: organisationId },
      select: { currency: true, countryCode: true },
    }),
    prisma.whtEntry.findMany({
      where: {
        organisationId,
        direction: "DEDUCTED_BY_US",
        paymentDate: { gte: utcWhtDate(period.start), lte: utcWhtDate(period.end) },
      },
      orderBy: [{ paymentDate: "desc" }, { id: "desc" }],
      select: {
        ...receivedWhtSelect,
        category: true,
        rate: true,
        remittedInPaymentId: true,
        ruleSetId: true,
        remittedInPayment: { select: { paidOn: true, reference: true } },
      },
    }),
    prisma.party.findMany({
      where: { organisationId },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: { id: true, name: true, isSupplier: true },
    }),
  ]);
  const rules = await prisma.taxRuleSet.findMany({
    where: {
      id: { in: entries.map((entry) => entry.ruleSetId) },
      taxType: "WHT",
      code: "LK_WHT",
      countryCode: organisation.countryCode,
      status: "ENACTED",
      OR: [{ organisationId }, { organisationId: null }],
    },
    select: { id: true, params: true, version: true, sourceUrl: true },
  });
  const rows = entries.map((entry) => {
    const parsedRule = whtParams.safeParse(rules.find((row) => row.id === entry.ruleSetId)?.params);
    const due =
      parsedRule.success && entry.wht.gt(0)
        ? whtRemittanceDue(whtIso(entry.paymentDate), parsedRule.data)
        : null;
    return {
      ...entry,
      due,
      label: parsedRule.success
        ? (parsedRule.data.categories.find((row) => row.key === entry.category)?.label ??
          entry.category)
        : entry.category,
    };
  });
  return {
    ...organisation,
    role,
    month,
    period,
    currentMonth,
    parties,
    rows,
    rules,
    outstanding: whtPaymentTotal(
      rows.filter((row) => !row.remittedInPaymentId).map((row) => row.wht.toFixed(2)),
    ),
  };
}
