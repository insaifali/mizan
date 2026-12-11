"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { dateAtUtcMidnight } from "@/lib/entries";
import { assetSchema, liabilitySchema, metalPriceSchema } from "@/lib/validation";
import { getCurrentUser } from "./user";

const idSchema = z.string().min(1).max(64);
const unavailable = { ok: false, message: "That record is no longer available." } as const;
const priceInputs = z.object({ gold: z.string().trim(), silver: z.string().trim() });

export async function saveAsset(input: unknown, assetId?: unknown) {
  const { id: userId } = await getCurrentUser();
  const parsed = assetSchema.safeParse(input);
  const id = idSchema.optional().safeParse(assetId);
  if (!id.success) return unavailable;
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message } as const;

  const asset = parsed.data;
  const data = {
    kind: asset.kind,
    label: asset.label,
    zakatable: asset.zakatable,
    amount: "amount" in asset ? asset.amount : null,
    grams: "grams" in asset ? asset.grams : null,
    karat: asset.kind === "GOLD" ? (asset.karat ?? null) : null,
    purity: asset.kind === "SILVER" ? (asset.purity ?? null) : null,
  };
  if (id.data === undefined) {
    await prisma.asset.create({ data: { ...data, userId } });
  } else {
    const updated = await prisma.asset.updateMany({ where: { id: id.data, userId }, data });
    if (!updated.count) return unavailable;
  }
  revalidatePath("/wealth");
  revalidatePath("/dashboard");
  return { ok: true } as const;
}

export async function saveLiability(input: unknown, liabilityId?: unknown) {
  const { id: userId } = await getCurrentUser();
  const parsed = liabilitySchema.safeParse(input);
  const id = idSchema.optional().safeParse(liabilityId);
  if (!id.success) return unavailable;
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message } as const;

  if (id.data === undefined) {
    await prisma.liability.create({ data: { ...parsed.data, userId } });
  } else {
    const updated = await prisma.liability.updateMany({
      where: { id: id.data, userId },
      data: parsed.data,
    });
    if (!updated.count) return unavailable;
  }
  revalidatePath("/wealth");
  revalidatePath("/dashboard");
  return { ok: true } as const;
}

export async function deleteWealthRecord(input: unknown) {
  const { id: userId } = await getCurrentUser();
  const parsed = z.object({ type: z.enum(["asset", "liability"]), id: idSchema }).safeParse(input);
  if (!parsed.success) return unavailable;
  const where = { id: parsed.data.id, userId };
  const deleted =
    parsed.data.type === "asset"
      ? await prisma.asset.deleteMany({ where })
      : await prisma.liability.deleteMany({ where });
  if (!deleted.count) return unavailable;
  revalidatePath("/wealth");
  revalidatePath("/dashboard");
  return { ok: true } as const;
}

export async function saveMetalPrices(input: unknown) {
  const { id: userId, currency } = await getCurrentUser();
  const amounts = priceInputs.safeParse(input);
  if (!amounts.success) return { ok: false, message: "Enter a gold or silver price." } as const;
  const date = new Date().toISOString().slice(0, 10);
  const prices: Prisma.MetalPriceCreateManyInput[] = [];
  for (const [metal, amount] of [
    ["GOLD", amounts.data.gold],
    ["SILVER", amounts.data.silver],
  ] as const) {
    if (!amount) continue;
    const price = metalPriceSchema.safeParse({ date, metal, currency, pricePerGram: amount });
    if (!price.success)
      return {
        ok: false,
        message: `${metal === "GOLD" ? "Gold" : "Silver"} price must be positive with up to two decimal places.`,
      } as const;
    prices.push({ ...price.data, date: dateAtUtcMidnight(date), userId, source: "manual" });
  }
  if (!prices.length) return { ok: false, message: "Enter at least one price." } as const;

  await prisma.$transaction(async (tx) => {
    for (const price of prices) {
      // Insert first so concurrent saves are serialized by the unique index.
      await tx.metalPrice.createMany({ data: [price], skipDuplicates: true });
      await tx.metalPrice.updateMany({
        where: { userId, currency, metal: price.metal, date: price.date },
        data: { pricePerGram: price.pricePerGram, source: "manual" },
      });
    }
  });
  revalidatePath("/wealth");
  revalidatePath("/dashboard");
  return { ok: true } as const;
}
