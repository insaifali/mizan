"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { dateAtUtcMidnight } from "@/lib/entries";
import { d } from "@/lib/money";
import { zakatPaymentSchema, zakatSettingsSchema } from "@/lib/zakat-page";
import { getAnnualZakat, getZakatHistory } from "./zakat-queries";
import { getCurrentUser } from "./user";

export async function syncHawl() {
  const user = await getCurrentUser();
  if (!user.zakatEnabled || user.zakatMethod !== "ANNUAL_WEALTH") return false;
  const { result } = await getAnnualZakat();
  if (!result || result.hawl.hawlStartDate?.getTime() === user.hawlStartDate?.getTime())
    return false;

  const updated = await prisma.$transaction(async (tx) => {
    // Claim the transition before creating a record so simultaneous visits cannot bill the same hawl twice.
    const won = await tx.user.updateMany({
      where: {
        id: user.id,
        hawlStartDate: user.hawlStartDate,
        zakatMethod: user.zakatMethod,
        nisabStandard: user.nisabStandard,
        hawlRule: user.hawlRule,
        zakatEnabled: true,
      },
      data: { hawlStartDate: result.hawl.hawlStartDate },
    });
    if (!won.count) return false;
    if (result.hawl.status === "DUE" && user.hawlStartDate) {
      const existing = await tx.zakatRecord.findFirst({
        where: {
          userId: user.id,
          hawlStart: { lt: dateAtUtcMidnight(result.today) },
          hawlEnd: { gt: user.hawlStartDate },
        },
        select: { id: true },
      });
      if (!existing) {
        await tx.zakatRecord.create({
          data: {
            userId: user.id,
            hawlStart: user.hawlStartDate,
            hawlEnd: dateAtUtcMidnight(result.today),
            zakatableWealth: result.amounts.total.toFixed(2),
            nisabValue: result.nisab.toFixed(2),
            amountDue: result.hawl.zakatDue.toFixed(2),
          },
        });
      }
    }
    return true;
  });
  revalidatePath("/zakat");
  revalidatePath("/dashboard");
  return updated;
}

export async function saveZakatSettings(input: unknown) {
  const user = await getCurrentUser();
  const parsed = zakatSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message } as const;
  const { hawlStartDate, ...settings } = parsed.data;
  if (hawlStartDate && hawlStartDate > new Date().toISOString().slice(0, 10)) {
    return { ok: false, message: "The hawl start date must be today or earlier." } as const;
  }
  const saved = await prisma.$transaction(async (tx) => {
    // Serialize a manual date correction with the automatic hawl transition.
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${user.id} FOR UPDATE`;
    const start = hawlStartDate ? dateAtUtcMidnight(hawlStartDate) : null;
    if (start) {
      const completed = await tx.zakatRecord.findFirst({
        where: { userId: user.id, hawlEnd: { gt: start } },
        orderBy: { hawlEnd: "desc" },
        select: { hawlEnd: true },
      });
      if (completed) return false;
    }
    await tx.user.update({
      where: { id: user.id },
      data: { ...settings, ...(hawlStartDate !== undefined ? { hawlStartDate: start } : {}) },
    });
    return true;
  });
  if (!saved)
    return {
      ok: false,
      message:
        "Choose a start date on or after your most recent completed hawl. Its estimate and payments are already in your history.",
    } as const;
  revalidatePath("/zakat");
  revalidatePath("/dashboard");
  return { ok: true } as const;
}

export async function recordZakatPayment(input: unknown) {
  const { id: userId } = await getCurrentUser();
  const parsed = z
    .object({
      id: z.string().min(1).max(64),
      payment: z.union([z.literal("full"), zakatPaymentSchema]),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, message: "Enter a valid payment amount." } as const;
  const { id, payment } = parsed.data;
  const record = (await getZakatHistory()).find((item) => item.id === id);
  if (!record) return { ok: false, message: "This zakat record is unavailable." } as const;
  const due = d(record.amountDue.toString());
  const paid = d(record.amountPaid.toString());
  const remaining = due.minus(paid);
  const amount = payment === "full" ? remaining : d(payment.amount);
  if (amount.lte(0) || amount.gt(remaining)) {
    return {
      ok: false,
      message: "The payment must be positive and cannot exceed the balance.",
    } as const;
  }
  const next = paid.plus(amount);
  const updated = await prisma.zakatRecord.updateMany({
    where: { id, userId, amountPaid: record.amountPaid },
    data: { amountPaid: next.toFixed(2), paidAt: next.eq(due) ? new Date() : null },
  });
  if (!updated.count)
    return {
      ok: false,
      message: "The balance changed. Reload and check the latest payment before retrying.",
    } as const;
  revalidatePath("/zakat");
  revalidatePath("/dashboard");
  return { ok: true } as const;
}
