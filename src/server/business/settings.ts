"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import type { BusinessFormState } from "@/lib/business/team";
import { requireMembership, requireUser } from "@/server/auth";
import { writeAudit } from "@/server/audit";
import { decryptIdentifier, encryptIdentifier } from "./encryption";
import { lockAsOwner, lockOrganisation } from "./organisation-lock";

const identifier = z
  .string()
  .trim()
  .max(40)
  .regex(/^[A-Za-z0-9][A-Za-z0-9 /-]{4,39}$/)
  .or(z.literal(""));
const settingsSchema = z
  .object({
    legalName: z.string().trim().min(2, "Enter the legal business name.").max(160),
    citSectorCode: z.enum(["STANDARD", "LIQUOR_TOBACCO_GAMING", "OTHER"]),
    vatRegistered: z.boolean(),
    vatFrequency: z.enum(["MONTHLY", "QUARTERLY"]).or(z.literal("")),
    ssclRegistered: z.boolean(),
    tin: identifier,
    vatNumber: identifier,
    clearTin: z.boolean(),
    clearVatNumber: z.boolean(),
  })
  .refine((row) => !row.vatRegistered || row.vatFrequency !== "", "Choose a VAT filing frequency.")
  .refine(
    (row) => !(row.clearTin && row.tin) && !(row.clearVatNumber && row.vatNumber),
    "Choose either to replace or remove an identifier.",
  );

export async function saveOrganisationSettings(
  orgSlug: string,
  _previous: BusinessFormState,
  form: FormData,
): Promise<BusinessFormState> {
  const { organisationId } = await requireMembership(orgSlug, ["OWNER"]);
  const user = await requireUser();
  const fields = {
    legalName: form.get("legalName"),
    citSectorCode: form.get("citSectorCode"),
    vatRegistered: form.has("vatRegistered"),
    vatFrequency: form.get("vatFrequency") ?? "",
    ssclRegistered: form.has("ssclRegistered"),
    tin: form.get("tin") ?? "",
    vatNumber: form.get("vatNumber") ?? "",
    clearTin: form.has("clearTin"),
    clearVatNumber: form.has("clearVatNumber"),
  };
  const parsed = settingsSchema.safeParse(fields);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      error:
        issue.path[0] === "tin" || issue.path[0] === "vatNumber"
          ? "Enter a TIN or VAT number of 5–40 characters using letters, numbers, spaces, slashes or hyphens."
          : issue.message,
    };
  }
  const { tin, vatNumber, clearTin, clearVatNumber, vatFrequency, ...profile } = parsed.data;
  const next = {
    ...profile,
    vatFrequency: profile.vatRegistered && vatFrequency ? vatFrequency : null,
  };

  const result = await prisma.$transaction(async (tx) => {
    await lockAsOwner(tx, organisationId, user.id);
    const current = await tx.organisation.findUniqueOrThrow({
      where: { id: organisationId },
      select: {
        legalName: true,
        citSectorCode: true,
        vatRegistered: true,
        vatFrequency: true,
        ssclRegistered: true,
        tin: true,
        vatNumber: true,
      },
    });
    const encrypted = (field: "tin" | "vatNumber", value: string, clear: boolean) => {
      if (clear) return null;
      if (value) return encryptIdentifier(value, organisationId, field);
      if (current[field] && process.env.BUSINESS_ENCRYPTION_PREVIOUS_KEY) {
        return encryptIdentifier(
          decryptIdentifier(current[field], organisationId, field),
          organisationId,
          field,
        );
      }
      return undefined;
    };
    let identifiers;
    try {
      identifiers = {
        tin: encrypted("tin", tin, clearTin),
        vatNumber: encrypted("vatNumber", vatNumber, clearVatNumber),
      };
    } catch {
      return {
        error:
          "Could not encrypt the identifiers. Check the server’s business encryption key configuration.",
      };
    }
    const {
      tin: oldTin,
      vatNumber: oldVat,
      citSectorCode,
      vatRegistered,
      vatFrequency: previousFrequency,
      ssclRegistered,
    } = current;
    await tx.organisation.update({
      where: { id: organisationId },
      data: { ...next, ...identifiers },
      select: { id: true },
    });
    await writeAudit(tx, {
      organisationId,
      actorUserId: user.id,
      action: "update",
      entityType: "Organisation",
      entityId: organisationId,
      before: {
        citSectorCode,
        vatRegistered,
        vatFrequency: previousFrequency,
        ssclRegistered,
        tinOnFile: Boolean(oldTin),
        vatNumberOnFile: Boolean(oldVat),
      },
      after: {
        citSectorCode: next.citSectorCode,
        vatRegistered: next.vatRegistered,
        vatFrequency: next.vatFrequency,
        ssclRegistered: next.ssclRegistered,
        nameChanged: current.legalName !== next.legalName,
        tinChanged: identifiers.tin !== undefined,
        vatNumberChanged: identifiers.vatNumber !== undefined,
      },
    });
    return { success: "Organisation settings saved." };
  });
  if (result.success) revalidatePath(`/b/${orgSlug}`, "layout");
  return result;
}

export async function revealOrganisationIdentifiers(orgSlug: string) {
  const roles = ["OWNER", "ACCOUNTANT"] as const;
  const { organisationId } = await requireMembership(orgSlug, roles);
  const { id: userId } = await requireUser();
  return prisma.$transaction(async (tx) => {
    await lockOrganisation(tx, organisationId);
    const member = await tx.membership.findFirst({
      where: { organisationId, userId, role: { in: [...roles] } },
      select: { id: true },
    });
    if (!member) notFound();
    const row = await tx.organisation.findUniqueOrThrow({
      where: { id: organisationId },
      select: { tin: true, vatNumber: true },
    });
    try {
      return {
        tin: row.tin ? decryptIdentifier(row.tin, organisationId, "tin") : null,
        vatNumber: row.vatNumber
          ? decryptIdentifier(row.vatNumber, organisationId, "vatNumber")
          : null,
      };
    } catch {
      return {
        error:
          "Could not reveal identifiers. Check the server’s business encryption key configuration.",
      };
    }
  });
}
