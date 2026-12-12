"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { DOCUMENT_WRITERS, partySchema, type SalesFormState } from "@/lib/business/sales";
import { requireMembership, requireUser } from "@/server/auth";
import { writeAudit } from "@/server/audit";
import { encryptIdentifier } from "./encryption";
import { readDocumentForm } from "./document-form";
import { lockForRoles } from "./organisation-lock";

export async function saveParty(orgSlug: string, form: FormData): Promise<SalesFormState> {
  const { organisationId, role } = await requireMembership(orgSlug, DOCUMENT_WRITERS);
  const { id: actorUserId } = await requireUser();
  const parsed = partySchema.safeParse(readDocumentForm(form));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      error:
        issue.path[0] === "tin" || issue.path[0] === "vatNumber"
          ? "Use 5–40 letters, numbers, spaces, slashes or hyphens for a tax identifier."
          : issue.message,
    };
  }
  const {
    id: existingId,
    email,
    tin,
    vatNumber,
    clearTin,
    clearVatNumber,
    ...fields
  } = parsed.data;
  if ((tin || vatNumber || clearTin || clearVatNumber) && role === "BOOKKEEPER") {
    return { error: "Only Owners and Accountants can change tax identifiers." };
  }
  const id = existingId ?? randomUUID();
  let identifiers;
  try {
    identifiers = {
      tin: clearTin
        ? null
        : tin
          ? encryptIdentifier(tin, `${organisationId}:party:${id}`, "tin")
          : undefined,
      vatNumber: clearVatNumber
        ? null
        : vatNumber
          ? encryptIdentifier(vatNumber, `${organisationId}:party:${id}`, "vatNumber")
          : undefined,
    };
  } catch {
    return {
      error:
        "Tax identifiers could not be encrypted. Check the server encryption key configuration.",
    };
  }
  const data = { ...fields, email: email || null, ...identifiers };
  const errors = await prisma.$transaction(async (tx) => {
    await lockForRoles(
      tx,
      organisationId,
      actorUserId,
      tin || vatNumber || clearTin || clearVatNumber ? ["OWNER", "ACCOUNTANT"] : DOCUMENT_WRITERS,
    );
    if (existingId) {
      const previous = await tx.party.findUnique({
        where: { organisationId_id: { organisationId, id } },
        select: { isCustomer: true, isSupplier: true, resident: true, isIndividual: true },
      });
      if (!previous) return "Contact unavailable.";
      await tx.party.update({
        where: { organisationId_id: { organisationId, id } },
        data,
        select: { id: true },
      });
      await writeAudit(tx, {
        organisationId,
        actorUserId,
        action: "update",
        entityType: "Party",
        entityId: id,
        before: previous,
        after: {
          isCustomer: fields.isCustomer,
          isSupplier: fields.isSupplier,
          resident: fields.resident,
          isIndividual: fields.isIndividual,
          taxIdentifiersChanged:
            identifiers.tin !== undefined || identifiers.vatNumber !== undefined,
        },
      });
    } else {
      await tx.party.create({ data: { id, organisationId, ...data }, select: { id: true } });
      await writeAudit(tx, {
        organisationId,
        actorUserId,
        action: "create",
        entityType: "Party",
        entityId: id,
      });
    }
    return null;
  });
  if (errors) return { error: errors };
  for (const page of ["customers", "suppliers", "sales", "audit"])
    revalidatePath(`/b/${orgSlug}/${page}`);
  return { success: true };
}
