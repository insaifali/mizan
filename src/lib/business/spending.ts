import { z } from "zod";
import { recordId } from "./sales";

const money = z
  .string()
  .regex(/^\d{1,14}(?:\.\d{1,2})?$/, "Enter an amount with up to two decimal places.");
const positive = money.refine((s) => /[1-9]/.test(s), "Enter a positive amount.");
export const deductibilityLabels = {
  FULL: "Fully deductible",
  NONE: "Not deductible",
  PARTIAL: "Partially deductible",
} as const;
export const inputVatLabels = {
  NOT_CLAIMABLE: "Not claimable",
  CLAIMABLE: "Claimable",
  APPORTION: "Apportion",
} as const;
const deduction = {
  deductibility: z.enum(["FULL", "NONE", "PARTIAL"]),
  deductiblePct: z
    .string()
    .regex(/^\d{1,3}(?:\.\d{1,2})?$/)
    .optional(),
};
function validDeduction(input: { deductibility: string; deductiblePct?: string }) {
  if (input.deductibility !== "PARTIAL") return true;
  const pct = Number(input.deductiblePct);
  return pct > 0 && pct < 100;
}
const edit = { id: recordId.optional(), updatedAt: z.iso.datetime().optional() };
const line = z
  .object({
    description: z.string().trim().min(1, "Enter a line description.").max(250),
    net: money,
    vat: money,
    inputVatStatus: z.enum(["NOT_CLAIMABLE", "CLAIMABLE", "APPORTION"]),
    isCapitalAsset: z.boolean(),
    ...deduction,
  })
  .refine(validDeduction, "Enter a deductible percentage between 0 and 100.");

export const purchaseSchema = z
  .object({
    ...edit,
    partyId: recordId,
    supplierInvoiceNo: z.string().trim().min(1, "Enter the supplier document number.").max(80),
    invoiceDate: z.iso.date(),
    originalInvoiceId: recordId.optional(),
    isImport: z.boolean(),
    customsDeclDate: z.iso.date().optional(),
    lines: z.array(line).min(1, "Add a line.").max(50, "Use up to 50 lines."),
  })
  .refine(
    (data) => !data.isImport || data.customsDeclDate,
    "Enter the customs declaration date for an import.",
  );

export const expenseSchema = z
  .object({
    ...edit,
    date: z.iso.date(),
    category: z.string().trim().min(1, "Enter an expense category.").max(80),
    description: z.string().trim().max(250),
    amount: positive,
    postNow: z.boolean().optional(),
    ...deduction,
  })
  .refine(validDeduction, "Enter a deductible percentage between 0 and 100.");

export const spendingTransition = z.discriminatedUnion("intent", [
  z.object({ intent: z.literal("post"), id: recordId, updatedAt: z.iso.datetime() }),
  z.object({
    intent: z.literal("void"),
    id: recordId,
    updatedAt: z.iso.datetime(),
    reason: z.string().trim().min(3, "Enter a reason for voiding.").max(300),
  }),
]);
