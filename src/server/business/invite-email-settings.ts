"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { smtpSettings, savedSmtpSettings } from "@/lib/business/smtp";
import type { BusinessFormState } from "@/lib/business/team";
import { requireMembership, requireUser } from "@/server/auth";
import { writeAudit } from "@/server/audit";
import { encryptIdentifier } from "./encryption";
import { lockAsOwner } from "./organisation-lock";

export async function saveInviteEmailSettings(
  slug: string,
  _state: BusinessFormState,
  form: FormData,
): Promise<BusinessFormState> {
  const { organisationId } = await requireMembership(slug, ["OWNER"]);
  const { id: actorUserId } = await requireUser();
  const login = String(form.get("username") ?? "").trim();
  const provider =
    form.get("provider") === "google" ||
    /@(gmail|googlemail)\.com$/i.test(login) ||
    String(form.get("host")).trim().toLowerCase() === "smtp.gmail.com"
      ? "google"
      : form.get("provider");
  const fields = smtpSettings.safeParse({
    provider,
    host: provider === "google" ? "smtp.gmail.com" : String(form.get("host") ?? "").trim(),
    port: provider === "google" ? "465" : form.get("port"),
    username: login,
    from: String(form.get("from") ?? "").trim() || login,
  });
  if (!fields.success)
    return { error: "Check the outgoing SMTP server, port, login and sender email address." };
  const password = form.get("password");
  if (typeof password !== "string" || password.length > 1024 || /[\r\n\0]/.test(password))
    return { error: "Enter a valid SMTP password." };
  const secret = provider === "google" ? password.replaceAll(" ", "") : password;
  if (provider === "google" && secret && !/^[a-z0-9]{16}$/i.test(secret))
    return { error: "Enter your 16-character Google app password." };

  const result = await prisma.$transaction(async (tx) => {
    await lockAsOwner(tx, organisationId, actorUserId);
    const row = await tx.organisation.findUniqueOrThrow({
      where: { id: organisationId },
      select: { smtpSettings: true },
    });
    const old = savedSmtpSettings.safeParse(row.smtpSettings);
    if (
      !secret &&
      (!old.success ||
        old.data.provider !== provider ||
        old.data.host !== fields.data.host ||
        old.data.port !== fields.data.port ||
        old.data.username !== fields.data.username)
    )
      return { error: "Enter the password when setting up or changing the SMTP connection." };

    let encryptedPassword: string;
    try {
      encryptedPassword = secret
        ? encryptIdentifier(secret, organisationId, "smtpPassword")
        : old.data!.encryptedPassword;
    } catch {
      return { error: "The server needs a business encryption key to save the SMTP password." };
    }
    await tx.organisation.update({
      where: { id: organisationId },
      data: { smtpSettings: { ...fields.data, encryptedPassword } },
      select: { id: true },
    });
    await writeAudit(tx, {
      organisationId,
      actorUserId,
      action: "update_invite_email",
      entityType: "Organisation",
      entityId: organisationId,
      after: { passwordReplaced: Boolean(secret) },
    });
    return { success: "Company email settings saved." };
  });
  revalidatePath(`/b/${slug}/settings`);
  return result;
}
