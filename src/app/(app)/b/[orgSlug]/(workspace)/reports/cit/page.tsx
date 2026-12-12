import { PrintReportButton } from "@/components/reports/report-actions";
import { isFrozen } from "@/lib/business/period-workflow";
import { requireMembership } from "@/server/auth";
import { readCitYear } from "@/server/business/cit-data";
import { getPeriodRecord } from "@/server/business/period-data";
import { BusinessDocumentError } from "@/server/business/period-lock";
import { buildPeriodSnapshot } from "@/server/business/period-snapshot";
import { VAT_EXPORT_ROLES } from "@/server/business/vat";

export default async function PrintableCit({
  params,
  searchParams,
}: PageProps<"/b/[orgSlug]/reports/cit">) {
  const { orgSlug } = await params;
  const { organisation } = await requireMembership(orgSlug, VAT_EXPORT_ROLES);
  const { year, ya } = readCitYear((await searchParams).year);
  const record = await getPeriodRecord(orgSlug, "CIT", ya.start);
  const frozen = Boolean(record.existing && isFrozen(record.existing.status));
  let snapshot = frozen ? record.saved?.current : undefined;
  let notice = "Frozen figures are unavailable.";
  if (!frozen) {
    try {
      snapshot = await buildPeriodSnapshot(orgSlug, "CIT", ya.start);
    } catch (error) {
      if (!(error instanceof BusinessDocumentError)) throw error;
      notice = error.message;
    }
  }
  return (
    <article className="tax-print-report space-y-4 p-5">
      <header className="flex flex-wrap justify-between gap-3">
        <div>
          <h1 className="text-3xl font-medium">Corporate income tax computation</h1>
          <p>
            {organisation.legalName} · YA {year}/{String(year + 1).slice(-2)}
          </p>
          <p>
            {frozen ? "Frozen figures" : "Estimate for review"}
            {snapshot && ` · ${snapshot.currency}`}
          </p>
        </div>
        {snapshot && (
          <div data-report-chrome>
            <PrintReportButton />
          </div>
        )}
      </header>
      {snapshot ? (
        <>
          <dl className="divide-y">
            {snapshot.summary.map(({ label, value }) => (
              <div key={label} className="flex justify-between gap-3 py-2">
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {snapshot.documents
            .filter(({ rows }) => rows.length)
            .map(({ label, heading, rows }) => (
              <section key={label} className="overflow-x-auto">
                <h2 className="text-xl font-medium">{label}</h2>
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr>
                      {heading.map((column) => (
                        <th className="p-2" key={column}>
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, index) => (
                      <tr key={index}>
                        {row.map((cell, column) => (
                          <td className="p-2 wrap-anywhere" key={column}>
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ))}
          <section>
            <h2 className="text-xl font-medium">Rule versions</h2>
            <ul>
              {snapshot.rules.map(({ id, label, version, sourceUrl }) => (
                <li key={id}>
                  {label} · v{version}
                  {sourceUrl && ` · ${sourceUrl}`}
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : (
        <p role="status">{notice}</p>
      )}
    </article>
  );
}
