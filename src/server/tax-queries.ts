import "server-only";

import { prisma } from "@/lib/db";
import { getTaxYearRange, projectAnnualIncome } from "@/lib/engines/tax";
import { dateAtUtcMidnight } from "@/lib/entries";
import { sum } from "@/lib/money";
import type { TaxPaymentRow, TaxPeriod } from "@/lib/tax-page";
import { BLANK_TAX_PROFILE_ID } from "@/lib/tax-profiles";
import { getTaxProfile } from "./tax-profile-queries";
import { getCurrentUser } from "./user";

export async function getTaxContext(requestedYear?: number) {
  const user = await getCurrentUser();
  if (!user.taxProfileId || user.taxProfileId === BLANK_TAX_PROFILE_ID) return null;
  const profile = await getTaxProfile(user.taxProfileId);
  if (!profile) return null;

  const today = new Date().toISOString().slice(0, 10);
  const asOf = dateAtUtcMidnight(today);
  const currentRange = getTaxYearRange(profile.yearStartMonth, profile.yearStartDay, asOf);
  const currentYear = currentRange.start.getUTCFullYear();
  const year = requestedYear ?? currentYear;
  const range =
    year === currentYear
      ? currentRange
      : getTaxYearRange(
          profile.yearStartMonth,
          profile.yearStartDay,
          new Date(Date.UTC(year, profile.yearStartMonth - 1, profile.yearStartDay)),
        );
  const period: TaxPeriod = {
    label: range.label,
    start: range.start.toISOString().slice(0, 10),
    end: range.end.toISOString().slice(0, 10),
    today,
    year,
    currentYear,
  };
  const cutoff = asOf < range.end ? asOf : range.end;

  return { user, profile, period, range, cutoff };
}

export async function getTaxSnapshot(requestedYear: number | undefined) {
  const context = await getTaxContext(requestedYear);
  if (!context) return null;
  const { user, profile, period, range, cutoff } = context;

  const [income, payments] = await prisma.$transaction(
    [
      prisma.transaction.aggregate({
        where: {
          userId: user.id,
          type: "INCOME",
          taxable: true,
          date: { gte: range.start, lte: cutoff },
        },
        _sum: { amount: true },
      }),
      prisma.taxPayment.findMany({
        where: { userId: user.id, date: { gte: range.start, lte: range.end } },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }],
        select: { id: true, date: true, amount: true, note: true },
      }),
    ],
    { isolationLevel: "RepeatableRead" },
  );

  const incomeToDate = income._sum.amount?.toFixed(2) ?? "0.00";
  const paymentRows: TaxPaymentRow[] = payments.map(({ date, amount, ...payment }) => ({
    ...payment,
    date: date.toISOString().slice(0, 10),
    amount: amount.toFixed(2),
  }));

  return {
    profile,
    period,
    accountCurrency: user.currency,
    locale: user.locale,
    incomeToDate,
    projectedIncome: projectAnnualIncome(
      incomeToDate,
      range,
      dateAtUtcMidnight(period.today),
    ).toFixed(2),
    taxPaid: sum(
      paymentRows.filter(({ date }) => date <= period.today).map(({ amount }) => amount),
    ).toFixed(2),
    payments: paymentRows,
  };
}
