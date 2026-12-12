import { PeriodLink } from "@/components/business/period-link";
import { isFrozen } from "@/lib/business/period-workflow";
import { getPeriodRecord } from "@/server/business/period-data";
import Link from "next/link";
import { ssclOptions } from "@/lib/business/sales";
import { ssclDeadlineStatus, ssclThresholdLabel } from "@/lib/business/sscl-display";
import { vatDate } from "@/lib/business/vat-display";
import { addMonths } from "@/lib/engines/business/dates";
import { formatMoney } from "@/lib/money";
import { loadSsclSchedule, SSCL_EXPORT_ROLES } from "@/server/business/sscl";

const percent = new Intl.NumberFormat("en-LK", { style: "percent", maximumFractionDigits: 4 });

export default async function SsclPage({
  params,
  searchParams,
}: PageProps<"/b/[orgSlug]/tax/sscl">) {
  const { orgSlug } = await params;
  const { quarter } = await searchParams;
  const { period, result, rateRule, thresholdRule, organisation, role, currentStart } =
    await loadSsclSchedule(orgSlug, quarter);
  const record = await getPeriodRecord(orgSlug, "SSCL", period.start);
  const frozen = record.existing && isFrozen(record.existing.status);
  const base = `/b/${orgSlug}/tax/sscl`;
  const money = (value: Parameters<typeof formatMoney>[0]) =>
    formatMoney(value, organisation.currency);
  const canExport = SSCL_EXPORT_ROLES.some((allowed) => allowed === role);
  const hasImports =
    result?.breakdown.some((row) => row.activity === "IMPORT" && row.sales.length > 0) ?? false;
  return (
    <section className="space-y-3">
      <header className="panel space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-medium">Social Security Contribution Levy</h2>
          {!frozen && result && canExport && (
            <a
              className="inline-flex min-h-11 items-center rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground"
              href={`${base}/schedule.csv?quarter=${period.start}`}
            >
              Download SSCL CSV
            </a>
          )}
        </div>
        <p>
          {vatDate(period.start)} – {vatDate(period.end)}
        </p>
        <nav aria-label="SSCL quarters" className="flex flex-wrap gap-x-4 text-sm">
          {period.start > "1900-01-01" && (
            <Link
              className="inline-flex min-h-11 items-center underline"
              href={`${base}?quarter=${addMonths(period.start, -3)}`}
            >
              Previous quarter
            </Link>
          )}
          {period.start < currentStart && (
            <Link
              className="inline-flex min-h-11 items-center underline"
              href={`${base}?quarter=${addMonths(period.start, 3)}`}
            >
              Next quarter
            </Link>
          )}
        </nav>
        <p className="text-sm text-muted-foreground">
          This estimate uses posted sales and credit-note lines before VAT. Confirm the figures and
          exemption classifications with your accountant before filing.
        </p>
        {!organisation.ssclRegistered && (
          <p className="text-sm text-muted-foreground">
            SSCL registration is off in workspace settings. Use this schedule to review turnover and
            the threshold.
          </p>
        )}
      </header>
      <PeriodLink slug={orgSlug} period={record} />
      {frozen ? (
        <p className="panel p-5">Open the period workflow to view the frozen SSCL figures.</p>
      ) : (
        <>
          <p className="panel p-5" role="status">
            {ssclDeadlineStatus}.
          </p>
          {result && rateRule ? (
            <>
              <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {[
                  ["Relevant turnover", money(result.relevantTurnover)],
                  ["Liable turnover", money(result.liableTurnover)],
                  ["Estimated levy", money(result.levy)],
                ].map(([label, value]) => (
                  <div className="panel p-5" key={label}>
                    <dt className="text-sm text-muted-foreground">{label}</dt>
                    <dd className="text-2xl font-medium tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
              <section className="panel space-y-2 p-5">
                <h3 className="text-lg font-medium">Registration threshold</h3>
                <p>{ssclThresholdLabel(result.threshold, hasImports)}</p>
                {hasImports ? (
                  <p className="text-sm text-muted-foreground">
                    Import lines are present. The general turnover threshold applies to taxable
                    persons other than importers. Review any levy assessed at customs separately.
                  </p>
                ) : (
                  thresholdRule && (
                    <p className="text-sm text-muted-foreground">
                      {money(result.relevantTurnover)} relevant turnover out of{" "}
                      {money(thresholdRule.params.thresholdPerQuarter)} for the quarter, before
                      applying the activity shares.
                    </p>
                  )
                )}
              </section>
              {[
                ...result.breakdown
                  .filter((row) => row.sales.length)
                  .map((row) => ({
                    label: ssclOptions[row.activity],
                    turnover: row.turnover,
                    liable: `${percent.format(Number(row.share))} liable share · ${money(row.liableTurnover)} liable turnover`,
                    lines: row.sales,
                  })),
                {
                  label: "Marked exempt",
                  turnover: result.exemptTurnover,
                  liable: "Excluded based on your sales classifications.",
                  lines: result.exempt,
                },
                {
                  label: "Marked not applicable",
                  turnover: result.notApplicableTurnover,
                  liable: "Excluded based on your sales classifications.",
                  lines: result.notApplicable,
                },
              ].map(({ label, turnover, liable, lines }) => (
                <details key={label} className="panel px-5">
                  <summary className="min-h-11 cursor-pointer py-3 font-medium">
                    {label} · {money(turnover)}
                  </summary>
                  <p className="text-sm text-muted-foreground">{liable}</p>
                  {lines.length ? (
                    <ul className="divide-y divide-border py-2 text-sm">
                      {lines.map((line) => (
                        <li key={line.id} className="flex flex-wrap justify-between gap-x-4 py-2">
                          <div className="min-w-0 wrap-anywhere">
                            <Link
                              className="inline-flex min-h-11 items-center underline"
                              href={`/b/${orgSlug}/sales?q=${encodeURIComponent(line.number)}`}
                            >
                              {line.number}
                            </Link>
                            <p>
                              {line.description} · {line.customer} · {vatDate(line.date)}
                            </p>
                          </div>
                          <span className="tabular-nums">{money(line.amount)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="py-3 text-sm text-muted-foreground">No lines in this category.</p>
                  )}
                </details>
              ))}
              <section className="panel space-y-2 p-5 text-sm">
                <h3 className="text-lg font-medium">Rules used</h3>
                <p>Levy rate {percent.format(Number(rateRule.params.rate))}</p>
                {[
                  { label: "Levy and activity shares", rule: rateRule },
                  { label: "Registration threshold", rule: thresholdRule },
                ].map(
                  ({ label, rule }) =>
                    rule && (
                      <p key={label} className="text-muted-foreground">
                        {label} · v{rule.version} · {rule.sourceNote}{" "}
                        {/^https:\/\//i.test(rule.sourceUrl) && (
                          <a
                            className="underline"
                            href={rule.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Source
                          </a>
                        )}
                      </p>
                    ),
                )}
              </section>
            </>
          ) : (
            <p className="panel p-5" role="status">
              SSCL rates need verification for this quarter.
            </p>
          )}
        </>
      )}
    </section>
  );
}
