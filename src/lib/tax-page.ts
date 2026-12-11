import type { z } from "zod";
import type { taxPaymentSchema } from "./validation";

export type TaxPaymentValues = z.infer<typeof taxPaymentSchema>;
export type TaxPaymentRow = TaxPaymentValues & { id: string };

export type TaxPeriod = {
  label: string;
  start: string;
  end: string;
  today: string;
  year: number;
  currentYear: number;
};
