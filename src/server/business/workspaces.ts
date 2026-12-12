"use server";

import { businessPrivacy } from "@/lib/business/workspaces";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import {
  businessDashboard,
  businessWorkspaceSchema,
  PERSONAL_WORKSPACE,
} from "@/lib/business/workspaces";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/server/audit";
import { getWorkspaceMemberships, requireMembership, requireUser } from "@/server/auth";

type FormState = { error?: string; values?: Record<string, string> };

export async function createBusinessWorkspace(
  _state: FormState,
  form: FormData,
): Promise<FormState> {
  const user = await requireUser();
  const values = {
    legalName: String(form.get("legalName") ?? "").slice(0, 161),
    entityType: String(form.get("entityType") ?? "").slice(0, 30),
    citSectorCode: String(form.get("citSectorCode") ?? "").slice(0, 30),
    vatFrequency: String(form.get("vatFrequency") ?? "").slice(0, 30),
    vatRegistered: form.has("vatRegistered") ? "true" : "",
    ssclRegistered: form.has("ssclRegistered") ? "true" : "",
  };
  const parsed = businessWorkspaceSchema.safeParse({
    ...values,
    vatFrequency: values.vatFrequency || undefined,
    vatRegistered: values.vatRegistered === "true",
    ssclRegistered: values.ssclRegistered === "true",
    intent: form.get("intent"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message, values };

  const { intent, ...fields } = parsed.data;
  if (user.onboardingComplete !== (intent === "add")) redirect("/start");

  const prefix = fields.legalName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 40)
    .replace(/^-+|-+$/g, "");
  const slug = `${prefix || "business"}-${randomUUID()}`;

  const created = await prisma.$transaction(async (tx) => {
    // Claim first-run setup before writing its organisation, even on simultaneous submissions.
    const setup = await tx.user.updateMany({
      where: { id: user.id, onboardingComplete: intent === "add" },
      data: { onboardingComplete: true },
    });
    if (setup.count !== 1) return false;

    const organisation = await tx.organisation.create({
      data: {
        ...fields,
        slug,
        vatFrequency: fields.vatRegistered ? fields.vatFrequency : null,
        memberships: { create: { userId: user.id, role: "OWNER" } },
      },
      select: { id: true },
    });
    await writeAudit(tx, {
      organisationId: organisation.id,
      actorUserId: user.id,
      action: "create",
      entityType: "Organisation",
      entityId: organisation.id,
    });
    await tx.user.update({
      where: { id: user.id },
      data: { defaultWorkspace: organisation.id },
    });
    return true;
  });
  redirect(created ? businessDashboard(slug) : "/start");
}

export async function enablePersonalWorkspace(form: FormData) {
  const user = await requireUser();
  const intent = form.get("intent");
  if (intent !== (user.onboardingComplete ? "add" : "initial")) redirect("/start");

  const updated = await prisma.user.updateMany({
    where: { id: user.id, onboardingComplete: user.onboardingComplete, hasPersonal: false },
    data: { onboardingComplete: true, hasPersonal: true, defaultWorkspace: PERSONAL_WORKSPACE },
  });
  redirect(updated.count === 1 ? "/dashboard" : "/start");
}

export async function switchWorkspace(orgSlug: string | null) {
  const user = await requireUser();
  if (!user.onboardingComplete) redirect("/onboarding");

  if (orgSlug === null) {
    if (!user.hasPersonal) redirect("/start");
    await prisma.user.update({
      where: { id: user.id },
      data: { defaultWorkspace: PERSONAL_WORKSPACE },
    });
    redirect("/dashboard");
  }

  const memberships = await getWorkspaceMemberships();
  const membership = memberships.find(({ organisation }) => organisation.slug === orgSlug);
  if (membership?.archived) redirect(businessPrivacy(membership.organisation.slug));
  const { organisationId, organisation } = await requireMembership(orgSlug);
  await prisma.user.update({ where: { id: user.id }, data: { defaultWorkspace: organisationId } });
  redirect(businessDashboard(organisation.slug));
}
