import { PeriodLink } from "@/components/business/period-link";
import { isFrozen } from "@/lib/business/period-workflow";
import { getPeriodRecord } from "@/server/business/period-data";
import type { ReactNode } from "react";
import Link from "next/link";
import { vatDate, vatInputLabels } from "@/lib/business/vat-display";
import { formatMoney } from "@/lib/money";
import { loadVatSchedule, VAT_EXPORT_ROLES } from "@/server/business/vat";

function Breakdown({
  title,
  value,
  children,
}: {
  title: string;
  value: string;
  children: ReactNode;
}) {
  return (
    <details className="panel p-5">
      <summary className="cursor-pointer font-medium">
        {title} <span className="ml-2 text-muted-foreground">{value}</span>
      </summary>
      <div className="mt-4 space-y-3 text-sm">{children}</div>
    </details>
  );
}

function RuleSource({
  label,
  rule,
}: {
  label: string;
  rule: { version: number; sourceUrl: string | null; sourceNote: string | null };
}) {
  return (
    <p className="text-sm text-muted-foreground">
      {label} · v{rule.version} · {rule.sourceNote}{" "}
      {rule.sourceUrl && /^https:\/\//i.test(rule.sourceUrl) && (
        <a className="underline" href={rule.sourceUrl} target="_blank" rel="noreferrer">
          View source
        </a>
      )}
    </p>
  );
}

export default async function VatSchedule({
  params,
}: PageProps<"/b/[orgSlug]/tax/vat/[periodStart]">) {
  const { orgSlug, periodStart } = await params;
  const record = await getPeriodRecord(orgSlug, "VAT", periodStart);
  const frozen = record.existing && isFrozen(record.existing.status);
  const schedule = await loadVatSchedule(orgSlug, periodStart);
  const base = `/b/${orgSlug}/tax/vat`;
  const money = (amount: string) => formatMoney(amount, schedule.workspace.currency);
  const canExport = VAT_EXPORT_ROLES.some((role) => role === schedule.workspace.role);
  return (
    <section className="space-y-3">
      <Link className="text-sm underline" href={`${base}?year=${periodStart.slice(0, 4)}`}>
        Back to VAT periods
      </Link>
      <header className="panel space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-medium">
            {vatDate(periodStart)} – {vatDate(schedule.period.end)}
          </h2>
          {!frozen && canExport && schedule.error === null && (
            <a
              className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
              href={`${base}/${periodStart}/schedule.csv`}
            >
              Download VAT CSV
            </a>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          Schedule preview · {schedule.status.toLowerCase()} period. Mizan uses posted invoices and
          their issue dates. Reviewing or downloading this schedule does not file a return or assign
          a VAT claim.
        </p>
      </header>
      <PeriodLink slug={orgSlug} period={record} />
      {frozen ? (
        <p className="panel p-5">Open the period workflow to view the frozen VAT figures.</p>
      ) : schedule.error !== null ? (
        <p className="panel p-5" role="status">
          {schedule.error} A verified rule is required before Mizan can show this schedule.
        </p>
      ) : (
        <>
          <div className="panel grid gap-4 p-5 sm:grid-cols-3">
            <div>
              <p className="text-sm text-muted-foreground">
                {schedule.balance === "EXCESS"
                  ? "Estimated VAT excess"
                  : "Estimated net VAT payable"}
              </p>
              <details>
                <summary className="cursor-pointer text-xl font-medium">
                  {schedule.netVat === null
                    ? "Pending review"
                    : money(schedule.netVat.replace(/^-/, ""))}
                </summary>
                <p className="mt-2 text-sm text-muted-foreground">
                  Output VAT ({money(schedule.outputVat)}) minus claimable input VAT (
                  {money(schedule.inputVat)}). The document breakdowns are below.
                </p>
              </details>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Payment due</p>
              <p>{vatDate(schedule.paymentDue)}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Return due</p>
              <p>{vatDate(schedule.returnDue)}</p>
            </div>
            <div className="sm:col-span-3">
              <RuleSource label="Payment and return deadlines" rule={schedule.deadlines} />
            </div>
          </div>
          <Breakdown title="Output VAT" value={money(schedule.outputVat)}>
            <p className="text-muted-foreground">
              VAT recorded on posted sales during this period.
            </p>
            {schedule.sales.length === 0 ? (
              <p>No posted sales in this period.</p>
            ) : (
              <ul className="divide-y divide-border">
                {schedule.sales.map((sale) => (
                  <li key={sale.id} className="space-y-1 py-2">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span>
                        <Link
                          className="underline underline-offset-2"
                          href={`/b/${orgSlug}/sales?q=${encodeURIComponent(sale.number)}`}
                        >
                          {sale.number}
                        </Link>{" "}
                        · {sale.party} · {vatDate(sale.date)}
                      </span>
                      <span>{money(sale.vat)}</span>
                    </div>
                    {sale.ruleIds.map((id) => {
                      const rule = schedule.snapshotRules.find((item) => item.id === id);
                      return rule ? <RuleSource key={id} label="VAT on sale" rule={rule} /> : null;
                    })}
                  </li>
                ))}
              </ul>
            )}
          </Breakdown>
          {(
            [
              {
                title: "Claimable input VAT",
                statuses: ["CLAIMABLE", "APPORTION"],
                value: money(schedule.inputVat),
              },
              {
                title: "Expired input VAT",
                statuses: ["EXPIRED"],
                value: money(schedule.expiredVat),
              },
              {
                title: "Other input VAT",
                statuses: [
                  "NOT_CLAIMABLE",
                  "CLAIMED_ELSEWHERE",
                  "UNALLOCATED",
                  "MISSING_CUSTOMS",
                  "APPORTION_PENDING",
                ],
              },
            ] as const
          ).map(({ title, statuses, ...group }) => {
            const lines = schedule.purchases.filter((line) =>
              statuses.some((status) => status === line.status),
            );
            return (
              <Breakdown
                key={title}
                title={title}
                value={"value" in group ? group.value : `${lines.length} purchase lines`}
              >
                <RuleSource label="Input VAT credit limits" rule={schedule.limits} />
                <p className="text-muted-foreground">
                  Credit deadlines checked using {vatDate(schedule.filingDate)}.
                </p>
                {schedule.recovery && lines.some((line) => line.status === "APPORTION") && (
                  <RuleSource
                    label={`VAT apportionment · ${schedule.recoveryPercent}% recoverable`}
                    rule={schedule.recovery}
                  />
                )}
                {lines.length === 0 ? (
                  <p>No purchase lines in this breakdown.</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {lines.map((line) => (
                      <li key={line.id} className="space-y-1 py-2">
                        <div className="flex flex-wrap justify-between gap-2">
                          <span>
                            <Link
                              className="underline underline-offset-2"
                              href={`/b/${orgSlug}/purchases?q=${encodeURIComponent(line.number)}`}
                            >
                              {line.number}
                            </Link>{" "}
                            · {line.party} · {vatDate(line.date)}
                          </span>
                          <span>
                            {money(line.recordedVat)} recorded · {money(line.inputVat)} included
                          </span>
                        </div>
                        <p className="text-muted-foreground">
                          {line.description} · {vatInputLabels[line.status]}
                          {line.customsDate && ` · Customs ${vatDate(line.customsDate)}`}
                          {line.deadline && ` · Credit deadline ${vatDate(line.deadline)}`}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </Breakdown>
            );
          })}
          {schedule.netVat === null && (
            <p className="panel p-5 text-sm" role="status">
              Open Other input VAT to see which purchase lines need review before Mizan can show a
              net estimate.
            </p>
          )}
        </>
      )}
    </section>
  );
}
