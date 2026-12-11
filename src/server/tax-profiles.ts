"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { dateAtUtcMidnight } from "@/lib/entries";
import { BLANK_TAX_PROFILE_ID, TAX_PROFILES_PATH } from "@/lib/tax-profiles";
import { taxProfileSchema } from "@/lib/validation";
import { getCurrentUser } from "./user";

const profileIdSchema = z.string().min(1).max(64);
const unavailable = { ok: false, message: "That tax profile is no longer available." } as const;

export async function saveTaxProfile(input: unknown, profileId?: unknown) {
  const user = await getCurrentUser();
  const parsed = taxProfileSchema.safeParse(input);
  const id = profileIdSchema.optional().safeParse(profileId);
  if (!id.success) return unavailable;
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message } as const;

  const { brackets, validFrom, validTo, sourceUrl, sourceNote, ...fields } = parsed.data;
  const data = {
    ...fields,
    validFrom: dateAtUtcMidnight(validFrom),
    validTo: validTo ? dateAtUtcMidnight(validTo) : null,
    sourceUrl: sourceUrl ?? null,
    sourceNote: sourceNote || null,
  };
  const bands = brackets.map((bracket, index) => ({ ...bracket, order: index + 1 }));

  const existingId = id.data;
  const savedId = await prisma.$transaction(async (tx) => {
    if (!existingId) {
      const profile = await tx.taxProfile.create({
        data: { ...data, status: "CUSTOM", ownerId: user.id, brackets: { create: bands } },
        select: { id: true },
      });
      return profile.id;
    }

    const updated = await tx.taxProfile.updateMany({
      where: { id: existingId, ownerId: user.id },
      data,
    });
    if (updated.count === 0) return null;
    await tx.taxBracket.deleteMany({
      where: { profileId: existingId, profile: { ownerId: user.id } },
    });
    await tx.taxBracket.createMany({
      data: bands.map((band) => ({ ...band, profileId: existingId })),
    });
    return existingId;
  });

  if (!savedId) return unavailable;
  revalidatePath(TAX_PROFILES_PATH);
  revalidatePath("/dashboard");
  revalidatePath(`${TAX_PROFILES_PATH}/${savedId}`);
  return { ok: true, id: savedId } as const;
}

export async function activateTaxProfile(input: unknown) {
  const user = await getCurrentUser();
  const id = profileIdSchema.safeParse(input);
  if (!id.success || id.data === BLANK_TAX_PROFILE_ID) return unavailable;

  const selected = await prisma.$transaction(async (tx) => {
    const profile = await tx.taxProfile.findFirst({
      where: { id: id.data, OR: [{ ownerId: null }, { ownerId: user.id }] },
      select: { id: true },
    });
    if (!profile) return false;
    await tx.user.update({ where: { id: user.id }, data: { taxProfileId: profile.id } });
    return true;
  });

  if (!selected) return unavailable;
  revalidatePath(TAX_PROFILES_PATH);
  revalidatePath("/dashboard");
  return { ok: true } as const;
}

export async function deleteTaxProfile(input: unknown) {
  const user = await getCurrentUser();
  const id = profileIdSchema.safeParse(input);
  if (!id.success) return unavailable;

  const result = await prisma.taxProfile.deleteMany({ where: { id: id.data, ownerId: user.id } });
  if (!result.count) return unavailable;
  revalidatePath(TAX_PROFILES_PATH);
  revalidatePath("/dashboard");
  return { ok: true } as const;
}
