"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { dateAtUtcMidnight } from "@/lib/entries";
import { d } from "@/lib/money";
import { zakatPaymentSchema, zakatSettingsSchema } from "@/lib/zakat-page";
import { getAnnualZakat } from "./zakat-queries";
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
        where: { userId: user.id, hawlStart: user.hawlStartDate },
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
  await prisma.user.update({
    where: { id: user.id },
    data: {
      ...settings,
      ...(hawlStartDate !== undefined
        ? { hawlStartDate: hawlStartDate ? dateAtUtcMidnight(hawlStartDate) : null }
        : {}),
    },
  });
  revalidatePath("/zakat");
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
  const record = await prisma.zakatRecord.findFirst({
    where: { id, userId },
    select: { amountDue: true, amountPaid: true },
  });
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
  return { ok: true } as const;
}
