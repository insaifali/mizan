"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { dateAtUtcMidnight } from "@/lib/entries";
import { taxPaymentSchema } from "@/lib/validation";
import { getCurrentUser } from "./user";

const paymentIdSchema = z.string().min(1).max(64);
const unavailable = { ok: false, message: "That tax payment is no longer available." } as const;

export async function saveTaxPayment(input: unknown, paymentId?: unknown) {
  const user = await getCurrentUser();
  const parsed = taxPaymentSchema.safeParse(input);
  const id = paymentIdSchema.optional().safeParse(paymentId);
  if (!id.success) return unavailable;
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message } as const;

  const { date, amount, note } = parsed.data;
  if (date > new Date().toISOString().slice(0, 10)) {
    return { ok: false, message: "Enter a payment date of today or earlier." } as const;
  }
  const data = { date: dateAtUtcMidnight(date), amount, note: note || null };

  if (id.data === undefined) {
    await prisma.taxPayment.create({ data: { ...data, userId: user.id } });
  } else {
    const result = await prisma.taxPayment.updateMany({
      where: { id: id.data, userId: user.id },
      data,
    });
    if (!result.count) return unavailable;
  }

  revalidatePath("/tax");
  revalidatePath("/dashboard");
  return { ok: true } as const;
}

export async function deleteTaxPayment(input: unknown) {
  const user = await getCurrentUser();
  const id = paymentIdSchema.safeParse(input);
  if (!id.success) return unavailable;

  const result = await prisma.taxPayment.deleteMany({ where: { id: id.data, userId: user.id } });
  if (!result.count) return unavailable;
  revalidatePath("/tax");
  revalidatePath("/dashboard");
  return { ok: true } as const;
}
