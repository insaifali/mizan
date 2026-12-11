import type { z } from "zod";
import { d } from "./money";
import type { taxProfileSchema } from "./validation";

export const TAX_PROFILES_PATH = "/settings/tax-profiles";
export const BLANK_TAX_PROFILE_ID = "preset-blank";

export function formatTaxYearStart(month: number, day: number) {
  return new Intl.DateTimeFormat("en", { month: "long", day: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(2001, month - 1, day)),
  );
}

export type TaxProfileValues = z.infer<typeof taxProfileSchema>;
export type TaxProfileRecord = TaxProfileValues & {
  id: string;
  status: "ENACTED" | "PROPOSED" | "CUSTOM";
  isPreset: boolean;
};

export type TaxProfileDraft = Omit<
  TaxProfileValues,
  "yearStartMonth" | "yearStartDay" | "brackets"
> & {
  yearStartMonth: string;
  yearStartDay: string;
  brackets: { width: string | null; ratePercent: string }[];
};

export function toTaxProfileDraft(profile: TaxProfileValues): TaxProfileDraft {
  return {
    ...profile,
    yearStartMonth: String(profile.yearStartMonth),
    yearStartDay: String(profile.yearStartDay),
    brackets: profile.brackets.map(({ width, rate }) => ({
      width,
      ratePercent: d(rate).times(100).toString(),
    })),
  };
}

export function draftTaxRules(draft: Pick<TaxProfileDraft, "personalRelief" | "brackets">) {
  return {
    personalRelief: draft.personalRelief,
    brackets: draft.brackets.map(({ width, ratePercent }) => {
      const rate = ratePercent.trim();
      return {
        width,
        rate: /^\d{1,3}(?:\.\d{1,2})?$/.test(rate) ? d(rate).div(100).toString() : "",
      };
    }),
  };
}
