import "server-only";
import { notFound } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";

export async function lockOrganisation(tx: Prisma.TransactionClient, organisationId: string) {
  await tx.$queryRaw`SELECT "id" FROM "Organisation" WHERE "id" = ${organisationId} FOR UPDATE`;
}

export async function lockForRoles(
  tx: Prisma.TransactionClient,
  organisationId: string,
  userId: string,
  roles: readonly Role[],
) {
  await lockOrganisation(tx, organisationId);
  const membership = await tx.membership.findFirst({
    where: { organisationId, userId, role: { in: [...roles] } },
    select: { id: true },
  });
  if (!membership) notFound();
}

export async function lockAsOwner(
  tx: Prisma.TransactionClient,
  organisationId: string,
  userId: string,
) {
  await lockForRoles(tx, organisationId, userId, ["OWNER"]);
}
