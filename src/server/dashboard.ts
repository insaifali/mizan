import "server-only";

import { prisma } from "@/lib/db";
import type { DashboardData, DashboardMonth, DashboardZakat } from "@/lib/dashboard";
import {
  calculateAnnualTax,
  getTaxYearRange,
  taxFundingProgress,
  type TaxYearRange,
} from "@/lib/engines/tax";
import { dateAtUtcMidnight } from "@/lib/entries";
import { Decimal, d, sum } from "@/lib/money";
import { hawlsOverlap } from "@/lib/zakat-page";
import { getTaxSnapshot } from "./tax-queries";
import { getCurrentUser } from "./user";
import { getAnnualZakat, getOnReceiptZakat, getZakatHistory } from "./zakat-queries";

const dateOnly = (date: Date) => date.toISOString().slice(0, 10);

function getMonths(range: TaxYearRange, today: string, locale: string): DashboardMonth[] {
  const format = new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" });
  function boundary(index: number) {
    const year = range.start.getUTCFullYear();
    const month = range.start.getUTCMonth() + index;
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, month, Math.min(lastDay, range.start.getUTCDate())));
  }
  return Array.from({ length: 12 }, (_, index) => {
    const start = boundary(index);
    const end = boundary(index + 1);
    end.setUTCDate(end.getUTCDate() - 1);
    const id = dateOnly(start);
    return {
      id,
      label: format.format(start),
      start: id,
      end: dateOnly(end),
      income: id <= today ? "0.00" : null,
      expenses: id <= today ? "0.00" : null,
    };
  });
}

async function dashboardZakat(
  user: Awaited<ReturnType<typeof getCurrentUser>>,
): Promise<DashboardZakat> {
  if (!user.zakatEnabled) return { mode: "paused" };
  if (user.zakatMethod === "ON_RECEIPT") {
    const receipt = await getOnReceiptZakat();
    return { mode: "receipt", total: receipt.total };
  }
  const [{ result }, records] = await Promise.all([getAnnualZakat(), getZakatHistory()]);
  if (!result) return { mode: "unavailable" };
  const outstanding = sum(
    records.map((record) => Decimal.max(d(record.amountDue).minus(record.amountPaid), 0)),
  );
  const start = user.hawlStartDate && dateOnly(user.hawlStartDate);
  const newlyDue =
    result.hawl.status === "DUE" &&
    start &&
    !records.some((record) => hawlsOverlap(record, { hawlStart: start, hawlEnd: result.today }));
  return {
    mode: "annual",
    standard: user.nisabStandard.toLowerCase(),
    percent: result.amounts.total.div(result.nisab).times(100).toString(),
    due: outstanding.plus(newlyDue ? result.hawl.zakatDue : 0).toFixed(2),
    elapsed: result.hawl.daysElapsed,
    status: result.hawl.status,
  };
}

export async function getDashboard(selectedMonth?: string): Promise<DashboardData> {
  const user = await getCurrentUser();
  const [tax, zakat] = await Promise.all([getTaxSnapshot(undefined), dashboardZakat(user)]);
  const today = tax?.period.today ?? dateOnly(new Date());
  const asOf = dateAtUtcMidnight(today);
  const range = tax
    ? {
        start: dateAtUtcMidnight(tax.period.start),
        end: dateAtUtcMidnight(tax.period.end),
        label: tax.period.label,
      }
    : getTaxYearRange(1, 1, asOf);
  const months = getMonths(range, today, user.locale);
  const requested = months.findIndex(
    (month) => month.id === selectedMonth || month.label === selectedMonth,
  );
  const selectedIndex =
    requested >= 0
      ? requested
      : months.findIndex((month) => month.start <= today && month.end >= today);
  const selected = months[selectedIndex];
  const [grouped, recent] = await prisma.$transaction(
    [
      prisma.transaction.groupBy({
        by: ["date", "type"],
        where: { userId: user.id, date: { gte: range.start, lte: asOf } },
        _sum: { amount: true },
      }),
      prisma.transaction.findMany({
        where: {
          userId: user.id,
          date: {
            gte: dateAtUtcMidnight(selected.start),
            lte: dateAtUtcMidnight(selected.end < today ? selected.end : today),
          },
        },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }],
        take: 5,
        select: {
          id: true,
          date: true,
          category: true,
          amount: true,
          type: true,
          taxable: true,
          note: true,
        },
      }),
    ],
    { isolationLevel: "RepeatableRead" },
  );

  for (const group of grouped) {
    const day = dateOnly(group.date);
    const month = months.find((item) => item.start <= day && item.end >= day);
    if (!month || !group._sum.amount) continue;
    const field = group.type === "INCOME" ? "income" : "expenses";
    month[field] = d(month[field] ?? 0)
      .plus(group._sum.amount.toString())
      .toFixed(2);
  }

  const estimate =
    tax && tax.accountCurrency === tax.profile.currency
      ? calculateAnnualTax(tax.projectedIncome, tax.profile).totalTax
      : null;
  const coverage =
    estimate && tax ? taxFundingProgress(estimate, tax.taxPaid).coveredFraction : null;
  return {
    name: user.name?.trim().split(/\s+/)[0] || null,
    currency: user.currency,
    locale: user.locale,
    yearLabel: range.label,
    months,
    selectedIndex,
    entries: recent.map(({ date, amount, ...row }) => ({
      ...row,
      date: dateOnly(date),
      amount: amount.toFixed(2),
    })),
    incomeToDate: sum(months.map((month) => month.income ?? 0)).toFixed(2),
    expensesToDate: sum(months.map((month) => month.expenses ?? 0)).toFixed(2),
    tax: tax
      ? {
          profile: tax.profile.name,
          sourceUrl: tax.profile.sourceUrl,
          estimate: estimate?.toFixed(2) ?? null,
          paid: tax.taxPaid,
          coverage: coverage?.toString() ?? null,
        }
      : null,
    zakat,
  };
}
