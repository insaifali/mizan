"use server";

import { createHash, randomBytes } from "node:crypto";
import { currentUser } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import {
  inviteEmail,
  inviteToken,
  memberId,
  roleSchema,
  type BusinessFormState,
} from "@/lib/business/team";
import { businessDashboard, organisationSlug } from "@/lib/business/workspaces";
import { requireMembership, requireUser } from "@/server/auth";
import { writeAudit } from "@/server/audit";
import { deliverInvitation, inviteLink } from "./invite-delivery";
import { activeOrganisation } from "@/lib/business/retention";
import { lockAsOwner, lockOrganisation } from "./organisation-lock";

const DAY = 86_400_000;
const invalidInvite = "This invitation is unavailable or does not match your verified email.";
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

function refreshTeam(slug: string) {
  revalidatePath(`/b/${slug}/settings/members`);
  revalidatePath(`/b/${slug}/audit`);
}

export async function inviteBusinessMember(
  orgSlug: string,
  form: FormData,
): Promise<BusinessFormState> {
  const { organisationId } = await requireMembership(orgSlug, ["OWNER"]);
  const { id: actorUserId } = await requireUser();
  const email = inviteEmail.safeParse(form.get("email"));
  const role = roleSchema.safeParse(form.get("role"));
  if (!email.success || !role.success)
    return { error: "Enter a valid email address and choose a role." };

  const token = randomBytes(32).toString("base64url");
  const link = inviteLink(orgSlug, token);
  if (!link)
    return { error: "Set the app URL to an HTTPS URL or localhost before inviting a member." };

  const result = await prisma.$transaction(async (tx) => {
    await lockAsOwner(tx, organisationId, actorUserId);
    const now = new Date();
    const recent = await tx.auditLog.count({
      where: {
        organisationId,
        action: "invite",
        entityType: "Invitation",
        createdAt: { gte: new Date(now.getTime() - DAY / 24) },
      },
    });
    if (recent >= 20) return "Too many invitations in the past hour. Try again later.";
    const existing = await tx.invitation.findFirst({
      where: { organisationId, email: email.data, acceptedAt: null, expiresAt: { gt: now } },
      select: { id: true },
    });
    if (existing)
      return "An active invitation already exists for this address. Revoke it before creating another.";
    const invite = await tx.invitation.create({
      data: {
        organisationId,
        email: email.data,
        tokenHash: hashToken(token),
        role: role.data,
        expiresAt: new Date(now.getTime() + 7 * DAY),
      },
      select: { id: true },
    });
    await writeAudit(tx, {
      organisationId,
      actorUserId,
      action: "invite",
      entityType: "Invitation",
      entityId: invite.id,
      after: { role: role.data },
    });
    const sender = await tx.organisation.findUniqueOrThrow({
      where: { id: organisationId },
      select: { smtpSettings: true },
    });
    return { sender };
  });
  if (typeof result === "string") return { error: result };

  refreshTeam(orgSlug);
  const delivery = await deliverInvitation(
    email.data,
    link,
    organisationId,
    result.sender.smtpSettings,
  );
  return {
    success:
      delivery === "sent"
        ? "Invitation emailed. You can also copy the link below."
        : delivery === "unconfigured"
          ? "Invitation created. Copy the link below to share it."
          : "Invitation created, but email delivery failed. Check Company email in Settings and use the copyable link.",
    inviteLink: link,
  };
}

// Invite recipients have no membership yet. The scoped, unspent token grants access only
// to this invitation's display details. Acceptance still requires Clerk email verification.
export async function inspectBusinessInvitation(orgSlug: string, form: FormData) {
  const token = inviteToken.safeParse(form.get("token"));
  if (!token.success || !organisationSlug.safeParse(orgSlug).success) return null;
  const org = await prisma.organisation.findUnique({
    where: { slug: orgSlug, ...activeOrganisation() },
    select: { id: true, legalName: true },
  });
  if (!org) return null;
  const invite = await prisma.invitation.findFirst({
    where: {
      organisationId: org.id,
      tokenHash: hashToken(token.data),
      acceptedAt: null,
      expiresAt: { gt: new Date() },
    },
    select: { email: true },
  });
  return invite ? { email: invite.email, business: org.legalName } : null;
}

