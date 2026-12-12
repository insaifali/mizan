import { z } from "zod";
import { recordId } from "./sales";

export const whtDate = z.iso
  .date()
  .refine((value) => value >= "1900-04-01" && value <= "9998-12-31");
export const whtMonth = z
  .string()
  .regex(/^\d{4}-(?:0[1-9]|1[0-2])$/)
  .refine((value) => value >= "1900-04" && value <= "9998-12");
export const whtMoney = z
  .string()
  .regex(/^\d{1,14}(?:\.\d{1,2})?$/, "Enter an amount with up to two decimal places.");
export const whtCategoryKey = z.string().trim().min(1).max(100);
export const certificateReference = z
  .string()
  .trim()
  .min(1, "Enter the certificate number.")
  .max(100);

export const whtPaymentInput = z.object({
  partyId: recordId,
  date: whtDate,
  category: whtCategoryKey,
  gross: whtMoney,
});

export type WhtActionState = { error?: string; success?: string; nextRequestId?: string };

export const WHT_READ_ROLES = ["OWNER", "ACCOUNTANT", "BOOKKEEPER", "VIEWER"] as const;
export const WHT_REMIT_ROLES = ["OWNER", "ACCOUNTANT"] as const;
