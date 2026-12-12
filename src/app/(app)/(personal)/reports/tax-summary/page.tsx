import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { z } from "zod";
import { PrintReportButton } from "@/components/reports/report-actions";
import { ProfileStatus } from "@/components/tax-profiles/profile-summary";
import { Button } from "@/components/ui/button";
import { AmountInput } from "@/components/ui/amount-input";
import { Label } from "@/components/ui/label";
import { dateAtUtcMidnight } from "@/lib/entries";
import { formatMoney, formatRate, type MoneyInput } from "@/lib/money";
import { parseReportYear } from "@/lib/reports";
import { TAX_PROFILES_PATH } from "@/lib/tax-profiles";
import { getAnnualTaxReport } from "@/server/reports";

export const metadata: Metadata = { title: "Yearly tax summary" };

export default async function TaxSummaryPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string | string[] }>;
}) {
  const { year } = await searchParams;
  const report = await getAnnualTaxReport(parseReportYear(year));
  if (!report) {
    return (
      <div className="space-y-3 pt-5 sm:px-1 lg:px-2">
        <Button asChild variant="ghost">
          <Link href="/reports">
            <ChevronLeft /> Reports
          </Link>
        </Button>
        <section className="panel p-5">
          <h1 className="text-2xl font-medium">Choose a tax profile</h1>
          <p className="my-2 text-sm text-muted-foreground">
            The summary uses your active profile to determine the tax year, relief, and rates.
          </p>
          <Button asChild>
            <Link href={TAX_PROFILES_PATH}>Open tax profiles</Link>
          </Button>
        </section>
      </div>
    );
  }
  const { profile, period, locale, currency, cutoff, tax, taxPaid } = report;
  const money = (value: MoneyInput) => formatMoney(value, currency, locale);
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const date = (value: string) => dates.format(dateAtUtcMidnight(value));
  const source = z.httpUrl().safeParse(profile.sourceUrl);
  const future = cutoff < period.start;
  const outsideValidity =
    profile.validFrom > period.start || (!!profile.validTo && profile.validTo < period.end);

  return (
    <div className="tax-report-page space-y-3 pt-5 sm:px-1 lg:px-2">
      <div
        className="flex flex-wrap items-end justify-between gap-3 print:hidden"
        aria-label="Report controls"
      >
        <Button asChild variant="ghost">
          <Link href="/reports">
            <ChevronLeft /> Reports
          </Link>
        </Button>
        <Form
          action="/reports/tax-summary"
          className="flex flex-wrap items-end gap-2"
          key={period.year}
        >
          <div className="grid w-36 gap-2">
            <Label htmlFor="summary-year">Tax year starts in</Label>
            <AmountInput
              id="summary-year"
              name="year"
              whole
              maxLength={4}
              pattern="(?!9999)[1-9][0-9]{3}"
              defaultValue={String(period.year)}
              required
            />
          </div>
          <Button variant="outline" type="submit">
            View year
          </Button>
        </Form>
        <PrintReportButton />
      </div>

      <article className="panel tax-print-report space-y-6 p-4 sm:p-6">
        <header>
          <p className="text-xs text-muted-foreground">Mizan · {currency}</p>
          <h1 className="mt-1 text-3xl font-medium tracking-tight sm:text-4xl">
            Tax summary {period.label}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {date(period.start)} – {date(period.end)}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {future
              ? "This tax year has not started."
              : `Includes entries and tax payments dated through ${date(cutoff)}.`}
          </p>
        </header>

        <section
          aria-labelledby="summary-profile"
          className="rounded-card border bg-panel-raised p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs text-muted-foreground">Tax profile used</p>
              <h2 id="summary-profile" className="text-lg font-medium wrap-anywhere">
                {profile.name}
              </h2>
            </div>
            <ProfileStatus status={profile.status} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {profile.countryCode} · {profile.currency} · Valid from {date(profile.validFrom)}
            {profile.validTo && ` through ${date(profile.validTo)}`}
          </p>
          {source.success && (
            <a
              href={source.data}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex min-h-11 items-center text-sm wrap-anywhere underline underline-offset-4"
            >
              {source.data}
            </a>
          )}
          {profile.sourceNote && (
            <p className="text-sm wrap-anywhere text-muted-foreground">{profile.sourceNote}</p>
          )}
          {!source.success && !profile.sourceNote && (
            <p className="mt-1 text-sm text-muted-foreground">No source supplied.</p>
          )}
          {outsideValidity && (
            <p className="mt-2 text-sm">
              This profile does not cover the full selected year. The estimate uses the rules shown
              here.
            </p>
          )}
          {profile.currency !== currency && (
            <p className="mt-2 text-sm">
              Entries and payments are recorded in {currency}. An estimate using the{" "}
              {profile.currency} profile is unavailable.
            </p>
          )}
        </section>

        <dl className="grid grid-cols-2 gap-3 border-y py-4 sm:grid-cols-4">
          {[
            ["Total income", money(report.incomeTotal)],
            ["Taxable earnings before relief", money(report.taxableTotal)],
            ["Estimated tax on recorded income", tax ? money(tax.totalTax) : "—"],
            ["Tax paid", money(taxPaid)],
          ].map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="mt-1 text-base font-semibold wrap-anywhere tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>

        <section aria-labelledby="category-report">
          <h2 id="category-report" className="mb-2 text-lg font-medium">
            Income by category
          </h2>
          {report.categories.size ? (
            <table className="w-full table-fixed text-xs sm:text-sm">
              <thead className="border-b text-left text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="w-[25%] py-2 font-medium">
                    Category
                  </th>
                  <th scope="col" className="px-1 text-right font-medium">
                    Total income
                  </th>
                  <th scope="col" className="text-right font-medium">
                    Taxable earnings
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...report.categories].map(([name, amounts]) => (
                  <tr key={name} className="border-b">
                    <th scope="row" className="py-2 text-left font-medium wrap-anywhere">
                      {name}
                    </th>
                    <td className="px-1 text-right wrap-anywhere tabular-nums">
                      {money(amounts.income)}
                    </td>
                    <td className="text-right wrap-anywhere tabular-nums">
                      {money(amounts.taxable)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-muted-foreground">No income recorded for this period.</p>
          )}
        </section>

        <section aria-labelledby="bracket-report">
          <h2 id="bracket-report" className="mb-2 text-lg font-medium">
            Tax bracket breakdown
          </h2>
          {tax && (
            <p className="mb-2 text-sm text-muted-foreground">
              Personal relief {money(profile.personalRelief)} · Taxable income after relief{" "}
              {money(tax.taxableIncome)}
            </p>
          )}
          {tax && tax.breakdown.length ? (
            <table className="w-full table-fixed text-xs sm:text-sm">
              <thead className="border-b text-left text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="w-[13%] py-2 font-medium">
                    Band
                  </th>
                  <th scope="col" className="w-[14%] font-medium">
                    Rate
                  </th>
                  <th scope="col" className="pr-1 text-right font-medium">
                    Taxed income
                  </th>
                  <th scope="col" className="text-right font-medium">
                    Estimated tax
                  </th>
                </tr>
              </thead>
              <tbody>
                {tax.breakdown.map((band) => (
                  <tr key={band.order} className="border-b">
                    <th scope="row" className="py-2 text-left font-medium">
                      {band.order}
                    </th>
                    <td>{formatRate(band.rate)}</td>
                    <td className="pr-1 text-right wrap-anywhere tabular-nums">
                      {money(band.slice)}
                    </td>
                    <td className="text-right wrap-anywhere tabular-nums">{money(band.tax)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-muted-foreground">
              {tax
                ? "No tax brackets applied after personal relief."
                : "No tax estimate is available for this period."}
            </p>
          )}
        </section>
        <footer className="border-t pt-3 text-sm text-muted-foreground">
          This summary is an estimate for planning. It covers progressive tax on recorded general
          income. Confirm final figures with the tax authority or a qualified accountant.
        </footer>
      </article>
    </div>
  );
}
