import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import type { TaxProfileRecord } from "@/lib/tax-profiles";
import { getCurrentUser } from "./user";

const selectProfile = {
  id: true,
  ownerId: true,
  status: true,
  name: true,
  countryCode: true,
  currency: true,
  yearStartMonth: true,
  yearStartDay: true,
  personalRelief: true,
  validFrom: true,
  validTo: true,
  sourceUrl: true,
  sourceNote: true,
  brackets: { orderBy: { order: "asc" }, select: { width: true, rate: true } },
} satisfies Prisma.TaxProfileSelect;

function serialize({
  ownerId,
  personalRelief,
  brackets,
  validFrom,
  validTo,
  ...profile
}: Prisma.TaxProfileGetPayload<{ select: typeof selectProfile }>): TaxProfileRecord {
  return {
    ...profile,
    isPreset: ownerId === null,
    personalRelief: personalRelief.toFixed(2),
    validFrom: validFrom.toISOString().slice(0, 10),
    validTo: validTo?.toISOString().slice(0, 10) ?? null,
    brackets: brackets.map(({ width, rate }) => ({
      width: width?.toFixed(2) ?? null,
      rate: rate.toFixed(4),
    })),
  };
}

export async function listTaxProfiles() {
  const user = await getCurrentUser();
  const profiles = await prisma.taxProfile.findMany({
    where: { OR: [{ ownerId: null }, { ownerId: user.id }] },
    orderBy: [{ validFrom: "desc" }, { name: "asc" }, { id: "asc" }],
    select: selectProfile,
  });
  return profiles.map(serialize);
}

export async function getTaxProfile(id: string) {
  const user = await getCurrentUser();
  const profile = await prisma.taxProfile.findFirst({
    where: { id, OR: [{ ownerId: null }, { ownerId: user.id }] },
    select: selectProfile,
  });
  return profile ? serialize(profile) : null;
}
