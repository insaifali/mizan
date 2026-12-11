import "server-only";

import { prisma } from "@/lib/db";
import type { AssetRow, MetalPriceRow } from "@/lib/wealth";
import { getCurrentUser } from "./user";

export async function getLatestMetalPrices() {
  const { id: userId, currency } = await getCurrentUser();
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const prices = await Promise.all(
    (["GOLD", "SILVER"] as const).map((metal) =>
      prisma.metalPrice.findFirst({
        where: { userId, currency, metal, date: { lte: today } },
        orderBy: { date: "desc" },
        select: { metal: true, pricePerGram: true, date: true, source: true },
      }),
    ),
  );
  return prices.flatMap((price): MetalPriceRow[] =>
    price
      ? [
          {
            ...price,
            date: price.date.toISOString().slice(0, 10),
            pricePerGram: price.pricePerGram.toFixed(2),
          },
        ]
      : [],
  );
}

export async function getWealth() {
  const user = await getCurrentUser();
  const [assets, liabilities, prices] = await Promise.all([
    prisma.asset.findMany({
      where: { userId: user.id },
      orderBy: [{ label: "asc" }, { id: "asc" }],
    }),
    prisma.liability.findMany({
      where: { userId: user.id },
      orderBy: [{ label: "asc" }, { id: "asc" }],
    }),
    getLatestMetalPrices(),
  ]);
  return {
    currency: user.currency,
    locale: user.locale,
    today: new Date().toISOString().slice(0, 10),
    assets: assets.map(
      ({ id, kind, label, zakatable, amount, grams, karat, purity }): AssetRow => ({
        id,
        kind,
        label,
        zakatable,
        karat,
        amount: amount?.toFixed(2) ?? null,
        grams: grams?.toString() ?? null,
        purity: purity?.toString() ?? null,
      }),
    ),
    liabilities: liabilities.map(({ id, label, amount, dueWithinYear }) => ({
      id,
      label,
      amount: amount.toFixed(2),
      dueWithinYear,
    })),
    prices,
  };
}
