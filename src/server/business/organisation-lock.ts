import "server-only";
import { notFound } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import { activeOrganisation } from "@/lib/business/retention";
import type { Prisma } from "@/generated/prisma/client";

import { lockOrganisation } from "./organisation-row-lock";

export { lockOrganisation };

export async function lockForRoles(
  tx: Prisma.TransactionClient,
  organisationId: string,
  userId: string,
  roles: readonly Role[],
) {
  await lockOrganisation(tx, organisationId);
  const membership = await tx.membership.findFirst({
    where: { organisationId, userId, role: { in: [...roles] }, organisation: activeOrganisation() },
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
