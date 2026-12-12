"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/server/audit";
import { requireMembership, requireUser } from "@/server/auth";
import { calendarWriteRoles, loadCalendarMonth } from "./calendar";
import { lockForRoles } from "./organisation-lock";
import { vatToday } from "./vat";

export async function markCalendarPaid(slug: string, month: string, key: string) {
  const { organisationId } = await requireMembership(slug, calendarWriteRoles);
  const user = await requireUser();
  if (
    !z
      .string()
      .regex(/^20\d{2}-(0[1-9]|1[0-2])$/)
      .safeParse(month).success
  )
    return;
  const org = await prisma.organisation.findUniqueOrThrow({ where: { id: organisationId } });
  const { items } = await loadCalendarMonth(org, month, vatToday());
  const item = items.find((entry) => entry.key === key);
  if (!item || item.status === "DONE" || !["VAT_PAYMENT", "CIT_INSTALMENT"].includes(item.kind))
    return;

  await prisma.$transaction(async (tx) => {
    await lockForRoles(tx, organisationId, user.id, calendarWriteRoles);
    const { count } = await tx.calendarPayment.createMany({
      data: { organisationId, obligationKey: item.key },
      skipDuplicates: true,
    });
    if (count)
      await writeAudit(tx, {
        organisationId,
        actorUserId: user.id,
        action: "MARK_PAID",
        entityType: "CalendarPayment",
        entityId: item.key,
        after: { dueDate: item.dueDate, kind: item.kind },
      });
  });
  revalidatePath(`/b/${slug}/calendar`);
}
