import "server-only";
import type { Prisma, TaxType } from "@/generated/prisma/client";
import { writeAudit } from "@/server/audit";

export class BusinessDocumentError extends Error {}

export async function invalidateReviewedPeriods(
  tx: Prisma.TransactionClient,
  organisationId: string,
  actorUserId: string,
  where: Prisma.TaxPeriodWhereInput,
) {
  const reviewed = await tx.taxPeriod.findMany({
    where: { ...where, organisationId, status: "REVIEWED" },
    select: { id: true },
  });
  for (const { id } of reviewed) {
    await tx.taxPeriod.updateMany({
      where: { id, organisationId, status: "REVIEWED" },
      data: { status: "IN_REVIEW", reviewedAt: null, reviewedById: null },
    });
    await writeAudit(tx, {
      organisationId,
      actorUserId,
      entityId: id,
      entityType: "TaxPeriod",
      action: "period_figures_changed",
      before: { status: "REVIEWED" },
      after: { status: "IN_REVIEW" },
    });
  }
}

export async function assertOpenPeriods(
  tx: Prisma.TransactionClient,
  organisationId: string,
  dates: Date[],
  taxTypes: TaxType[],
  actorUserId: string,
  affectsFigures = true,
) {
  if (!dates.length) return;
  const scope = {
    organisationId,
    taxType: { in: taxTypes },
    OR: dates.map((date) => ({ periodStart: { lte: date }, periodEnd: { gte: date } })),
  };
  const closed = await tx.taxPeriod.findFirst({
    where: { ...scope, status: { in: ["FILED", "LOCKED"] } },
    select: { id: true },
  });
  if (closed)
    throw new BusinessDocumentError(
      "A tax period for this document is no longer open because it was filed or locked.",
    );
  if (affectsFigures) await invalidateReviewedPeriods(tx, organisationId, actorUserId, scope);
}
