import { z } from "zod";

const day = 86_400_000;
export const graceDays = 7;
export const archiveAt = (requestedAt: Date) => new Date(requestedAt.getTime() + graceDays * day);
export const archivedBy = (now: Date) => new Date(now.getTime() - graceDays * day);

const retentionDays = z
  .string()
  .regex(/^\d{1,5}$/)
  .transform(Number)
  .pipe(z.number().int().min(1).max(36_500));

export function verifiedRetentionDays(config: { status?: string; days?: string }) {
  if (config.status !== "VERIFIED") return null;
  const parsed = retentionDays.safeParse(config.days);
  return parsed.success ? parsed.data : null;
}

export function purgeEligibleAt(requestedAt: Date, days: number) {
  return new Date(archiveAt(requestedAt).getTime() + days * day);
}

export function activeOrganisation(now = new Date()) {
  return {
    purgeStartedAt: null,
    OR: [{ deletionRequestedAt: null }, { deletionRequestedAt: { gt: archivedBy(now) } }],
  };
}
