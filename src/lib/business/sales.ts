import { z } from "zod";

export const DOCUMENT_WRITERS = ["OWNER", "ACCOUNTANT", "BOOKKEEPER"] as const;
export const partyKinds = ["customers", "suppliers"] as const;
export const recordId = z.union([z.cuid(), z.uuid()]);
const optionalEmail = z
  .string()
  .trim()
  .max(254)
  .pipe(z.union([z.email(), z.literal("")]));
const identifier = z
  .string()
  .trim()
  .max(40)
  .regex(/^[A-Za-z0-9][A-Za-z0-9 /-]{4,39}$/)
  .or(z.literal(""));
export const partySchema = z
  .object({
    id: recordId.optional(),
    name: z.string().trim().min(2, "Enter a name.").max(160),
    email: optionalEmail,
    resident: z.boolean(),
    isIndividual: z.boolean(),
    isCustomer: z.boolean(),
    isSupplier: z.boolean(),
    tin: identifier,
    vatNumber: identifier,
    clearTin: z.boolean(),
    clearVatNumber: z.boolean(),
  })
  .refine((row) => row.isCustomer || row.isSupplier, "Choose Customer, Supplier, or both.")
  .refine(
    (row) => !(row.clearTin && row.tin) && !(row.clearVatNumber && row.vatNumber),
    "Choose either to replace or remove an identifier.",
  );

export const vatTreatments = {
  STANDARD: "Standard",
  ZERO_RATED: "Zero-rated",
  EXEMPT: "Exempt",
  OUT_OF_SCOPE: "Out of scope",
} as const;
export const ssclOptions = {
  IMPORT: "Import",
  MANUFACTURE: "Manufacture",
  SERVICE: "Service",
  WHOLESALE_RETAIL: "Wholesale or retail",
  DISTRIBUTOR: "Registered distributor",
  EXEMPT: "Exempt",
  NOT_APPLICABLE: "Not applicable",
} as const;

const salesLine = z.object({
  description: z.string().trim().min(1, "Enter a line description.").max(250),
  quantity: z
    .string()
    .regex(/^\d{1,11}(?:\.\d{1,3})?$/, "Use up to three decimal places for quantity.")
    .refine((value) => /[1-9]/.test(value), "Quantity must be greater than zero."),
  unitPrice: z
    .string()
    .regex(
      /^\d{1,14}(?:\.\d{1,2})?$/,
      "Enter a non-negative unit price with up to two decimal places.",
    ),
  vatTreatment: z.enum(["STANDARD", "ZERO_RATED", "EXEMPT", "OUT_OF_SCOPE"]),
  ssclActivity: z.enum([
    "IMPORT",
    "MANUFACTURE",
    "SERVICE",
    "WHOLESALE_RETAIL",
    "DISTRIBUTOR",
    "EXEMPT",
    "NOT_APPLICABLE",
  ]),
});
export const salesSchema = z.object({
  id: recordId.optional(),
  updatedAt: z.iso.datetime().optional(),
  partyId: recordId,
  originalInvoiceId: recordId.optional(),
  issueDate: z.iso.date(),
  pricesIncludeVat: z.boolean(),
  lines: z
    .array(salesLine)
    .min(1, "Add at least one line.")
    .max(50, "Use up to 50 lines per document."),
});
export type SalesInput = z.infer<typeof salesSchema>;
export type SalesLineInput = z.infer<typeof salesLine>;
export type SalesFormState = { error?: string; success?: boolean };
