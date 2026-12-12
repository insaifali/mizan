import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import { organisationSlug } from "@/lib/business/workspaces";
import { prisma } from "@/lib/db";
import { activeOrganisation, archivedBy } from "@/lib/business/retention";
import { requireUser } from "./user";

export { requireUser };

export const getWorkspaceMemberships = cache(async () => {
  const user = await requireUser();
  const cutoff = archivedBy(new Date());
  const memberships = await prisma.membership.findMany({
    where: {
      userId: user.id,
      OR: [
        { organisation: activeOrganisation() },
        { role: "OWNER", organisation: { purgeStartedAt: null } },
      ],
    },
    orderBy: [{ organisation: { legalName: "asc" } }, { organisationId: "asc" }],
    select: {
      organisationId: true,
      organisation: { select: { slug: true, legalName: true, deletionRequestedAt: true } },
    },
  });
  return memberships.map(
    ({ organisationId, organisation: { deletionRequestedAt, ...organisation } }) => ({
      organisationId,
      organisation,
      archived: Boolean(deletionRequestedAt && deletionRequestedAt <= cutoff),
    }),
  );
});

const findMembership = cache(async (orgSlug: string, allowArchived: boolean) => {
  const user = await requireUser();
  if (!user.onboardingComplete || !organisationSlug.safeParse(orgSlug).success) notFound();

  // The membership lookup resolves the tenant and the user's access in one query.
  const membership = await prisma.membership.findFirst({
    where: {
      userId: user.id,
      organisation: { slug: orgSlug, ...(allowArchived ? {} : activeOrganisation()) },
    },
    select: {
      organisationId: true,
      role: true,
      organisation: { select: { slug: true, legalName: true, countryCode: true } },
    },
  });
  if (!membership) notFound();
  return membership;
});

export async function requireMembership(
  orgSlug: string,
  allowedRoles?: readonly Role[],
  options?: { allowArchived: true },
) {
  const membership = await findMembership(orgSlug, options?.allowArchived ?? false);
  if (options?.allowArchived && membership.role !== "OWNER") notFound();
  if (allowedRoles && !allowedRoles.includes(membership.role)) notFound();
  return membership;
}
