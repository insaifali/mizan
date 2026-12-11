"use client";

import { useId, useState } from "react";
import { z } from "zod";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { calculateAnnualTax } from "@/lib/engines/tax";
import { formatMoney, formatRate } from "@/lib/money";
import { draftTaxRules, type TaxProfileDraft } from "@/lib/tax-profiles";
import { taxPreviewIncomeSchema, taxRulesSchema } from "@/lib/validation";

export function TaxPreview({ draft }: { draft: TaxProfileDraft }) {
  const [income, setIncome] = useState(draft.currency === "LKR" ? "4300000" : "50000");
  const id = useId();
  const currency = draft.currency.trim().toUpperCase();
  const rules = taxRulesSchema.safeParse(draftTaxRules(draft));
  const sample = taxPreviewIncomeSchema.safeParse(income);
  const currencyValid = /^[A-Z]{3}$/.test(currency);
  const estimate =
    rules.success && sample.success && currencyValid
      ? calculateAnnualTax(sample.data, rules.data)
      : null;
  const error = !currencyValid
    ? "Enter a three-letter currency code for the preview."
    : !sample.success
      ? "Enter sample income with up to two decimal places."
      : !rules.success
        ? rules.error.issues[0]?.path.at(-1) === "rate"
          ? "Enter each rate as a percentage with up to two decimal places."
          : rules.error.issues[0]?.message
        : null;
  const money = (value: Parameters<typeof formatMoney>[0]) => formatMoney(value, currency);
  const source = z.httpUrl().safeParse(draft.sourceUrl);
  const gauge = estimate?.effectiveRate.times(100).toNumber() ?? 0;

  return (
    <aside
      id="tax-profile-preview"
      className="panel min-w-0 scroll-mt-3 p-5"
      aria-labelledby={`${id}-title`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${id}-title`} className="text-lg font-medium">
          Live tax preview
        </h2>
        <span className="rounded-full border bg-panel-raised px-2.5 py-1 text-xs text-muted-foreground">
          Estimate
        </span>
      </div>
      <p className="mt-2 text-sm wrap-anywhere text-muted-foreground">
        Based on {draft.name.trim() || "this draft"}.
      </p>
      {source.success && (
        <a
          href={source.data}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          Profile source
        </a>
      )}
      <div className="mt-4 grid gap-2">
        <Label htmlFor={id}>Sample annual income {currencyValid ? `(${currency})` : ""}</Label>
        <Input
          id={id}
          inputMode="decimal"
          value={income}
          onChange={(event) => setIncome(event.target.value)}
        />
      </div>
      {estimate ? (
        <>
          <div className="mx-auto mt-5 max-w-48 text-center">
            <svg aria-hidden="true" className="mx-auto w-40" viewBox="0 0 176 88">
              <path
                d="M 12 80 A 76 76 0 0 1 164 80"
                fill="none"
                className="stroke-muted"
                strokeWidth="12"
                strokeLinecap="round"
              />
              {gauge > 0 && (
                <path
                  d="M 12 80 A 76 76 0 0 1 164 80"
                  fill="none"
                  className="stroke-gold"
                  strokeWidth="12"
                  strokeLinecap="round"
                  pathLength="100"
                  strokeDasharray={`${gauge} 100`}
                />
              )}
              <line
                x1="88"
                y1="80"
                x2="32"
                y2="80"
                transform={`rotate(${gauge * 1.8} 88 80)`}
                className="stroke-foreground"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <circle cx="88" cy="80" r="4" className="fill-foreground" />
            </svg>
            <p className="text-3xl font-semibold tracking-tight">
              {formatRate(estimate.effectiveRate)}
            </p>
            <p className="text-xs text-muted-foreground">Effective tax rate</p>
          </div>
          <dl className="mt-5 grid gap-2 border-y py-3 text-sm">
            <div className="flex flex-wrap justify-between gap-1">
              <dt className="text-muted-foreground">Taxable income</dt>
              <dd>{money(estimate.taxableIncome)}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-1">
              <dt className="text-muted-foreground">Estimated annual tax</dt>
              <dd className="font-semibold">{money(estimate.totalTax)}</dd>
            </div>
          </dl>
          {estimate.breakdown.length > 0 && (
            <table className="mt-3 w-full table-fixed text-xs">
              <caption className="sr-only">Tax by bracket</caption>
              <thead className="text-muted-foreground">
                <tr>
                  <th scope="col" className="w-[18%] py-2 text-left font-medium">
                    Rate
                  </th>
                  <th scope="col" className="px-1 text-right font-medium">
                    Taxed income
                  </th>
                  <th scope="col" className="text-right font-medium">
                    Tax
                  </th>
                </tr>
              </thead>
              <tbody>
                {estimate.breakdown.map((band) => (
                  <tr key={band.order} className="border-t">
                    <td className="py-2">{formatRate(band.rate)}</td>
                    <td className="px-1 text-right wrap-anywhere">{money(band.slice)}</td>
                    <td className="text-right wrap-anywhere">{money(band.tax)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      ) : (
        <p className="mt-5 text-sm text-muted-foreground" role="status">
          {error}
        </p>
      )}
      <p className="mt-4 text-xs text-muted-foreground">
        Based on the rules shown here. Confirm final figures with the tax authority or a qualified
        accountant.
      </p>
    </aside>
  );
}
