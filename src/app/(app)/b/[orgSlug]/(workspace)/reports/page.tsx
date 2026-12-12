import Link from "next/link";
import { Button } from "@/components/ui/button";
import { requireMembership } from "@/server/auth";
import { readCitYear } from "@/server/business/cit-data";
import { listVatPeriods, VAT_EXPORT_ROLES, vatToday } from "@/server/business/vat";
import { vatPeriodFor } from "@/lib/engines/business/vat-periods";
import { addMonths } from "@/lib/engines/business/dates";

export default async function BusinessReports({
  params,
  searchParams,
}: PageProps<"/b/[orgSlug]/reports">) {
  const { orgSlug } = await params;
  const { role } = await requireMembership(orgSlug);
  const base = `/b/${orgSlug}`;
  if (!VAT_EXPORT_ROLES.some((allowed) => allowed === role)) {
    return (
      <section className="panel space-y-3 p-5">
        <h1 className="text-3xl font-medium">Reports</h1>
        <p>Owners, Accountants and Viewers can export reports.</p>
      </section>
    );
  }
  const today = vatToday();
  const currentYear = Number(today.slice(0, 4));
  const requested = Number((await searchParams).year);
  const year =
    Number.isInteger(requested) && requested >= 1900 && requested <= currentYear
      ? requested
      : currentYear;
  const vat = await listVatPeriods(orgSlug, year);
  const { current } = readCitYear(undefined);
  const months = year === currentYear ? Number(today.slice(5, 7)) : 12;
  const quarter = vatPeriodFor(
    `${year}-${year === currentYear ? today.slice(5, 7) : "12"}-01`,
    "QUARTERLY",
  ).start;
  const reports = [
    [
      "VAT schedule",
      vat.periods
        .filter((period) => period.start <= today)
        .map((period) => [
          period.start,
          period.end,
          `${base}/tax/vat/${period.start}/schedule.csv`,
        ]),
    ],
    [
      "SSCL schedule",
      Array.from({ length: Math.ceil(Number(quarter.slice(5, 7)) / 3) }, (_, index) => {
        const start = addMonths(quarter, -index * 3);
        return [start, "", `${base}/tax/sscl/schedule.csv?quarter=${start}`];
      }),
    ],
    [
      "WHT schedule",
      Array.from({ length: months }, (_, index) => {
        const month = `${year}-${String(months - index).padStart(2, "0")}`;
        return [month, "", `${base}/reports/wht/download?month=${month}`];
      }),
    ],
  ] as const;
  const assessmentYear = Math.min(year, current);

  return (
    <div className="space-y-4 pt-5 sm:px-2">
      <h1 className="text-3xl font-medium">Reports</h1>
      <form className="flex flex-wrap items-end gap-2" action={`${base}/reports`}>
        <label className="grid gap-1">
          Report year
          <input
            className="min-h-11 rounded-lg border bg-panel-raised px-3"
            name="year"
            type="number"
            min={1900}
            max={currentYear}
            defaultValue={year}
            required
          />
        </label>
        <Button variant="outline" type="submit">
          Apply year
        </Button>
      </form>
      <div className="grid gap-3 lg:grid-cols-3">
        {reports.map(([label, periods]) => (
          <section key={label} className="panel space-y-2 p-4">
            <h2 className="text-xl font-medium">{label}</h2>
            {periods.length ? (
              <ul className="max-h-64 divide-y overflow-y-auto">
                {periods.map(([start, end, url]) => (
                  <li className="flex flex-wrap items-center justify-between gap-x-3" key={start}>
                    <span>
                      {start}
                      {end && ` – ${end}`}
                    </span>
                    <a className="inline-flex min-h-11 items-center underline" href={url}>
                      Download CSV<span className="sr-only"> for {start}</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p>No periods available.</p>
            )}
          </section>
        ))}
      </div>
      <section className="panel space-y-2 p-4">
        <h2 className="text-xl font-medium">Computations and registers</h2>
        <ul className="divide-y">
          <li>
            <Link
              className="inline-flex min-h-11 items-center underline"
              href={`${base}/reports/cit?year=${assessmentYear}`}
            >
              Open printable CIT computation · YA {assessmentYear}/
              {String(assessmentYear + 1).slice(-2)}
            </Link>
          </li>
          <li>
            <a
              className="inline-flex min-h-11 items-center underline"
              href={`${base}/reports/certificates/download?year=${assessmentYear}`}
            >
              Download WHT certificate register CSV
            </a>
          </li>
          <li>
            <a
              className="inline-flex min-h-11 items-center underline"
              href={`${base}/reports/payments/download?year=${year}`}
            >
              Download tax payments register CSV
            </a>
          </li>
          <li>
            <a
              className="inline-flex min-h-11 items-center underline"
              href={`${base}/reports/audit/download?year=${year}`}
            >
              Download audit trail CSV
            </a>
          </li>
        </ul>
      </section>
    </div>
  );
}
