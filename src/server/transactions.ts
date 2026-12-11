"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { dateAtUtcMidnight } from "@/lib/entries";
import { transactionSchema } from "@/lib/validation";
import { getCurrentUser } from "./user";

const entryIdSchema = z.string().min(1).max(64);
const invalidEntry = { ok: false, message: "Check the entry details and try again." } as const;
const unavailableEntry = { ok: false, message: "That entry is no longer available." } as const;

export async function saveEntry(input: unknown, entryId?: unknown) {
  const user = await getCurrentUser();
  const parsed = transactionSchema.safeParse(input);
  const id = z.optional(entryIdSchema).safeParse(entryId);
  if (!parsed.success || !id.success) return invalidEntry;

  const { date, type, category, amount, taxable, note } = parsed.data;
  const available = await prisma.category.findFirst({
    where: { type, name: category, OR: [{ ownerId: null }, { ownerId: user.id }] },
    select: { id: true },
  });
  const data = {
    date: dateAtUtcMidnight(date),
    type,
    category,
    amount,
    taxable: type === "INCOME" && taxable,
    note: note || null,
  };

  if (id.data === undefined) {
    if (!available)
      return { ok: false, field: "category", message: "Choose an available category." } as const;
    await prisma.transaction.create({ data: { ...data, userId: user.id } });
  } else {
    // Keep an entry editable if its original category has since been removed.
    const result = await prisma.transaction.updateMany({
      where: {
        id: id.data,
        userId: user.id,
        ...(available ? {} : { category, type }),
      },
      data,
    });
    if (result.count === 0) return unavailableEntry;
  }

  revalidatePath("/entries");
  revalidatePath("/dashboard");
  return { ok: true } as const;
}

export async function deleteEntry(input: unknown) {
  const user = await getCurrentUser();
  const id = entryIdSchema.safeParse(input);
  if (!id.success) return unavailableEntry;

  const result = await prisma.transaction.deleteMany({ where: { id: id.data, userId: user.id } });
  if (result.count === 0) return unavailableEntry;

  revalidatePath("/entries");
  revalidatePath("/dashboard");
  return { ok: true } as const;
}
