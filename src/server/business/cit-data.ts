import "server-only";
import { notFound } from "next/navigation";
import {
  adjustmentKind,
  AUDITED_PROFIT,
  INACTIVE_AUDITED_PROFIT,
  BUSINESS_READ_ROLES,
  citYearInput,
} from "@/lib/business/cit";
import { prisma } from "@/lib/db";
import { computeCapitalAllowances } from "@/lib/engines/business/capital-allowances";
import { citInstalmentSchedule, computeCit, sumCitAmounts } from "@/lib/engines/business/cit";
import { whtAssessmentYear } from "@/lib/engines/business/wht";
import { RuleNeedsVerification } from "@/lib/rules/errors";
import { requireMembership } from "@/server/auth";
import { getRule } from "./rules";
import { vatToday } from "./vat";
import { loadWhtCredits, utcWhtDate, whtIso } from "./wht-data";

export function readCitYear(value: unknown) {
  const current = Number(whtAssessmentYear(vatToday()).start.slice(0, 4));
  const parsed = citYearInput.safeParse(value ?? String(current));
  if (!parsed.success || parsed.data > current) notFound();
  return { current, year: parsed.data, ya: whtAssessmentYear(`${parsed.data}-04-01`) };
}

export async function optionalCitRule<T>(request: Promise<T>) {
  try {
    return await request;
  } catch (error) {
    if (error instanceof RuleNeedsVerification) return null;
    throw error;
  }
}

export async function loadAssets(slug: string, query: unknown) {
  const { organisationId, role } = await requireMembership(slug, BUSINESS_READ_ROLES);
  const year = readCitYear(query);
  const [assets, organisation, rule] = await Promise.all([
    prisma.fixedAsset.findMany({
      where: { organisationId },
      orderBy: [{ dateInUse: "desc" }, { id: "desc" }],
    }),
    prisma.organisation.findUniqueOrThrow({
      where: { id: organisationId },
      select: { currency: true },
    }),
    optionalCitRule(getRule(slug, "CIT", year.ya.start, "LK_CIT_CAPITAL_ALLOWANCES")),
  ]);
  let allowanceNotice: string | null = null;
  try {
    computeCapitalAllowances({
      ya: year.ya,
      rule: rule?.params,
      assets: assets.map((asset) => ({
        id: asset.id,
        assetClass: asset.assetClass,
        cost: asset.cost.toFixed(2),
        dateInUse: whtIso(asset.dateInUse),
        disposedOn: asset.disposedOn ? whtIso(asset.disposedOn) : null,
        disposalProceeds: asset.disposalProceeds?.toFixed(2),
      })),
    });
  } catch (error) {
    if (!(error instanceof RuleNeedsVerification)) throw error;
    allowanceNotice =
      "Capital allowances need verification. You can keep the register up to date while the allowance schedule is unavailable.";
  }
  return { ...year, ...organisation, role, assets, allowanceNotice };
}

