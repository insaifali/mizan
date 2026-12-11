import type { EntryRow } from "./entries";

export type DashboardMonth = {
  id: string;
  label: string;
  start: string;
  end: string;
  income: string | null;
  expenses: string | null;
};

export type DashboardZakat =
  | { mode: "paused" }
  | { mode: "receipt"; total: string }
  | { mode: "unavailable" }
  | {
      mode: "annual";
      standard: string;
      percent: string;
      due: string;
      elapsed: number | null;
      status: string;
    };

export type DashboardData = {
  name: string | null;
  currency: string;
  locale: string;
  yearLabel: string;
  months: DashboardMonth[];
  selectedIndex: number;
  entries: EntryRow[];
  incomeToDate: string;
  expensesToDate: string;
  tax: {
    profile: string;
    sourceUrl: string | null | undefined;
    estimate: string | null;
    paid: string;
    coverage: string | null;
  } | null;
  zakat: DashboardZakat;
};
