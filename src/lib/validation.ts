import { z } from "zod";
import { TaxRulesError, validateTaxRules } from "./engines/tax";
import { d } from "./money";

function decimalString(integerDigits: number, decimalPlaces: number, message: string) {
  const pattern = new RegExp(`^[0-9]{1,${integerDigits}}(?:\\.[0-9]{1,${decimalPlaces}})?$`);
  return z
    .string()
    .trim()
    .refine((value) => pattern.test(value), { message, abort: true });
}

// Match the database precision and keep the original decimal representation.
const money = decimalString(
  12,
  2,
  "Enter an amount with up to 12 whole digits and 2 decimal places.",
);
const positiveMoney = money.refine((value) => d(value).gt(0), "Amount must be greater than zero.");
const dateOnly = z.iso.date({ error: "Enter a valid date in YYYY-MM-DD format." });
const label = z.string().trim().min(1, "Enter a name.");
const note = z.string().trim().nullish();
const currency = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Enter a three-letter currency code.");

export const transactionSchema = z.object({
  date: dateOnly,
  type: z.enum(["INCOME", "EXPENSE"]),
  category: label,
  amount: positiveMoney,
  taxable: z.boolean(),
  note,
});

const bracketSchema = z.object({
  width: money.nullable(),
  // Array position determines bracket order, and the rate is a fraction (0.06 = 6%).
  rate: decimalString(1, 4, "Enter a rate as a fraction with up to 4 decimal places."),
});

export const taxPreviewIncomeSchema = money;

export const taxRulesSchema = z
  .object({
    personalRelief: money,
    brackets: z.array(bracketSchema),
  })
  .superRefine((rules, ctx) => {
    try {
      validateTaxRules(rules);
    } catch (error) {
      if (!(error instanceof TaxRulesError)) throw error;
      ctx.addIssue({ code: "custom", path: ["brackets"], message: error.message });
    }
  });

export const taxProfileSchema = taxRulesSchema
  .safeExtend({
    name: label,
    countryCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, "Enter a two-letter country code."),
    currency,
    yearStartMonth: z.number().int().min(1).max(12),
    yearStartDay: z.number().int().min(1).max(31),
    validFrom: dateOnly,
    validTo: dateOnly.nullish(),
    sourceUrl: z.httpUrl().nullish(),
    sourceNote: note,
  })
  .superRefine((profile, ctx) => {
    const month = String(profile.yearStartMonth).padStart(2, "0");
    const day = String(profile.yearStartDay).padStart(2, "0");
    if (!dateOnly.safeParse(`2026-${month}-${day}`).success) {
      ctx.addIssue({
        code: "custom",
        path: ["yearStartDay"],
        message: "Choose a tax-year start date that occurs every year.",
      });
    }
    if (profile.validTo && profile.validTo < profile.validFrom) {
      ctx.addIssue({
        code: "custom",
        path: ["validTo"],
        message: "End date must be on or after the start date.",
      });
    }
  });

export const taxPaymentSchema = z.object({
  date: dateOnly,
  amount: positiveMoney,
  note,
});

const assetFields = { label, zakatable: z.boolean() };
const grams = decimalString(
  7,
  3,
  "Enter a weight with up to 7 whole digits and 3 decimal places.",
).refine((value) => d(value).gt(0), "Weight must be greater than zero.");
const purity = decimalString(
  1,
  4,
  "Enter purity as a fraction with up to 4 decimal places.",
).refine(
  (value) => d(value).gt(0) && d(value).lte(1),
  "Purity must be greater than zero and at most 1.",
);

export const assetSchema = z.discriminatedUnion("kind", [
  z.object({
    ...assetFields,
    kind: z.enum(["CASH", "BANK", "INVESTMENT", "BUSINESS_STOCK", "RECEIVABLE", "OTHER"]),
    amount: money,
  }),
  z.object({
    ...assetFields,
    kind: z.literal("GOLD"),
    grams,
    karat: z.number().int().min(1).max(24).optional(),
  }),
  z.object({
    ...assetFields,
    kind: z.literal("SILVER"),
    grams,
    purity: purity.nullish(),
  }),
]);

export const liabilitySchema = z.object({
  label,
  amount: positiveMoney,
  dueWithinYear: z.boolean(),
});

export const metalPriceSchema = z.object({
  date: dateOnly,
  metal: z.enum(["GOLD", "SILVER"]),
  currency,
  pricePerGram: positiveMoney,
});

export const userSettingsSchema = z.object({
  currency,
  locale: z
    .string()
    .trim()
    .refine((value) => {
      try {
        return Intl.getCanonicalLocales(value).length === 1;
      } catch {
        return false;
      }
    }, "Enter a locale such as en-LK."),
  zakatEnabled: z.boolean(),
  nisabStandard: z.enum(["GOLD", "SILVER"]),
  zakatMethod: z.enum(["ANNUAL_WEALTH", "ON_RECEIPT"]),
  hawlRule: z.enum(["START_AND_END", "CONTINUOUS"]),
  hawlStartDate: dateOnly.nullish(),
});
