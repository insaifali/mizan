import { z } from "zod";
import { liabilitySchema, userSettingsSchema } from "./validation";

export const zakatSettingsSchema = userSettingsSchema.pick({
  nisabStandard: true,
  zakatMethod: true,
  hawlRule: true,
  hawlStartDate: true,
});

export const zakatPaymentSchema = z.object({ amount: liabilitySchema.shape.amount });
export type ZakatSettings = z.infer<typeof zakatSettingsSchema>;
export type ZakatHistoryRow = {
  id: string;
  hawlStart: string;
  hawlEnd: string;
  amountDue: string;
  amountPaid: string;
  paidAt: string | null;
};
