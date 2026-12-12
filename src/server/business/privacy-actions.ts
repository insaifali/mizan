"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { archiveAt } from "@/lib/business/retention";
import { businessPrivacy } from "@/lib/business/workspaces";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/server/audit";
import { requireMembership, requireUser } from "@/server/auth";
import { lockAsOwner } from "./organisation-lock";

type PrivacyState = { message?: string; error?: string };

export async function changeDeletionRequest(
  slug: string,
  intent: "request" | "cancel",
  _previous: PrivacyState,
  form: FormData,
): Promise<PrivacyState> {
  const { organisationId } = await requireMembership(slug, ["OWNER"]);
  const { id: actorUserId } = await requireUser();
  if (!z.enum(["request", "cancel"]).safeParse(intent).success)
    return { error: "Choose a valid action." };
  const confirmation = z.string().trim().max(160).safeParse(form.get("confirmation"));
  const result = await prisma.$transaction(async (tx) => {
    await lockAsOwner(tx, organisationId, actorUserId);
    const org = await tx.organisation.findUniqueOrThrow({
      where: { id: organisationId },
      select: { legalName: true, deletionRequestedAt: true },
    });
    if (intent === "request" && (!confirmation.success || confirmation.data !== org.legalName))
      return { error: "Enter the company name exactly as shown." };
    if (intent === "request" && org.deletionRequestedAt)
      return { message: "Deletion is already scheduled." };
    if (intent === "cancel" && !org.deletionRequestedAt)
      return { message: "There is no deletion request to cancel." };

    const now = new Date();
    if (org.deletionRequestedAt && archiveAt(org.deletionRequestedAt) <= now)
      return { error: "The seven-day grace period has ended." };
    await tx.organisation.update({
      where: { id: organisationId },
      data: { deletionRequestedAt: intent === "request" ? now : null },
    });
    await writeAudit(tx, {
      organisationId,
      actorUserId,
      entityType: "Organisation",
      entityId: organisationId,
      action:
        intent === "request" ? "request_organisation_deletion" : "cancel_organisation_deletion",
    });
    return {
      message:
        intent === "request"
          ? "Deletion requested. You can cancel within seven days."
          : "Deletion request cancelled.",
    };
  });
  revalidatePath(businessPrivacy(slug));
  return result;
}