export async function acceptBusinessInvitation(
  orgSlug: string,
  _previous: BusinessFormState,
  form: FormData,
): Promise<BusinessFormState> {
  const token = inviteToken.safeParse(form.get("token"));
  if (!token.success || !organisationSlug.safeParse(orgSlug).success)
    return { error: invalidInvite };
  const user = await requireUser();
  const clerk = await currentUser();
  if (clerk?.id !== user.clerkId) return { error: invalidInvite };
  const emails = clerk.emailAddresses
    .filter((entry) => entry.verification?.status === "verified")
    .map(({ emailAddress }) => emailAddress.trim().toLowerCase());
  if (emails.length === 0) return { error: invalidInvite };

  // Acceptance bootstraps membership using the verified email and scoped token.
  const accepted = await prisma.$transaction(async (tx) => {
    const org = await tx.organisation.findUnique({
      where: { slug: orgSlug, ...activeOrganisation() },
      select: { id: true },
    });
    if (!org) return false;
    const organisationId = org.id;
    await lockOrganisation(tx, organisationId);
    if (
      !(await tx.organisation.findFirst({
        where: { id: organisationId, ...activeOrganisation() },
        select: { id: true },
      }))
    )
      return false;
    const now = new Date();
    const active = {
      organisationId,
      tokenHash: hashToken(token.data),
      acceptedAt: null,
      expiresAt: { gt: now },
      email: { in: emails },
    };
    const invite = await tx.invitation.findFirst({
      where: active,
      select: { id: true, role: true },
    });
    if (!invite) return false;
    const claimed = await tx.invitation.updateMany({
      where: { ...active, id: invite.id },
      data: { acceptedAt: now },
    });
    if (!claimed.count) return false;

    // An old invitation cannot overwrite an existing member's role.
    const membership = await tx.membership.upsert({
      where: { organisationId_userId: { organisationId, userId: user.id } },
      create: { organisationId, userId: user.id, role: invite.role },
      update: {},
      select: { role: true },
    });
    await tx.user.update({
      where: { id: user.id },
      data: { onboardingComplete: true, defaultWorkspace: organisationId },
      select: { id: true },
    });
    await writeAudit(tx, {
      organisationId,
      actorUserId: user.id,
      action: "accept",
      entityType: "Invitation",
      entityId: invite.id,
      after: { role: membership.role },
    });
    return true;
  });
  if (!accepted) return { error: invalidInvite };
  refreshTeam(orgSlug);
  revalidatePath(`/b/${orgSlug}`, "layout");
  return { destination: businessDashboard(orgSlug) };
}

export async function revokeBusinessInvitation(
  orgSlug: string,
  _previous: BusinessFormState,
  form: FormData,
): Promise<BusinessFormState> {
  const { organisationId } = await requireMembership(orgSlug, ["OWNER"]);
  const { id: actorUserId } = await requireUser();
  const id = memberId.safeParse(form.get("inviteId"));
  if (!id.success) return { error: "Invitation unavailable." };

  const revoked = await prisma.$transaction(async (tx) => {
    await lockAsOwner(tx, organisationId, actorUserId);
    const updated = await tx.invitation.updateMany({
      where: { organisationId, id: id.data, acceptedAt: null, expiresAt: { gt: new Date() } },
      data: { expiresAt: new Date() },
    });
    if (!updated.count) return false;
    await writeAudit(tx, {
      organisationId,
      actorUserId,
      action: "revoke",
      entityType: "Invitation",
      entityId: id.data,
    });
    return true;
  });
  if (!revoked) return { error: "Invitation unavailable." };
  refreshTeam(orgSlug);
  return { success: "Invitation revoked." };
}

export async function updateBusinessMember(
  orgSlug: string,
  _previous: BusinessFormState,
  form: FormData,
): Promise<BusinessFormState> {
  const { organisationId } = await requireMembership(orgSlug, ["OWNER"]);
  const { id: actorUserId } = await requireUser();
  const id = memberId.safeParse(form.get("memberId"));
  const remove = form.get("intent") === "remove";
  const role = roleSchema.safeParse(form.get("role"));
  if (!id.success || (!remove && (form.get("intent") !== "role" || !role.success)))
    return { error: "Choose a valid member and role." };

  const result = await prisma.$transaction(async (tx) => {
    await lockAsOwner(tx, organisationId, actorUserId);
    const where = { organisationId, id: id.data };
    const member = await tx.membership.findFirst({ where, select: { role: true, userId: true } });
    if (!member) return { error: "Member unavailable." };
    if (!remove && member.role === role.data) return { success: "The role is already set." };
    if (member.role === "OWNER") {
      const owners = await tx.membership.count({ where: { organisationId, role: "OWNER" } });
      if (owners <= 1)
        return { error: "Assign another owner before changing or removing the last owner." };
    }
    if (remove) {
      await tx.membership.deleteMany({ where });
    } else {
      await tx.membership.updateMany({ where, data: { role: role.data! } });
    }
    await writeAudit(tx, {
      organisationId,
      actorUserId,
      action: remove ? "remove_member" : "role_change",
      entityType: "Membership",
      entityId: id.data,
      before: { role: member.role },
      after: remove ? undefined : { role: role.data! },
    });
    return {
      success: remove ? "Member removed." : "Member role updated.",
      removedSelf: remove && member.userId === actorUserId,
    };
  });
  if (result.success) {
    refreshTeam(orgSlug);
    revalidatePath(`/b/${orgSlug}`, "layout");
  }
  if (result.removedSelf) redirect("/start");
  return result;
}
