import "server-only";

import { prisma } from "@/lib/db";
import { calculateAnnualTax } from "@/lib/engines/tax";
import { d, ZERO } from "@/lib/money";
import { getTaxContext } from "./tax-queries";

export async function getAnnualTaxReport(year?: number) {
  const context = await getTaxContext(year);
  if (!context) return null;
  const { user, profile, period, range, cutoff } = context;
  const where = { userId: user.id, date: { gte: range.start, lte: cutoff } };
  const [groups, payments] = await prisma.$transaction(
    [
      prisma.transaction.groupBy({
        by: ["category", "taxable"],
        where: { ...where, type: "INCOME" },
        _sum: { amount: true },
        orderBy: { category: "asc" },
      }),
      prisma.taxPayment.aggregate({ where, _sum: { amount: true } }),
    ],
    { isolationLevel: "RepeatableRead" },
  );

  const categories = new Map<string, { income: typeof ZERO; taxable: typeof ZERO }>();
  let taxableTotal = ZERO;
  let incomeTotal = ZERO;
  for (const group of groups) {
    const amount = d(group._sum.amount?.toString() ?? 0);
    const category = categories.get(group.category) ?? { income: ZERO, taxable: ZERO };
    category.income = category.income.plus(amount);
    incomeTotal = incomeTotal.plus(amount);
    if (group.taxable) {
      category.taxable = category.taxable.plus(amount);
      taxableTotal = taxableTotal.plus(amount);
    }
    categories.set(group.category, category);
  }

  return {
    profile,
    period,
    locale: user.locale,
    currency: user.currency,
    cutoff: cutoff.toISOString().slice(0, 10),
    categories,
    incomeTotal,
    taxableTotal,
    taxPaid: payments._sum.amount?.toString() ?? "0",
    tax:
      profile.currency === user.currency && cutoff >= range.start
        ? calculateAnnualTax(taxableTotal, profile)
        : null,
  };
}
