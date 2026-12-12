"use server";

import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { PeriodStatus } from "@/generated/prisma/enums";
import { z } from "zod";
import {
  periodHref,
  periodStart,
  periodTax,
  periodTransitions,
  snapshotSchema,
} from "@/lib/business/period-workflow";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/server/audit";
import { requireMembership, requireUser } from "@/server/auth";
import { lockForRoles } from "./organisation-lock";
import { storedSnapshot, resolvePeriodRange } from "./period-data";
import { BusinessDocumentError, invalidateReviewedPeriods } from "./period-lock";
import { buildPeriodSnapshot } from "./period-snapshot";
import { vatToday } from "./vat";
import { utcWhtDate, whtIso } from "./wht-data";

const intentInput = z.enum(["prepare", "review", "file", "lock", "reopen"]);
export async function changePeriod(
  slug: string,
  type: string,
  date: string,
  _previous: { error?: string; success?: string },
  form: FormData,
): Promise<{ error?: string; success?: string }> {
  const parsed = z
    .object({ tax: periodTax, start: periodStart, intent: intentInput })
    .safeParse({ tax: type, start: date, intent: form.get("intent") });
  if (!parsed.success) notFound();
  const { tax, start, intent } = parsed.data;
  const transition = periodTransitions[intent];
  const { organisationId } = await requireMembership(slug, transition.roles);
  const { id: actorUserId } = await requireUser();
  const detail = z.string().trim().min(3).max(300).safeParse(form.get("detail"));
  if ((intent === "file" || intent === "reopen") && !detail.success)
    return {
      error:
        intent === "file"
          ? "Enter the IRD filing reference."
          : "Enter a reason for reopening this period.",
    };
  const now = new Date();
  const key = { organisationId, taxType: tax, periodStart: utcWhtDate(start) };
  try {
    const result = await prisma.$transaction(
      async (tx) => {
        await lockForRoles(tx, organisationId, actorUserId, transition.roles);
        let period = await tx.taxPeriod.findUnique({
          where: { organisationId_taxType_periodStart: key },
        });
        const status = period?.status ?? "OPEN";
        if (!(transition.from as readonly PeriodStatus[]).includes(status))
          throw new BusinessDocumentError(
            "The period status changed. Refresh before trying again.",
          );
        if (!period) {
          const range = await resolvePeriodRange(slug, tax, start);
          if (start > vatToday())
            throw new BusinessDocumentError("Prepare this period after it starts.");
          const periodEnd = utcWhtDate(range.end);
          const overlapping = await tx.taxPeriod.findFirst({
            where: {
              organisationId,
              taxType: tax,
              periodStart: { lte: periodEnd },
              periodEnd: { gte: key.periodStart },
            },
            select: { id: true },
          });
          if (overlapping)
            throw new BusinessDocumentError("This range overlaps an existing tax period.");
          period = await tx.taxPeriod.create({
            data: { ...key, periodEnd, label: `${tax} ${start}` },
          });
        }
        const saved = storedSnapshot.safeParse(period.computation);
        const history = saved.success ? saved.data.history : [];
        const current = saved.success ? saved.data.current : undefined;
        if ((intent === "review" || intent === "file") && whtIso(period.periodEnd) >= vatToday())
          throw new BusinessDocumentError("Review and filing are available after the period ends.");
        const range =
          intent === "review" || intent === "file"
            ? await resolvePeriodRange(slug, tax, start)
            : null;
        if (range && range.end !== whtIso(period.periodEnd))
          throw new BusinessDocumentError(
            "The saved date range and current schedule do not agree.",
          );
        let fresh = null;
        if (range) {
          try {
            fresh = snapshotSchema.parse(await buildPeriodSnapshot(slug, tax, start));
          } catch (error) {
            if (intent !== "file" || !(error instanceof BusinessDocumentError)) throw error;
          }
        }
        if (intent === "file" && (!current || JSON.stringify(current) !== JSON.stringify(fresh))) {
          await invalidateReviewedPeriods(tx, organisationId, actorUserId, { id: period.id });
          return {
            error: "Figures changed since review. Ask an Accountant to review the period again.",
          };
        }
        const changed = await tx.taxPeriod.updateMany({
          where: { organisationId, id: period.id, status },
          data: {
            status: transition.to,
            ...(intent === "review" && fresh
              ? {
                  computation: { current: fresh, history },
                  reviewedAt: now,
                  reviewedById: actorUserId,
                }
              : {}),
            ...(intent === "file" && detail.success
              ? { filedAt: now, filingRef: detail.data }
              : {}),
            ...(intent === "reopen"
              ? {
                  reviewedAt: null,
                  reviewedById: null,
                  filedAt: null,
                  filingRef: null,
                  computation: {
                    history:
                      current && period.filedAt && period.filingRef
                        ? [
                            ...history,
                            {
                              snapshot: current,
                              filedAt: period.filedAt.toISOString(),
                              filingRef: period.filingRef,
                            },
                          ]
                        : history,
                  },
                }
              : {}),
          },
        });
        if (changed.count !== 1)
          throw new BusinessDocumentError("The period status changed. Refresh and try again.");
        await writeAudit(tx, {
          organisationId,
          actorUserId,
          action: `period_${intent}`,
          entityType: "TaxPeriod",
          entityId: period.id,
          before: { status },
          after: {
            status: transition.to,
            ...(intent === "reopen" && detail.success ? { reason: detail.data } : {}),
          },
        });
        return { success: "Period status updated." };
      },
      { timeout: 15_000 },
    );
    revalidatePath(`/b/${slug}/tax`, "layout");
    revalidatePath(`/b/${slug}/payments`);
    revalidatePath(periodHref(slug, tax, start));
    return result;
  } catch (error) {
    if (error instanceof BusinessDocumentError) return { error: error.message };
    throw error;
  }
}
