import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";
import { BUSINESS_READ_ROLES } from "@/lib/business/cit";
import { periodStart, periodTax, snapshotSchema } from "@/lib/business/period-workflow";
import { prisma } from "@/lib/db";
import { requireMembership } from "@/server/auth";
import { loadVatSchedule } from "./vat";
import { loadSsclSchedule } from "./sscl";
import { loadCit } from "./cit-data";
import { loadWhtMonth, utcWhtDate } from "./wht-data";

export const storedSnapshot = z.object({
  current: snapshotSchema.optional(),
  history: z
    .array(z.object({ snapshot: snapshotSchema, filingRef: z.string(), filedAt: z.string() }))
    .default([]),
});

export async function getPeriodRecord(slug: string, type: unknown, start: unknown) {
  const { organisationId, role } = await requireMembership(slug, BUSINESS_READ_ROLES);
  const tax = periodTax.safeParse(type);
  const date = periodStart.safeParse(start);
  if (!tax.success || !date.success) notFound();
  const key = { organisationId, taxType: tax.data, periodStart: utcWhtDate(date.data) };
  const existing = await prisma.taxPeriod.findUnique({
    where: { organisationId_taxType_periodStart: key },
    select: {
      id: true,
      status: true,
      label: true,
      periodEnd: true,
      reviewedAt: true,
      filedAt: true,
      filingRef: true,
      computation: true,
    },
  });
  const parsed = storedSnapshot.safeParse(existing?.computation);
  return {
    key,
    start: date.data,
    tax: tax.data,
    role,
    existing,
    saved: parsed.success ? parsed.data : null,
  };
}

export async function resolvePeriodRange(
  slug: string,
  tax: z.infer<typeof periodTax>,
  start: string,
) {
  if (tax === "VAT") return (await loadVatSchedule(slug, start)).period;
  if (tax === "SSCL") return (await loadSsclSchedule(slug, start)).period;
  if (tax === "WHT") {
    const { period } = await loadWhtMonth(slug, start.slice(0, 7));
    if (period.start !== start) notFound();
    return period;
  }
  const { ya, entityType } = await loadCit(slug, start.slice(0, 4));
  if (ya.start !== start || entityType !== "COMPANY") notFound();
  return ya;
}
