import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import { organisationSlug } from "@/lib/business/workspaces";
import { prisma } from "@/lib/db";
import { requireUser } from "./user";

export { requireUser };

export const getWorkspaceMemberships = cache(async () => {
  const user = await requireUser();
  return prisma.membership.findMany({
    where: { userId: user.id },
    orderBy: [{ organisation: { legalName: "asc" } }, { organisationId: "asc" }],
    select: { organisationId: true, organisation: { select: { slug: true, legalName: true } } },
  });
});

const findMembership = cache(async (orgSlug: string) => {
  const user = await requireUser();
  if (!user.onboardingComplete || !organisationSlug.safeParse(orgSlug).success) notFound();

  // The membership lookup resolves the tenant and the user's access in one query.
  const membership = await prisma.membership.findFirst({
    where: { userId: user.id, organisation: { slug: orgSlug } },
    select: {
      organisationId: true,
      role: true,
      organisation: { select: { slug: true, legalName: true, countryCode: true } },
    },
  });
  if (!membership) notFound();
  return membership;
});

export async function requireMembership(orgSlug: string, allowedRoles?: readonly Role[]) {
  const membership = await findMembership(orgSlug);
  if (allowedRoles && !allowedRoles.includes(membership.role)) notFound();
  return membership;
}
