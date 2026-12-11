import { z } from "zod";
import { d } from "./money";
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

/** Completed periods are half-open so the next hawl can start on the same day. */
export function hawlsOverlap(
  first: Pick<ZakatHistoryRow, "hawlStart" | "hawlEnd">,
  second: Pick<ZakatHistoryRow, "hawlStart" | "hawlEnd">,
) {
  return first.hawlStart < second.hawlEnd && second.hawlStart < first.hawlEnd;
}

/** Retain payments and omit overlapping unpaid estimates left by older versions. */
export function reconcileZakatHistory(records: readonly ZakatHistoryRow[]) {
  const paid = records.filter((record) => d(record.amountPaid).gt(0));
  const accepted = [...paid];
  // Prefer the original estimate when none of the overlapping records has a payment.
  for (const record of [...records].reverse()) {
    if (d(record.amountPaid).isZero() && !accepted.some((saved) => hawlsOverlap(saved, record))) {
      accepted.push(record);
    }
  }
  const ids = new Set(accepted.map(({ id }) => id));
  return records.filter(({ id }) => ids.has(id));
}
