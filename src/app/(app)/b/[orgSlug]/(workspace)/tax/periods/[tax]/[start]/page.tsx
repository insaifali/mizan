import Link from "next/link";
import { PeriodControl } from "@/components/business/period-controls";
import { vatDate } from "@/lib/business/vat-display";
import {
  isFrozen,
  periodHref,
  periodLabels,
  periodTransitions,
  type PeriodSnapshot,
} from "@/lib/business/period-workflow";
import { VAT_EXPORT_ROLES, vatToday } from "@/server/business/vat";
import { getPeriodRecord, resolvePeriodRange } from "@/server/business/period-data";
import { whtIso } from "@/server/business/wht-data";

function Snapshot({ snapshot }: { snapshot: PeriodSnapshot }) {
  return (
    <div className="space-y-4">
      <dl className="divide-y divide-border">
        {snapshot.summary.map(({ label, value }) => (
          <div key={label} className="flex flex-wrap justify-between gap-2 py-2">
            <dt>{label}</dt>
            <dd className="tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {snapshot.documents.map(({ label, heading, rows }) => (
        <details className="rounded-lg border px-3" key={label}>
          <summary className="min-h-11 cursor-pointer py-2 font-medium">
            {label} · {rows.length}
          </summary>
          {rows.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    {heading.map((column) => (
                      <th key={column} className="p-2">
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((row, index) => (
                    <tr key={index}>
                      {row.map((cell, column) => (
                        <td key={column} className="p-2 wrap-anywhere">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </details>
      ))}
      {snapshot.rules.length > 0 && (
        <section>
          <h4 className="font-medium">Rule versions</h4>
          <ul className="text-sm text-muted-foreground">
            {snapshot.rules.map((rule) => (
              <li key={rule.id}>
                {rule.label} · v{rule.version} ·{" "}
                {rule.sourceUrl?.startsWith("https://") ? (
                  <a className="underline" href={rule.sourceUrl} target="_blank" rel="noreferrer">
                    Source
                  </a>
                ) : (
                  rule.id
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export default async function WorkflowPage({
  params,
}: PageProps<"/b/[orgSlug]/tax/periods/[tax]/[start]">) {
  const { orgSlug, tax, start } = await params;
  const record = await getPeriodRecord(orgSlug, tax.toUpperCase(), start);
  const status = record.existing?.status ?? "OPEN";
  const end = record.existing
    ? whtIso(record.existing.periodEnd)
    : (await resolvePeriodRange(orgSlug, record.tax, start)).end;
  const taxBase = `/b/${orgSlug}/tax`;
  const schedule = {
    VAT: `${taxBase}/vat/${start}`,
    SSCL: `${taxBase}/sscl?quarter=${start}`,
    WHT: `/b/${orgSlug}/payments?month=${start.slice(0, 7)}`,
    CIT: `${taxBase}/cit?year=${start.slice(0, 4)}`,
  }[record.tax];
  const today = vatToday();
  const actions = (Object.keys(periodTransitions) as (keyof typeof periodTransitions)[]).filter(
    (key) => {
      const item = periodTransitions[key];
      return (
        item.from.some((value) => value === status) &&
        item.roles.some((role) => role === record.role) &&
        (key !== "prepare" || start <= today) &&
        ((key !== "review" && key !== "file") || end < today)
      );
    },
  );
  const frozen = isFrozen(status) ? record.saved?.current : undefined;
  return (
    <div className="space-y-3">
      <Link className="inline-flex min-h-11 items-center text-sm underline" href={schedule}>
        Back to {record.tax} schedule
      </Link>
      <section className="panel space-y-3 p-5">
        <h2 className="text-2xl font-medium">{record.tax} period workflow</h2>
        <p>
          {vatDate(start)} – {vatDate(end)}
        </p>
        <p className="font-medium">{periodLabels[status]}</p>
        {record.existing?.reviewedAt && (
          <p className="text-sm">Reviewed {vatDate(whtIso(record.existing.reviewedAt))}</p>
        )}
        {record.existing?.filingRef && (
          <p className="text-sm wrap-anywhere">IRD filing reference {record.existing.filingRef}</p>
        )}
        {status === "IN_REVIEW" && record.saved?.current && (
          <p role="status">
            Figures changed since review. An Accountant needs to review them again.
          </p>
        )}
        {status === "IN_REVIEW" && end >= today && (
          <p className="text-sm text-muted-foreground">
            An Accountant can mark this reviewed after the period ends.
          </p>
        )}
        {status === "OPEN" && (
          <p className="text-sm text-muted-foreground">
            An Accountant or Bookkeeper can send this period for review.
          </p>
        )}
        {status === "REVIEWED" && (
          <p className="text-sm text-muted-foreground">
            After filing on the IRD portal, record the acknowledgement reference here.
          </p>
        )}
        {status === "LOCKED" && (
          <p className="text-sm text-muted-foreground">Documents in this period are locked.</p>
        )}
        {actions.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            {actions.map((intent) => (
              <PeriodControl
                key={intent}
                slug={orgSlug}
                tax={record.tax}
                start={start}
                intent={intent}
              />
            ))}
          </div>
        )}
      </section>
      {frozen ? (
        <section className="panel space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xl font-medium">Frozen figures · {frozen.currency}</h3>
            {VAT_EXPORT_ROLES.some((role) => role === record.role) && (
              <a
                className="inline-flex min-h-11 items-center text-sm underline"
                href={`${periodHref(orgSlug, record.tax, start)}/snapshot.csv`}
              >
                Download frozen CSV
              </a>
            )}
          </div>
          <Snapshot snapshot={frozen} />
        </section>
      ) : (
        isFrozen(status) && (
          <p className="panel p-5">This period has no saved computation snapshot.</p>
        )
      )}
      {record.saved?.history.length ? (
        <section className="panel space-y-3 p-5">
          <h3 className="text-xl font-medium">Previous filings</h3>
          {record.saved.history.map((entry, index) => (
            <details key={index}>
              <summary className="min-h-11 cursor-pointer py-3 wrap-anywhere">
                {entry.filingRef} · {vatDate(entry.filedAt.slice(0, 10))} ·{" "}
                {entry.snapshot.currency}
              </summary>
              <Snapshot snapshot={entry.snapshot} />
            </details>
          ))}
        </section>
      ) : null}
    </div>
  );
}
