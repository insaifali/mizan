"use client";

import { useState } from "react";
import { CircleHelp } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  calculateAnnualTax,
  monthlySetAside,
  taxFundingProgress,
  type TaxResult,
} from "@/lib/engines/tax";
import { dateAtUtcMidnight } from "@/lib/entries";
import { Decimal, formatMoney, formatRate, type MoneyInput } from "@/lib/money";
import type { TaxPeriod } from "@/lib/tax-page";
import type { TaxProfileRecord } from "@/lib/tax-profiles";
import { taxPreviewIncomeSchema } from "@/lib/validation";

const bracketColors = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

function BracketBreakdown({
  tax,
  money,
}: {
  tax: TaxResult | null;
  money: (value: MoneyInput) => string;
}) {
  return (
    <section className="panel min-w-0 p-4 sm:p-5" aria-labelledby="tax-brackets">
      <h2 id="tax-brackets" className="text-lg font-medium">
        Projected bracket breakdown
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        How the projection divides taxable income among the profile’s rates.
      </p>
      {tax && tax.breakdown.length ? (
        <>
          <div
            className="mt-4 flex h-4 overflow-hidden rounded-full bg-panel-raised"
            aria-hidden="true"
          >
            {tax.breakdown.map((band, index) => (
              <div
                key={band.order}
                title={`Band ${band.order} · ${formatRate(band.rate)}`}
                style={{
                  width: `${band.slice.div(tax.taxableIncome).times(100).toString()}%`,
                  background: bracketColors[index % bracketColors.length],
                }}
              />
            ))}
          </div>
          <table className="mt-3 w-full table-fixed text-xs sm:text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="w-[13%] py-2 font-medium">
                  Band
                </th>
                <th scope="col" className="w-[14%] pr-1 font-medium">
                  Rate
                </th>
                <th scope="col" className="pr-1 text-right font-medium">
                  Taxed income
                </th>
                <th scope="col" className="text-right font-medium">
                  Tax
                </th>
              </tr>
            </thead>
            <tbody>
              {tax.breakdown.map((band, index) => (
                <tr key={band.order} className="border-t">
                  <td className="py-3">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="size-2 rounded-full"
                        style={{ background: bracketColors[index % bracketColors.length] }}
                      />
                      {band.order}
                    </span>
                  </td>
                  <td className="pr-1">{formatRate(band.rate)}</td>
                  <td className="pr-1 text-right wrap-anywhere">{money(band.slice)}</td>
                  <td className="text-right wrap-anywhere">{money(band.tax)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <p className="mt-4 border-t pt-4 text-sm text-muted-foreground">
          {tax
            ? "No taxable income after personal relief."
            : "Enter a valid annual income to see the breakdown."}
        </p>
      )}
      {tax && (
        <dl className="mt-3 grid grid-cols-2 gap-3 border-t pt-3 text-sm">
          <div>
            <dt className="text-muted-foreground">Effective rate</dt>
            <dd className="font-medium">{formatRate(tax.effectiveRate)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Marginal rate</dt>
            <dd className="font-medium">{formatRate(tax.marginalRate)}</dd>
          </div>
        </dl>
      )}
    </section>
  );
}

function SetAsideGauge({
  tax,
  paid,
  period,
  money,
}: {
  tax: TaxResult | null;
  paid: string | null;
  period: TaxPeriod;
  money: (value: MoneyInput) => string;
}) {
  const funding = tax && paid !== null ? taxFundingProgress(tax.totalTax, paid) : null;
  const fraction = funding?.coveredFraction ?? null;
  const gauge = fraction ? Decimal.min(fraction, 1).times(100).toNumber() : 0;
  const current = period.year === period.currentYear;
  const monthly =
    tax && paid !== null && current
      ? monthlySetAside(
          tax.totalTax,
          paid,
          {
            start: dateAtUtcMidnight(period.start),
            end: dateAtUtcMidnight(period.end),
            label: period.label,
          },
          dateAtUtcMidnight(period.today),
        )
      : null;
  const stats = [
    ["Paid", paid === null ? "—" : money(paid)],
    ["Remaining", funding ? money(funding.remaining) : "—"],
    ["Effective rate", tax ? formatRate(tax.effectiveRate) : "—"],
  ];

  return (
    <section className="panel flex min-w-0 flex-col p-4 sm:p-5" aria-labelledby="set-aside">
      <header>
        <h2 id="set-aside" className="text-lg font-medium">
          Tax set-aside
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Recorded payments toward projected annual tax
        </p>
      </header>
      <div className="mx-auto mt-4 w-full max-w-48 text-center">
        <svg aria-hidden="true" viewBox="0 0 200 104" className="w-full overflow-visible">
          <path
            d="M 12 98 A 88 88 0 0 1 188 98"
            fill="none"
            className="stroke-muted"
            strokeWidth="15"
            strokeLinecap="round"
          />
          {gauge > 0 && (
            <path
              d="M 12 98 A 88 88 0 0 1 188 98"
              fill="none"
              className="stroke-gold"
              strokeWidth="15"
              strokeLinecap="round"
              pathLength="100"
              strokeDasharray={`${gauge} 100`}
            />
          )}
          {Array.from({ length: 9 }, (_, index) => (
            <line
              key={index}
              x1="27"
              y1="98"
              x2="32"
              y2="98"
              transform={`rotate(${index * 22.5} 100 98)`}
              className="stroke-muted-foreground/60"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          ))}
          <g transform={`rotate(${gauge * 1.8} 100 98)`}>
            <path
              d="M 100 98 L 42 98"
              className="stroke-foreground"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx="100" cy="98" r="5.5" className="fill-foreground" />
          </g>
        </svg>
        <p className="mt-1 text-3xl font-semibold tracking-tight">
          {fraction ? formatRate(fraction) : "—"}
        </p>
        <p className="text-xs text-muted-foreground">
          {fraction
            ? "of projected tax covered"
            : funding
              ? "No tax projected"
              : "Coverage unavailable"}
        </p>
      </div>

      <dl className="mt-4 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.68fr)] gap-2 border-t pt-3">
        {stats.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-xs font-medium wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 border-t pt-3">
        <p className="text-xs text-muted-foreground">Suggested monthly set-aside</p>
        <p className="text-xl font-semibold">{monthly ? money(monthly) : "—"}</p>
        {!current && (
          <p className="mt-1 text-xs text-muted-foreground">Available for the current tax year.</p>
        )}
      </div>
    </section>
  );
}

export function TaxEstimate({
  profile,
  period,
  accountCurrency,
  locale,
  incomeToDate,
  projectedIncome,
  taxPaid,
}: {
  profile: TaxProfileRecord;
  period: TaxPeriod;
  accountCurrency: string;
  locale: string;
  incomeToDate: string;
  projectedIncome: string;
  taxPaid: string;
}) {
  const [expected, setExpected] = useState("");
  const hasOverride = expected.trim() !== "";
  const parsed = taxPreviewIncomeSchema.safeParse(expected);
  const sameCurrency = accountCurrency === profile.currency;
  const annualIncome = hasOverride
    ? parsed.success
      ? parsed.data
      : null
    : sameCurrency
      ? projectedIncome
      : null;
  const toDate = sameCurrency ? calculateAnnualTax(incomeToDate, profile) : null;
  const projection = annualIncome === null ? null : calculateAnnualTax(annualIncome, profile);
  const money = (value: MoneyInput) => formatMoney(value, profile.currency, locale);

  const metrics = [
    {
      name: "Taxable earnings to date",
      value: formatMoney(incomeToDate, accountCurrency, locale),
      note: "Before personal relief",
    },
    {
      name: "Tax on income to date",
      value: toDate ? money(toDate.totalTax) : "—",
      note: "Estimated liability so far",
    },
    {
      name: "Projected annual income",
      value: annualIncome !== null ? money(annualIncome) : "—",
      note: hasOverride ? "Based on your estimate" : "Based on recorded income",
    },
    {
      name: "Projected annual tax",
      value: projection ? money(projection.totalTax) : "—",
      note: "Estimated full-year liability",
    },
  ];

  return (
    <>
      {!sameCurrency && (
        <p className="panel flex items-start gap-2 px-4 py-3 text-sm text-muted-foreground">
          <CircleHelp size={18} strokeWidth={1.75} className="mt-0.5 shrink-0 text-gold" />
          <span>
            Entries and payments use {accountCurrency}. This profile uses {profile.currency}. Enter
            expected income in {profile.currency} to preview the tax. Recorded payments stay in{" "}
            {accountCurrency}.
          </span>
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(({ name, value, note }) => (
          <section key={name} className="panel min-w-0 p-4">
            <h2 className="text-sm text-muted-foreground">{name}</h2>
            <p className="mt-1 text-2xl leading-tight font-semibold tracking-tight wrap-anywhere">
              {value}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{note}</p>
          </section>
        ))}
      </div>

      <section
        className="panel flex flex-wrap items-end gap-3 p-4 sm:p-5"
        aria-label="Projection override"
      >
        <div className="grid min-w-0 flex-1 gap-2 sm:max-w-sm">
          <Label htmlFor="expected-income">Expected annual income ({profile.currency})</Label>
          <Input
            id="expected-income"
            inputMode="decimal"
            autoComplete="off"
            value={expected}
            placeholder={sameCurrency ? money(projectedIncome) : "Enter an amount"}
            aria-invalid={hasOverride && !parsed.success}
            aria-describedby={
              hasOverride && !parsed.success ? "projection-error" : "projection-hint"
            }
            onChange={(event) => setExpected(event.target.value)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasOverride && (
            <button
              type="button"
              className="inline-flex min-h-11 items-center px-2 text-sm text-muted-foreground underline underline-offset-4"
              onClick={() => setExpected("")}
            >
              Clear override
            </button>
          )}
          <p id="projection-hint" className="max-w-sm text-xs text-muted-foreground">
            {sameCurrency
              ? "Enter expected taxable earnings before relief, or leave blank to use recorded income."
              : "Enter your expected taxable earnings before personal relief."}
          </p>
        </div>
        {hasOverride && !parsed.success && (
          <p id="projection-error" className="basis-full text-sm text-danger" role="alert">
            {parsed.error.issues[0].message}
          </p>
        )}
      </section>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.55fr)]">
        <BracketBreakdown tax={projection} money={money} />
        <SetAsideGauge
          tax={projection}
          paid={sameCurrency ? taxPaid : null}
          period={period}
          money={money}
        />
      </div>
    </>
  );
}
