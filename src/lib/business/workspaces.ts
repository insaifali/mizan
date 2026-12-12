import { z } from "zod";

export const PERSONAL_WORKSPACE = "PERSONAL";
export const organisationSlug = z
  .string()
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const entityTypes = {
  COMPANY: "Company",
  PARTNERSHIP: "Partnership",
  SOLE_PROPRIETOR: "Sole proprietor",
} as const;
export const sectors = {
  STANDARD: "General business",
  LIQUOR_TOBACCO_GAMING: "Liquor, tobacco, betting or gaming",
  OTHER: "Other or unsure",
} as const;
export const vatFrequencies = { MONTHLY: "Monthly", QUARTERLY: "Quarterly" } as const;

export const businessWorkspaceSchema = z
  .object({
    legalName: z.string().trim().min(2, "Enter the legal business name.").max(160),
    entityType: z.enum(["COMPANY", "PARTNERSHIP", "SOLE_PROPRIETOR"]),
    citSectorCode: z.enum(["STANDARD", "LIQUOR_TOBACCO_GAMING", "OTHER"]),
    vatRegistered: z.boolean(),
    vatFrequency: z.enum(["MONTHLY", "QUARTERLY"]).optional(),
    ssclRegistered: z.boolean(),
    intent: z.enum(["initial", "add"]),
  })
  .refine((data) => !data.vatRegistered || data.vatFrequency !== undefined, {
    message: "Choose a VAT filing frequency.",
    path: ["vatFrequency"],
  });

export type WorkspaceMembership = {
  organisationId: string;
  archived?: boolean;
  organisation: { slug: string; legalName: string };
};

export function businessDashboard(slug: string) {
  return `/b/${slug}/dashboard`;
}

export function businessPrivacy(slug: string) {
  return `/b/${slug}/settings/privacy`;
}

export function workspaceDestination(
  user: { onboardingComplete: boolean; hasPersonal: boolean; defaultWorkspace: string | null },
  memberships: WorkspaceMembership[],
) {
  if (!user.onboardingComplete) return "/onboarding";

  const preferred = memberships.find(
    ({ organisationId }) => organisationId === user.defaultWorkspace,
  );
  if (preferred)
    return preferred.archived
      ? businessPrivacy(preferred.organisation.slug)
      : businessDashboard(preferred.organisation.slug);
  if (user.hasPersonal) return "/dashboard";

  const first = memberships[0];
  return first
    ? first.archived
      ? businessPrivacy(first.organisation.slug)
      : businessDashboard(first.organisation.slug)
    : "/onboarding?add=business";
}
