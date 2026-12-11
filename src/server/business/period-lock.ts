import "server-only";
import type { Prisma, TaxType } from "@/generated/prisma/client";

export class BusinessDocumentError extends Error {}

export async function assertOpenPeriods(
  tx: Prisma.TransactionClient,
  organisationId: string,
  dates: Date[],
  taxTypes: TaxType[],
) {
  const closed = await tx.taxPeriod.findFirst({
    where: {
      organisationId,
      taxType: { in: taxTypes },
      status: { not: "OPEN" },
      OR: dates.map((date) => ({ periodStart: { lte: date }, periodEnd: { gte: date } })),
    },
    select: { id: true },
  });
  if (closed) throw new BusinessDocumentError("A tax period for this document is no longer open.");
}
