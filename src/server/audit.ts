import "server-only";
import type { Prisma } from "@/generated/prisma/client";

export async function writeAudit(
  tx: Prisma.TransactionClient,
  event: {
    organisationId: string;
    actorUserId: string;
    action: string;
    entityType: string;
    entityId: string;
    before?: Prisma.InputJsonObject;
    after?: Prisma.InputJsonObject;
  },
) {
  await tx.auditLog.create({ data: event, select: { id: true } });
}
