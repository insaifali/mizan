import "server-only";

import { prisma } from "@/lib/db";
import {
  computeNisab,
  computeZakatableWealth,
  evaluateHawl,
  zakatOn,
  type ZakatAsset,
} from "@/lib/engines/zakat";
import { dateAtUtcMidnight } from "@/lib/entries";
import { d, sum } from "@/lib/money";
import { reconcileZakatHistory, type ZakatHistoryRow } from "@/lib/zakat-page";
import { getCurrentUser } from "./user";
import { getWealth } from "./wealth-queries";

export async function getAnnualZakat() {
  const [user, wealth] = await Promise.all([getCurrentUser(), getWealth()]);
  const gold = wealth.prices.find((price) => price.metal === "GOLD");
  const silver = wealth.prices.find((price) => price.metal === "SILVER");
  const thresholdPrice = user.nisabStandard === "GOLD" ? gold : silver;
  const included = wealth.assets.filter((asset) => asset.zakatable);
  const missing = (["GOLD", "SILVER"] as const).filter(
    (metal) =>
      (user.nisabStandard === metal || included.some((asset) => asset.kind === metal)) &&
      !wealth.prices.some((price) => price.metal === metal && d(price.pricePerGram).gt(0)),
  );
  if (missing.length || !thresholdPrice) return { missing, result: null } as const;

  const incomplete = included.filter((asset) =>
    asset.kind === "GOLD" || asset.kind === "SILVER" ? asset.grams === null : asset.amount === null,
  );
  if (incomplete.length)
    return { missing, incomplete: incomplete.map((asset) => asset.label), result: null } as const;

  const assets = included.map((asset): ZakatAsset => {
    if (asset.kind === "GOLD" || asset.kind === "SILVER") {
      return {
        kind: asset.kind,
        grams: asset.grams!,
        karat: asset.karat ?? undefined,
        purity: asset.purity ?? undefined,
      };
    }
    return { kind: asset.kind, amount: asset.amount! };
  });
  const amounts = computeZakatableWealth({
    assets,
    liabilities: wealth.liabilities,
    prices: { gold: gold?.pricePerGram ?? "0", silver: silver?.pricePerGram ?? "0" },
  });
  const nisab = computeNisab(user.nisabStandard, thresholdPrice.pricePerGram);
  const hawl = evaluateHawl({
    hawlStartDate: user.hawlStartDate,
    today: dateAtUtcMidnight(wealth.today),
    wealth: amounts.total,
    nisab,
    rule: user.hawlRule,
  });
  return {
    missing,
    result: { amounts, nisab, hawl, thresholdPrice, prices: wealth.prices, today: wealth.today },
  } as const;
}

export async function getZakatHistory(): Promise<ZakatHistoryRow[]> {
  const { id: userId } = await getCurrentUser();
  const records = await prisma.zakatRecord.findMany({
    where: { userId },
    orderBy: [{ hawlEnd: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      hawlStart: true,
      hawlEnd: true,
      amountDue: true,
      amountPaid: true,
      paidAt: true,
    },
  });
  return reconcileZakatHistory(
    records.map((record) => ({
      id: record.id,
      hawlStart: record.hawlStart.toISOString().slice(0, 10),
      hawlEnd: record.hawlEnd.toISOString().slice(0, 10),
      amountDue: record.amountDue.toFixed(2),
      amountPaid: record.amountPaid.toFixed(2),
      paidAt: record.paidAt?.toISOString().slice(0, 10) ?? null,
    })),
  );
}

export async function getOnReceiptZakat() {
  const { id: userId } = await getCurrentUser();
  const today = dateAtUtcMidnight(new Date().toISOString().slice(0, 10));
  const entries = await prisma.transaction.findMany({
    where: { userId, type: "INCOME", date: { lte: today } },
    orderBy: [{ date: "desc" }, { id: "desc" }],
    select: { id: true, date: true, category: true, amount: true },
  });
  const rows = entries.map((entry) => ({
    id: entry.id,
    date: entry.date.toISOString().slice(0, 10),
    category: entry.category,
    amount: entry.amount.toFixed(2),
    zakat: zakatOn(entry.amount.toString()).toFixed(2),
  }));
  return { rows, total: sum(rows.map((row) => row.zakat)).toFixed(2) };
}
