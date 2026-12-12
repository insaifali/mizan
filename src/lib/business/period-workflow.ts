import { z } from "zod";

export const periodTaxes = ["VAT", "SSCL", "WHT", "CIT"] as const;
export const periodTax = z.enum(periodTaxes);
export const periodStart = z.iso
  .date()
  .refine((date) => date >= "1900-01-01" && date <= "9998-12-31");
export const periodLabels = {
  OPEN: "Open",
  IN_REVIEW: "In review",
  REVIEWED: "Reviewed",
  FILED: "Filed",
  LOCKED: "Locked",
} as const;
export const periodTransitions = {
  prepare: { from: ["OPEN"], to: "IN_REVIEW", roles: ["BOOKKEEPER", "ACCOUNTANT"] },
  review: { from: ["IN_REVIEW"], to: "REVIEWED", roles: ["ACCOUNTANT"] },
  file: { from: ["REVIEWED"], to: "FILED", roles: ["OWNER", "ACCOUNTANT"] },
  lock: { from: ["FILED"], to: "LOCKED", roles: ["OWNER"] },
  reopen: { from: ["IN_REVIEW", "REVIEWED", "FILED"], to: "OPEN", roles: ["OWNER"] },
} as const;

export const snapshotSchema = z.object({
  version: z.literal(1),
  currency: z.string(),
  summary: z.array(z.object({ label: z.string(), value: z.string() })),
  rules: z.array(
    z.object({
      id: z.string(),
      version: z.number(),
      label: z.string(),
      sourceUrl: z.string().nullable(),
    }),
  ),
  documents: z.array(
    z.object({
      label: z.string(),
      heading: z.array(z.string()),
      rows: z.array(z.array(z.string())),
    }),
  ),
});
export type PeriodSnapshot = z.infer<typeof snapshotSchema>;

export function isFrozen(status: keyof typeof periodLabels) {
  return status === "REVIEWED" || status === "FILED" || status === "LOCKED";
}

export function periodHref(slug: string, tax: string, start: string) {
  return `/b/${slug}/tax/periods/${tax.toLowerCase()}/${start}`;
}
