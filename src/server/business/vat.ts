import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { addMonths } from "@/lib/engines/business/dates";
import { computeVatPeriod, vatRecoveryTurnover } from "@/lib/engines/business/vat";
import { monitorVatRegistration } from "@/lib/engines/business/thresholds";
import { vatPeriodFor, vatPeriodsForYear } from "@/lib/engines/business/vat-periods";
import { RuleNeedsVerification } from "@/lib/rules/errors";
import { requireMembership } from "@/server/auth";
import { getRule } from "./rules";

export const VAT_EXPORT_ROLES = ["OWNER", "ACCOUNTANT", "VIEWER"] as const;
const VAT_READ_ROLES = [...VAT_EXPORT_ROLES, "BOOKKEEPER"] as const;
const utc = (value: string) => new Date(`${value}T00:00:00Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);
const localDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Colombo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export const vatToday = () => localDate.format(new Date());
const usableDate = z.iso.date().refine((date) => date >= "1900-01-01" && date <= "9998-12-31");

async function vatWorkspace(slug: string) {
  const { organisationId, role } = await requireMembership(slug, VAT_READ_ROLES);
  const organisation = await prisma.organisation.findUniqueOrThrow({
    where: { id: organisationId },
    select: { vatRegistered: true, vatFrequency: true, currency: true, countryCode: true },
  });
  return { ...organisation, organisationId, role };
}

export async function listVatPeriods(slug: string, year: number) {
  const workspace = await vatWorkspace(slug);
  const stored = await prisma.taxPeriod.findMany({
    where: {
      organisationId: workspace.organisationId,
      taxType: "VAT",
      periodStart: { lte: utc(`${year}-12-31`) },
      periodEnd: { gte: utc(`${year}-01-01`) },
    },
    select: { periodStart: true, periodEnd: true, status: true },
  });
  const saved = stored.map((period) => ({
    start: iso(period.periodStart),
    end: iso(period.periodEnd),
    status: period.status,
  }));
  const generated =
    workspace.vatRegistered && workspace.vatFrequency
      ? vatPeriodsForYear(year, workspace.vatFrequency)
      : [];
  return {
    workspace,
    periods: [
      ...saved,
      ...generated
        .filter(
          (range) =>
            !saved.some((period) => period.start <= range.end && range.start <= period.end),
        )
        .map((range) => ({ ...range, status: "OPEN" as const })),
    ].sort((a, b) => b.start.localeCompare(a.start)),
  };
}

export async function loadVatSchedule(slug: string, start: string) {
  const workspace = await vatWorkspace(slug);
  if (!usableDate.safeParse(start).success) notFound();
  const { organisationId } = workspace;
  const saved = await prisma.taxPeriod.findFirst({
    where: { organisationId, taxType: "VAT", periodStart: utc(start) },
    select: { id: true, periodEnd: true, status: true, filedAt: true },
  });
  const generated =
    workspace.vatRegistered && workspace.vatFrequency
      ? vatPeriodFor(start, workspace.vatFrequency)
      : null;
  if (!saved) {
    if (!generated || generated.start !== start) notFound();
    const overlapping = await prisma.taxPeriod.findFirst({
      where: {
        organisationId,
        taxType: "VAT",
        periodStart: { lte: utc(generated.end) },
        periodEnd: { gte: utc(start) },
      },
      select: { id: true },
    });
    if (overlapping) notFound();
  }
  const period = {
    start,
    end: saved ? iso(saved.periodEnd) : generated!.end,
    id: saved?.id ?? `preview:${start}`,
  };
  const status = saved?.status ?? "OPEN";
  const today = vatToday();
  const cutoff = today < period.end ? today : period.end;
  const filingDate = saved?.filedAt
    ? localDate.format(saved.filedAt)
    : today > period.end
      ? today
      : period.end;
  const context = { workspace, period, status, filingDate };

  try {
    const [limits, deadlines, sales, purchases, recovery] = await Promise.all([
      getRule(slug, "VAT", period.end, "LK_VAT_INPUT_CREDIT_LIMITS"),
      getRule(slug, "VAT", period.end, "LK_VAT_DEADLINES"),
      prisma.salesInvoice.findMany({
        where: {
          organisationId,
          status: "POSTED",
          issueDate: { gte: utc(start), lte: utc(cutoff) },
        },
        orderBy: [{ issueDate: "asc" }, { number: "asc" }],
        select: {
          id: true,
          number: true,
          issueDate: true,
          vatTotal: true,
          party: { select: { name: true } },
          lines: {
            where: { organisationId },
            select: { net: true, vatTreatment: true, ruleSetIds: true },
          },
        },
      }),
      prisma.purchaseInvoice.findMany({
        where: {
          organisationId,
          status: "POSTED",
          invoiceDate: { lte: utc(cutoff) },
          OR: [
            { isImport: false },
            { customsDeclDate: null },
            { customsDeclDate: { lte: utc(cutoff) } },
          ],
        },
        orderBy: [{ invoiceDate: "asc" }, { supplierInvoiceNo: "asc" }, { id: "asc" }],
        select: {
          id: true,
          supplierInvoiceNo: true,
          invoiceDate: true,
          isImport: true,
          customsDeclDate: true,
          claimedInPeriodId: true,
          party: { select: { name: true } },
          lines: {
            where: { organisationId },
            orderBy: [{ position: "asc" }, { id: "asc" }],
            select: { id: true, description: true, vat: true, inputVatStatus: true },
          },
        },
      }),
      getRule(slug, "VAT", period.end, "LK_VAT_APPORTIONMENT").catch((error: unknown) => {
        if (error instanceof RuleNeedsVerification) return undefined;
        throw error;
      }),
    ]);
    const result = computeVatPeriod({
      period,
      filingDate,
      rule: { ...limits.params, ...deadlines.params },
      listUnallocated: true,
      listPendingApportionment: true,
      sales: sales.map((sale) => ({
        id: sale.id,
        status: "POSTED",
        taxPoint: iso(sale.issueDate),
        vat: sale.vatTotal.toString(),
      })),
      purchases: purchases.map((purchase) => ({
        ...purchase,
        status: "POSTED",
        invoiceDate: iso(purchase.invoiceDate),
        customsDeclDate: purchase.customsDeclDate ? iso(purchase.customsDeclDate) : null,
        lines: purchase.lines.map((line) => ({ ...line, vat: line.vat.toString() })),
      })),
      recovery: recovery
        ? {
            ...vatRecoveryTurnover(
              sales.flatMap((sale) =>
                sale.lines.map((line) => ({
                  treatment: line.vatTreatment,
                  net: line.net.toString(),
                })),
              ),
            ),
            rule: recovery.params,
          }
        : undefined,
    });
    const ids = [
      ...new Set(sales.flatMap((sale) => sale.lines.flatMap((line) => line.ruleSetIds))),
    ];
    const snapshotRules = ids.length
      ? await prisma.taxRuleSet.findMany({
          where: {
            id: { in: ids },
            taxType: "VAT",
            status: "ENACTED",
            countryCode: workspace.countryCode,
            OR: [{ organisationId }, { organisationId: null }],
          },
          select: { id: true, code: true, version: true, sourceUrl: true, sourceNote: true },
        })
      : [];
    if (
      snapshotRules.length !== ids.length ||
      sales.some((sale) => sale.lines.some((line) => !line.ruleSetIds.length))
    ) {
      throw new RuleNeedsVerification("VAT sales rule history");
    }
    const inputs = new Map(result.purchases.map((item) => [item.id, item]));
    return {
      ...context,
      error: null,
      limits,
      deadlines,
      recovery,
      snapshotRules,
      recoveryPercent: result.recoveryRatio?.times(100).toFixed(2),
      outputVat: result.outputVat.toFixed(2),
      inputVat: result.inputClaimable.toFixed(2),
      expiredVat: result.expiredVat.toFixed(2),
      netVat: result.hasPending ? null : result.netVat.toFixed(2),
      balance: result.hasPending ? null : result.status,
      paymentDue: result.paymentDue,
      returnDue: result.returnDue,
      sales: sales.map((sale) => ({
        id: sale.id,
        number: sale.number,
        date: iso(sale.issueDate),
        party: sale.party.name,
        vat: sale.vatTotal.toFixed(2),
        ruleIds: [...new Set(sale.lines.flatMap((line) => line.ruleSetIds))],
      })),
      purchases: purchases.flatMap((purchase) => {
        const calculated = inputs.get(purchase.id);
        if (!calculated) return [];
        return calculated.lines.map((line, index) => ({
          id: line.id,
          number: purchase.supplierInvoiceNo,
          date: iso(purchase.invoiceDate),
          customsDate:
            purchase.isImport && purchase.customsDeclDate ? iso(purchase.customsDeclDate) : null,
          party: purchase.party.name,
          description: purchase.lines[index].description,
          deadline: calculated.deadline,
          status: line.status,
          recordedVat: String(line.vat),
          inputVat: line.inputVat.toFixed(2),
        }));
      }),
    };
  } catch (error) {
    if (error instanceof RuleNeedsVerification) return { ...context, error: error.message };
    throw error;
  }
}

export async function loadVatThreshold(slug: string) {
  const workspace = await vatWorkspace(slug);
  const today = vatToday();
  const current = vatPeriodFor(today, workspace.vatFrequency ?? "MONTHLY");
  try {
    const rule = await getRule(slug, "VAT", today, "LK_VAT_REGISTRATION");
    const sales = await prisma.salesInvoice.findMany({
      where: {
        organisationId: workspace.organisationId,
        status: "POSTED",
        issueDate: { gt: utc(addMonths(today, -12)), lte: utc(today) },
      },
      select: {
        issueDate: true,
        lines: {
          where: { organisationId: workspace.organisationId },
          select: { net: true, vatTreatment: true },
        },
      },
    });
    const result = monitorVatRegistration(
      sales.flatMap((sale) =>
        sale.lines.map((line) => ({
          date: iso(sale.issueDate),
          amount: line.net.toString(),
          treatment: line.vatTreatment,
          status: "POSTED",
        })),
      ),
      current,
      today,
      rule.params,
    );
    return {
      rule,
      currency: workspace.currency,
      annual: result.annual,
      period: workspace.vatFrequency ? result.period : null,
    };
  } catch (error) {
    if (error instanceof RuleNeedsVerification) return null;
    throw error;
  }
}
