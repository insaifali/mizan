import { PeriodLink } from "@/components/business/period-link";
import { isFrozen } from "@/lib/business/period-workflow";
import { getPeriodRecord } from "@/server/business/period-data";
import Link from "next/link";
import { AssessmentYears } from "@/components/business/assessment-years";
import {
  AuditedProfitForm,
  CitAdjustmentForm,
  InstalmentForm,
} from "@/components/business/cit-forms";
import { adjustmentKind, adjustmentLabels, REVIEW_ROLES } from "@/lib/business/cit";
import { vatDate } from "@/lib/business/vat-display";
import { sectors } from "@/lib/business/workspaces";
import { formatMoney, formatRate } from "@/lib/money";
import { loadCit } from "@/server/business/cit-data";
import { whtIso } from "@/server/business/wht-data";

export default async function CitPage({ params, searchParams }: PageProps<"/b/[orgSlug]/tax/cit">) {
  const { orgSlug } = await params;
  const view = await loadCit(orgSlug, (await searchParams).year);
  const { year, ya, audited, period, result, notice, payments, dueDates, current } = view;
  const record = await getPeriodRecord(orgSlug, "CIT", ya.start);
  const frozen = record.existing && isFrozen(record.existing.status);
  const canEdit =
    view.entityType === "COMPANY" &&
    REVIEW_ROLES.some((role) => role === view.role) &&
    (!period || period.status === "OPEN" || period.status === "IN_REVIEW");
  const money = (amount: Parameters<typeof formatMoney>[0]) => formatMoney(amount, view.currency);
  const computation = result?.breakdown[0];
  const sector =
    view.citSectorCode && Object.hasOwn(sectors, view.citSectorCode)
      ? sectors[view.citSectorCode as keyof typeof sectors]
      : view.citSectorCode;
  const adjustments = view.adjustments.flatMap((row) => {
    const kind = adjustmentKind.safeParse(row.kind);
    return kind.success ? [{ ...row, kind: kind.data, amount: row.amount.toFixed(2) }] : [];
  });
  const rules = [
    { label: "Corporate income tax rates", rule: view.rateRule },
    { label: "Instalment dates", rule: view.dateRule },
    { label: "Late instalment notice", rule: view.penaltyRule },
  ];
  const amountDue = result?.balancePayable;

  return (
    <div className="space-y-4">
      <header className="panel space-y-2 p-5">
        <h2 className="text-2xl font-medium">Corporate income tax</h2>
        <AssessmentYears href={`/b/${orgSlug}/tax/cit`} current={current} year={year} />
        <p className="text-sm text-muted-foreground">
          {vatDate(ya.start)} – {vatDate(ya.end)}
          {sector && ` · ${sector}`}
          {period && ` · ${period.status.toLowerCase()}`}
        </p>
        <p className="text-sm text-muted-foreground">
          Prepared figures for review. Confirm with a qualified accountant before filing.
        </p>
        {!frozen && notice && <p role="status">{notice}</p>}
      </header>
      {view.entityType === "COMPANY" && <PeriodLink slug={orgSlug} period={record} />}
      {frozen && (
        <p className="panel p-5">
          Open the period workflow to view the frozen corporate tax figures.
        </p>
      )}
      {!frozen && view.entityType === "COMPANY" && (
        <>
          <section className="panel space-y-3 p-5">
            <h3 className="text-xl font-medium">Accounting profit</h3>
            {audited ? (
              <p>
                Using audited accounting profit of {money(audited.amount.toFixed(2))}. Enter any tax
                add-backs from the statements below.
              </p>
            ) : (
              <>
                <p>
                  Using posted sales of {money(view.revenue)} and posted costs of{" "}
                  {money(view.postedCosts)}
                  {year === current && ` through ${vatDate(view.today)}`}.
                </p>
                <p className="text-sm text-muted-foreground">
                  Costs include expenses and non-capital purchase lines. Check stock, duplicate
                  costs and VAT treatment against your accounts. A fixed asset’s cost is kept out of
                  these expenses.
                </p>
              </>
            )}
            {canEdit && (
              <details>
                <summary className="min-h-11 cursor-pointer py-3 font-medium">
                  Choose the profit source
                </summary>
                <AuditedProfitForm
                  slug={orgSlug}
                  year={String(year)}
                  amount={audited?.amount.toFixed(2)}
                />
              </details>
            )}
          </section>
          <section className="panel space-y-3 p-5">
            <h3 className="text-xl font-medium">Tax adjustments</h3>
            <p className="text-sm text-muted-foreground">
              Capital allowances need verification. The{" "}
              <Link className="underline" href={`/b/${orgSlug}/assets?year=${year}`}>
                fixed asset register
              </Link>{" "}
              records your assets separately.
            </p>
            {adjustments.length === 0 && (
              <p className="text-sm text-muted-foreground">No separate tax adjustments recorded.</p>
            )}
            <ul className="divide-y divide-border">
              {adjustments.map((row) => (
                <li key={row.id} className="space-y-1 py-3">
                  <p className="wrap-anywhere">
                    {adjustmentLabels[row.kind]} · {row.description} · {money(row.amount)}
                  </p>
                  {canEdit && (
                    <details>
                      <summary className="min-h-11 cursor-pointer py-3 text-sm underline">
                        Edit adjustment
                      </summary>
                      <CitAdjustmentForm slug={orgSlug} year={String(year)} row={row} />
                    </details>
                  )}
                </li>
              ))}
            </ul>
            {canEdit && (
              <details>
                <summary className="min-h-11 cursor-pointer py-3 font-medium">
                  Add a tax adjustment
                </summary>
                <CitAdjustmentForm slug={orgSlug} year={String(year)} />
              </details>
            )}
          </section>
          <section className="panel space-y-3 p-5">
            <h3 className="text-xl font-medium">Estimated tax and credits</h3>
            <dl className="divide-y divide-border">
              {[
                ...(computation
                  ? [
                      ["Accounting profit", money(computation.accountingProfit)],
                      ["Add-backs", money(computation.addBacks)],
                      ["Deductions", money(computation.deductions)],
                      ["Exempt income", money(computation.exemptIncome)],
                      ["Taxable income", money(computation.taxableIncome)],
                      ["Loss carried forward", money(computation.lossCarriedForward)],
                      ["Sector rate", formatRate(computation.rate)],
                      ["Tax before credits", money(computation.grossTax)],
                    ]
                  : []),
                ["Withholding certificates received", money(view.withholding.credit)],
                ["CIT instalments paid", money(view.instalments)],
                ...(amountDue
                  ? [
                      [
                        amountDue.lt(0) ? "Estimated excess credit" : "Estimated balance payable",
                        money(amountDue.abs()),
                      ],
                    ]
                  : []),
              ].map(([label, value]) => (
                <div key={label} className="flex flex-wrap justify-between gap-2 py-2">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="font-medium tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="panel space-y-3 p-5">
            <h3 className="text-xl font-medium">Instalment dates and payments</h3>
            {dueDates ? (
              <ol className="grid gap-2 sm:grid-cols-2">
                {dueDates.map((date, index) => (
                  <li key={date} className="rounded-md border p-3">
                    Instalment {index + 1} · {vatDate(date)}
                  </li>
                ))}
              </ol>
            ) : (
              <p role="status">Instalment dates need verification for this year.</p>
            )}
            <p role="status">
              Instalment amounts need verification. Use the amount confirmed for your business when
              recording a payment.
            </p>
            {view.penaltyRule && (
              <p className="text-sm text-muted-foreground">
                Late instalments may attract a penalty. The source below explains when it applies.
              </p>
            )}
            {payments.length > 0 && (
              <ul className="divide-y divide-border">
                {payments.map((payment) => (
                  <li key={payment.id} className="flex flex-wrap justify-between gap-2 py-2">
                    <span className="wrap-anywhere">
                      {payment.note} · Paid {vatDate(whtIso(payment.paidOn))} · {payment.reference}
                    </span>
                    <strong>{money(payment.amount.toFixed(2))}</strong>
                  </li>
                ))}
              </ul>
            )}
            {canEdit && dueDates && (
              <details>
                <summary className="min-h-11 cursor-pointer py-3 font-medium">
                  Record a payment to IRD
                </summary>
                <InstalmentForm
                  slug={orgSlug}
                  year={String(year)}
                  today={view.today}
                  dates={dueDates}
                />
              </details>
            )}
          </section>
        </>
      )}
      {!frozen && rules.some(({ rule }) => rule) && (
        <section className="panel space-y-2 p-5 text-sm">
          <h3 className="text-lg font-medium">Rules and sources</h3>
          {rules.map(
            ({ label, rule }) =>
              rule && (
                <p key={label} className="text-muted-foreground">
                  {label} · v{rule.version} · {rule.sourceNote}{" "}
                  {rule.sourceUrl.startsWith("https://") && (
                    <a className="underline" href={rule.sourceUrl} target="_blank" rel="noreferrer">
                      Source
                    </a>
                  )}
                </p>
              ),
          )}
        </section>
      )}
    </div>
  );
}