export async function loadCit(slug: string, query: unknown) {
  const { organisationId, role } = await requireMembership(slug, BUSINESS_READ_ROLES);
  const year = readCitYear(query);
  const { ya } = year;
  const today = vatToday();
  const [org, period, rateRule, dateRule, penaltyRule] = await Promise.all([
    prisma.organisation.findUniqueOrThrow({
      where: { id: organisationId },
      select: { entityType: true, citSectorCode: true, currency: true },
    }),
    prisma.taxPeriod.findUnique({
      where: {
        organisationId_taxType_periodStart: {
          organisationId,
          taxType: "CIT",
          periodStart: utcWhtDate(ya.start),
        },
      },
      select: { id: true, status: true, periodEnd: true },
    }),
    optionalCitRule(getRule(slug, "CIT", ya.start, "LK_CIT")),
    optionalCitRule(getRule(slug, "CIT", ya.start, "LK_CIT_INSTALMENT_DATES")),
    optionalCitRule(getRule(slug, "CIT", ya.start, "LK_CIT_LATE_INSTALMENT_NOTICE")),
  ]);
  const range = { gte: utcWhtDate(ya.start), lte: utcWhtDate(today < ya.end ? today : ya.end) };
  const posted = { organisationId, status: "POSTED" as const };
  const [sales, expenses, purchases, adjustments, payments, withholding] = await Promise.all([
    prisma.salesInvoice.aggregate({
      where: { ...posted, issueDate: range },
      _sum: { netTotal: true },
    }),
    prisma.expense.findMany({
      where: { ...posted, date: range },
      select: { amount: true, deductibility: true, deductiblePct: true },
    }),
    prisma.purchaseLine.findMany({
      where: { organisationId, isCapitalAsset: false, invoice: { ...posted, invoiceDate: range } },
      select: { net: true, deductibility: true, deductiblePct: true },
    }),
    period
      ? prisma.citAdjustment.findMany({
          where: { organisationId, periodId: period.id },
          orderBy: { id: "asc" },
          select: { id: true, kind: true, description: true, amount: true },
        })
      : [],
    period
      ? prisma.orgTaxPayment.findMany({
          where: {
            organisationId,
            periodId: period.id,
            taxType: "CIT",
            paidOn: { lte: utcWhtDate(today) },
          },
          orderBy: [{ paidOn: "desc" }, { id: "desc" }],
          select: { id: true, paidOn: true, reference: true, amount: true, note: true },
        })
      : [],
    loadWhtCredits(slug, ya.start),
  ]);
  const audited = adjustments.find((row) => row.kind === AUDITED_PROFIT);
  const revenue = sales._sum.netTotal?.toFixed(2) ?? "0";
  const costs = [...expenses, ...purchases.map((row) => ({ ...row, amount: row.net }))].map(
    (row) => ({
      amount: row.amount.toFixed(2),
      deductibility: row.deductibility,
      deductiblePct: row.deductiblePct?.toFixed(2),
    }),
  );
  const instalments = sumCitAmounts(payments.map((row) => row.amount.toFixed(2)));
  const dueDates = dateRule
    ? await optionalCitRule(
        Promise.resolve().then(() => citInstalmentSchedule(ya, dateRule.params)),
      )
    : null;
  let result: ReturnType<typeof computeCit> | null = null;
  let notice: string | null = null;
  const entered = adjustments.flatMap((row) => {
    const kind = adjustmentKind.safeParse(row.kind);
    return kind.success ? [{ kind: kind.data, amount: row.amount.toFixed(2) }] : [];
  });
  if (org.entityType !== "COMPANY")
    notice = "This corporate tax estimate is available for companies.";
  else if (period && whtIso(period.periodEnd) !== ya.end)
    notice = "The saved assessment period needs review.";
  else if (
    !org.citSectorCode ||
    !rateRule?.params.rates.some((rate) => rate.sectorCode === org.citSectorCode)
  )
    notice =
      "A verified rate is required for this assessment year and the sector selected in Settings.";
  else if (
    adjustments.some(
      (row) =>
        row.kind !== AUDITED_PROFIT &&
        row.kind !== INACTIVE_AUDITED_PROFIT &&
        !adjustmentKind.safeParse(row.kind).success,
    )
  )
    notice = "One or more recorded adjustments need review before estimating tax.";
  else {
    try {
      result = computeCit({
        ya,
        entityType: org.entityType,
        streams: [
          {
            sectorCode: org.citSectorCode,
            figures: {
              revenue,
              expenses: audited ? [] : costs,
              accountingProfit: audited?.amount.toFixed(2),
            },
            adjustments: entered,
          },
        ],
        credits: { wht: withholding.credit, instalments },
        rule: rateRule.params,
      });
    } catch (error) {
      if (!(error instanceof RuleNeedsVerification)) throw error;
      notice =
        "The loss set-off needs verification. Review the loss brought forward before using an estimate.";
    }
  }
  return {
    ...year,
    ...org,
    role,
    today,
    period,
    audited,
    adjustments,
    payments,
    withholding,
    instalments,
    dueDates,
    rateRule,
    dateRule,
    penaltyRule,
    revenue,
    costs,
    postedCosts: sumCitAmounts(costs.map((row) => row.amount)),
    result,
    notice,
  };
}
