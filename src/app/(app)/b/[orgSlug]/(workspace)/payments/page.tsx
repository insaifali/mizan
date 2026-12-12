import { PeriodLink } from "@/components/business/period-link";
import { isFrozen } from "@/lib/business/period-workflow";
import { getPeriodRecord } from "@/server/business/period-data";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import {
  IncomingWhtForm,
  OutgoingWhtForm,
  WhtRemittanceForm,
} from "@/components/business/wht-forms";
import { DOCUMENT_WRITERS } from "@/lib/business/sales";
import { vatDate } from "@/lib/business/vat-display";
import { WHT_REMIT_ROLES } from "@/lib/business/wht";
import { addMonths } from "@/lib/engines/business/dates";
import { formatMoney } from "@/lib/money";
import { vatToday } from "@/server/business/vat";
import { loadWhtCredits, loadWhtMonth, whtIso } from "@/server/business/wht-data";

export default async function PaymentsPage({
  params,
  searchParams,
}: PageProps<"/b/[orgSlug]/payments">) {
  const { orgSlug } = await params;
  const { month: query } = await searchParams;
  const { role, month, currentMonth, period, currency, parties, rows, outstanding } =
    await loadWhtMonth(orgSlug, query);
  const record = await getPeriodRecord(orgSlug, "WHT", period.start);
  const frozen = record.existing && isFrozen(record.existing.status);
  const { year, certificates, credit } = await loadWhtCredits(orgSlug, period.start);
  const today = vatToday();
  const base = `/b/${orgSlug}/payments`;
  const canRecord = DOCUMENT_WRITERS.some((item) => item === role);
  const canRemit = WHT_REMIT_ROLES.some((item) => item === role);
  const money = (value: string) => formatMoney(value, currency);
  const date = month === currentMonth ? today : period.end;
  const monthName = new Intl.DateTimeFormat("en-LK", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(period.start));

  return (
    <div className="space-y-4 pt-5 sm:px-2">
      <header>
        <h1 className="text-4xl font-medium tracking-tight">Payments &amp; WHT</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Record tax you withheld from a supplier payment, or a certificate for tax someone withheld
          from you.
        </p>
      </header>
      <div className="panel flex flex-wrap items-center justify-between gap-x-4 p-4">
        <h2 className="text-xl font-medium">{monthName}</h2>
        <nav aria-label="Withholding payment months" className="flex flex-wrap gap-x-4 text-sm">
          {month > "1900-04" && (
            <Link
              className="inline-flex min-h-11 items-center underline"
              href={`${base}?month=${addMonths(period.start, -1).slice(0, 7)}`}
            >
              Previous month
            </Link>
          )}
          {month < currentMonth && (
            <Link
              className="inline-flex min-h-11 items-center underline"
              href={`${base}?month=${addMonths(period.start, 1).slice(0, 7)}`}
            >
              Next month
            </Link>
          )}
          {month !== currentMonth && (
            <Link className="inline-flex min-h-11 items-center underline" href={base}>
              Current month
            </Link>
          )}
        </nav>
      </div>
      <PeriodLink slug={orgSlug} period={record} />
      {!frozen && canRecord && (
        <div className="grid items-start gap-3 xl:grid-cols-2">
          <details className="panel px-5">
            <summary className="min-h-11 cursor-pointer py-4 text-lg font-medium">
              Record a supplier payment
            </summary>
            <div className="pb-5">
              <p className="text-sm text-muted-foreground">
                Enter the amount before withholding. Mizan shows how much to deduct and how much to
                pay the supplier.
              </p>
              {parties.some((party) => party.isSupplier) ? (
                <OutgoingWhtForm
                  key={month}
                  slug={orgSlug}
                  today={today}
                  defaultDate={date}
                  parties={parties.filter((party) => party.isSupplier)}
                  currency={currency}
                  initialId={randomUUID()}
                />
              ) : (
                <Link
                  className="inline-flex min-h-11 items-center underline"
                  href={`/b/${orgSlug}/suppliers`}
                >
                  Add a supplier first
                </Link>
              )}
            </div>
          </details>
          <details className="panel px-5">
            <summary className="min-h-11 cursor-pointer py-4 text-lg font-medium">
              Record a certificate you received
            </summary>
            <div className="pb-5">
              <p className="text-sm text-muted-foreground">
                Copy the gross amount, tax withheld and reference from the payer’s certificate.
              </p>
              {parties.length ? (
                <IncomingWhtForm
                  key={month}
                  slug={orgSlug}
                  today={today}
                  defaultDate={date}
                  parties={parties}
                />
              ) : (
                <Link
                  className="inline-flex min-h-11 items-center underline"
                  href={`/b/${orgSlug}/customers`}
                >
                  Add the payer as a contact first
                </Link>
              )}
            </div>
          </details>
        </div>
      )}
      {frozen ? (
        <p className="panel p-5">
          Open the period workflow to view the frozen withholding figures.
        </p>
      ) : (
        <section className="panel space-y-3 p-5">
          <h2 className="text-xl font-medium">Tax we withheld</h2>
          <p className="text-sm text-muted-foreground">
            Outstanding for {monthName}{" "}
            <strong className="text-foreground">{money(outstanding.toFixed(2))}</strong>
          </p>
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No supplier payments recorded for this month.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {rows.map((row) => (
                <li key={row.id} className="grid gap-2 py-3 md:grid-cols-[minmax(0,1fr)_auto]">
                  <div className="wrap-anywhere">
                    <p className="font-medium">{row.party.name}</p>
                    <Link
                      className="inline-flex min-h-11 items-center text-sm underline"
                      href={`/b/${orgSlug}/attachments/payments/${row.id}`}
                    >
                      Attachments
                    </Link>
                    <p className="text-sm text-muted-foreground">
                      {vatDate(whtIso(row.paymentDate))} · {row.label}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Gross {money(row.gross.toFixed(2))} · Net paid {money(row.net.toFixed(2))}
                    </p>
                    {row.certificateNo && (
                      <Link
                        className="inline-flex min-h-11 items-center text-sm underline"
                        href={`${base}/certificates/${row.id}`}
                      >
                        Open withholding certificate
                      </Link>
                    )}
                  </div>
                  <div className="text-sm">
                    <p className="font-medium">{money(row.wht.toFixed(2))} withheld</p>
                    {row.remittedInPayment ? (
                      <p className="wrap-anywhere text-muted-foreground">
                        Remitted {vatDate(whtIso(row.remittedInPayment.paidOn))}
                        {row.remittedInPayment.reference && ` · ${row.remittedInPayment.reference}`}
                      </p>
                    ) : row.wht.isZero() ? (
                      <p className="text-muted-foreground">No remittance required</p>
                    ) : row.due ? (
                      <p className={row.due < today ? "text-danger" : "text-muted-foreground"}>
                        {row.due < today ? "Overdue since" : "Due"} {vatDate(row.due)}
                      </p>
                    ) : (
                      <p className="text-muted-foreground">
                        Remittance deadline needs verification
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {canRemit && outstanding.gt(0) && (
            <details className="border-t pt-2">
              <summary className="min-h-11 cursor-pointer py-3 font-medium">
                Record a remittance to IRD
              </summary>
              <p className="mb-3 text-sm text-muted-foreground">
                Use this after paying the full outstanding amount for this month.
              </p>
              <WhtRemittanceForm
                slug={orgSlug}
                month={month}
                today={today}
                amount={outstanding.toFixed(2)}
              />
            </details>
          )}
        </section>
      )}
      <section className="panel space-y-3 p-5">
        <h2 className="text-xl font-medium">Certificates received</h2>
        <p className="text-sm text-muted-foreground">
          {vatDate(year.start)} – {vatDate(year.end)}
        </p>
        <p className="text-sm text-muted-foreground">
          Recorded withholding credit for this assessment year{" "}
          <strong className="text-foreground">{money(credit.toFixed(2))}</strong>
        </p>
        {certificates.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No certificates recorded for this assessment year.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {certificates.map((row) => (
              <li key={row.id} className="flex flex-wrap justify-between gap-2 py-3">
                <div className="min-w-0 wrap-anywhere">
                  <p className="font-medium">{row.party.name}</p>
                  <Link
                    className="inline-flex min-h-11 items-center text-sm underline"
                    href={`/b/${orgSlug}/attachments/payments/${row.id}`}
                  >
                    Attachments
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {row.certificateNo} · {vatDate(row.paymentDate)}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Gross {money(row.gross.toFixed(2))} · Net received {money(row.net.toFixed(2))}
                  </p>
                </div>
                <span className="text-sm font-medium">{money(row.wht)} withheld</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
