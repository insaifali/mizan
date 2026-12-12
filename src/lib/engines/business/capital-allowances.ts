import { RuleNeedsVerification } from "@/lib/rules/errors";
import type { RuleParams } from "@/lib/rules/schemas";
import type { DateRange } from "./dates";
import type { Amount } from "./thresholds";

export type CapitalAsset = {
  id: string;
  assetClass: string;
  cost: Amount;
  dateInUse: string;
  disposedOn?: string | null;
  disposalProceeds?: Amount | null;
};

export function computeCapitalAllowances(input: {
  assets: CapitalAsset[];
  ya: DateRange;
  rule?: RuleParams<"LK_CIT_CAPITAL_ALLOWANCES">;
}): never {
  throw new RuleNeedsVerification(
    `CIT capital allowances, part years and disposals for YA starting ${input.ya.start}`,
  );
}
