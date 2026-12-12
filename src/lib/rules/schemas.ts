import { z } from "zod";
import { d } from "@/lib/money";

const decimal = z
  .string()
  .max(24)
  .regex(/^\d+(?:\.\d{1,4})?$/);
export const rate = decimal.pipe(
  z.string().refine((value) => d(value).lte(1), "Rate must be between 0 and 1."),
);
const threshold = decimal.pipe(
  z.string().refine((value) => d(value).gt(0), "Threshold must be positive."),
);
const day = z.number().int().min(1).max(31);
const monthDay = z.string().refine((value) => z.iso.date().safeParse(`2000-${value}`).success);
const distinct = <T>(items: T[]) => new Set(items).size === items.length;

export const vatRates = z.object({ standardRate: rate, zeroRate: z.literal("0") });
export const vatRegistration = z.object({
  thresholdAnnual: threshold,
  thresholdPerPeriod: threshold,
});
export const vatDeadlines = z.object({
  paymentDueDay: day,
  returnDue: z.literal("END_OF_NEXT_MONTH"),
});
export const vatInputLimits = z.object({
  inputCreditLimitMonthsLocal: z.number().int().positive().max(120),
  inputCreditLimitMonthsImport: z.number().int().positive().max(120),
});
export const vatApportionment = z.object({ apportionmentMethod: z.literal("TURNOVER_RATIO") });

export const ssclActivities = [
  "IMPORT",
  "MANUFACTURE",
  "SERVICE",
  "WHOLESALE_RETAIL",
  "DISTRIBUTOR",
] as const;
export const ssclRates = z.object({ rate, liableShare: z.record(z.enum(ssclActivities), rate) });
export const ssclRegistration = z.object({
  thresholdPerQuarter: threshold,
  thresholdAnnual: threshold,
});

export const whtCategory = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  rate,
  residency: z.enum(["RESIDENT", "NON_RESIDENT", "ANY"]),
  payeeType: z.enum(["INDIVIDUAL", "COMPANY", "ANY"]),
  monthlyThreshold: threshold.optional(),
  thresholdMethod: z.literal("ABOVE_MONTHLY_THRESHOLD_CURRENT_GROSS").optional(),
  finalTax: z.boolean().optional(),
});
export const whtParams = z.object({
  categories: z
    .array(whtCategory)
    .min(1)
    .refine((rows) => distinct(rows.map((row) => row.key))),
  remittanceDueDay: day,
  certificateRequired: z.boolean(),
});

export const citRates = z.object({
  rates: z
    .array(z.object({ sectorCode: z.string().min(1), rate }))
    .min(1)
    .refine((rows) => distinct(rows.map((row) => row.sectorCode))),
});
export const citInstalmentDates = z.object({
  instalmentDates: z.array(monthDay).length(4).refine(distinct),
});
export const capitalAllowanceParams = z.object({
  classes: z
    .array(
      z.object({
        key: z.string().min(1),
        label: z.string().min(1),
        method: z.literal("STRAIGHT_LINE"),
        years: z.number().int().positive(),
        firstYearPct: rate.optional(),
      }),
    )
    .min(1)
    .refine((rows) => distinct(rows.map((row) => row.key))),
});

export const ruleSchemas = {
  LK_VAT_STANDARD: vatRates,
  LK_VAT_REGISTRATION: vatRegistration,
  LK_VAT_DEADLINES: vatDeadlines,
  LK_VAT_INPUT_CREDIT_LIMITS: vatInputLimits,
  LK_VAT_APPORTIONMENT: vatApportionment,
  LK_SSCL: ssclRates,
  LK_SSCL_REGISTRATION: ssclRegistration,
  LK_WHT: whtParams,
  LK_CIT: citRates,
  LK_CIT_INSTALMENT_DATES: citInstalmentDates,
  LK_CIT_LATE_INSTALMENT_NOTICE: z.object({
    unpaidInstalmentPenaltyRate: rate,
    daysAfterDue: z.number().int().nonnegative(),
    informationalOnly: z.literal(true),
  }),
  LK_CIT_CAPITAL_ALLOWANCES: capitalAllowanceParams,
} as const;

export type RuleCode = keyof typeof ruleSchemas;
export type RuleParams<C extends RuleCode> = z.infer<(typeof ruleSchemas)[C]>;
export type VatTreatment = "STANDARD" | "ZERO_RATED" | "EXEMPT" | "OUT_OF_SCOPE";
