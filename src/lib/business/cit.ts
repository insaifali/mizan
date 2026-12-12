import { z } from "zod";
import { recordId } from "./sales";
import { whtDate, whtMoney } from "./wht";

export const citYearInput = z
  .string()
  .regex(/^\d{4}$/)
  .transform(Number)
  .pipe(z.number().min(1900).max(9997));
export const adjustmentLabels = {
  ADD_BACK: "Add-back",
  DEDUCTION: "Deduction",
  EXEMPT_INCOME: "Exempt income",
  LOSS_BF: "Loss brought forward",
} as const;
export const adjustmentKind = z.enum(["ADD_BACK", "DEDUCTION", "EXEMPT_INCOME", "LOSS_BF"]);
export const REVIEW_ROLES = ["OWNER", "ACCOUNTANT"] as const;
export const BUSINESS_READ_ROLES = ["OWNER", "ACCOUNTANT", "BOOKKEEPER", "VIEWER"] as const;
export const AUDITED_PROFIT = "AUDITED_PROFIT";
export const INACTIVE_AUDITED_PROFIT = "INACTIVE_AUDITED_PROFIT";

const optionalField = <T extends z.ZodType>(schema: T) =>
  z.union([z.literal(""), schema]).optional();
export const assetInput = z.object({
  id: optionalField(recordId),
  name: z.string().trim().min(1).max(160),
  assetClass: z.string().trim().min(1).max(100),
  cost: whtMoney,
  dateInUse: whtDate,
  disposedOn: optionalField(whtDate),
  disposalProceeds: optionalField(whtMoney),
});

export type CitActionState = { error?: string; success?: string };
