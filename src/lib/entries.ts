import { z } from "zod";
import type { transactionSchema } from "./validation";

export type EntryValues = z.infer<typeof transactionSchema>;
export type EntryCategory = Pick<EntryValues, "type"> & { name: string };
export type EntryRow = EntryValues & { id: string };

export const entryFiltersSchema = z.object({
  from: z.iso.date().optional().catch(undefined),
  to: z.iso.date().optional().catch(undefined),
  type: z.enum(["INCOME", "EXPENSE"]).optional().catch(undefined),
  category: z.string().trim().min(1).optional().catch(undefined),
  search: z.string().trim().max(200).default("").catch(""),
  page: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER).default(1).catch(1),
});

export type EntryFilters = z.infer<typeof entryFiltersSchema>;

export function dateAtUtcMidnight(date: string) {
  return new Date(`${date}T00:00:00.000Z`);
}
