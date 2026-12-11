import "server-only";
import { notFound } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";

export async function lockOrganisation(tx: Prisma.TransactionClient, organisationId: string) {
  await tx.$queryRaw`SELECT "id" FROM "Organisation" WHERE "id" = ${organisationId} FOR UPDATE`;
}

export async function lockAsOwner(
  tx: Prisma.TransactionClient,
  organisationId: string,
  userId: string,
) {
  await lockOrganisation(tx, organisationId);
  const owner = await tx.membership.findFirst({
    where: { organisationId, userId, role: "OWNER" },
    select: { id: true },
  });
  if (!owner) notFound();
}
