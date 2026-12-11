import type { Metadata } from "next";
import Link from "next/link";
import { HandCoins } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HawlSync, ZakatHistory, ZakatPreferences } from "@/components/zakat/zakat-controls";
import { HAWL_DAYS, NISAB_GRAMS, ZAKAT_RATE } from "@/lib/engines/zakat";
import { dateAtUtcMidnight } from "@/lib/entries";
import { Decimal, d, formatMoney, formatRate, sum, type MoneyInput } from "@/lib/money";
import { hawlsOverlap } from "@/lib/zakat-page";
import { getCurrentUser } from "@/server/user";
import { getAnnualZakat, getOnReceiptZakat, getZakatHistory } from "@/server/zakat-queries";

export const metadata: Metadata = { title: "Zakat" };

export default async function ZakatPage() {
  const user = await getCurrentUser();
  const annual = user.zakatEnabled && user.zakatMethod === "ANNUAL_WEALTH";
  const onReceipt = user.zakatEnabled && user.zakatMethod === "ON_RECEIPT";
  const [evaluation, receipts, records] = await Promise.all([
    annual ? getAnnualZakat() : null,
    onReceipt ? getOnReceiptZakat() : null,
    getZakatHistory(),
  ]);
  const result = evaluation?.result;
  const today = new Date().toISOString().slice(0, 10);
  const money = (amount: MoneyInput) => formatMoney(amount, user.currency, user.locale);
  const dates = new Intl.DateTimeFormat(user.locale, { dateStyle: "medium", timeZone: "UTC" });
  const date = (value: string) => dates.format(dateAtUtcMidnight(value));
  const outstanding = sum(
    records.map((record) => Decimal.max(d(record.amountDue).minus(record.amountPaid), 0)),
  );
  const activeStart = user.hawlStartDate?.toISOString().slice(0, 10);
  const totalDue =
    result?.hawl.status === "DUE" &&
    activeStart &&
    !records.some((record) => hawlsOverlap(record, { hawlStart: activeStart, hawlEnd: today }))
      ? outstanding.plus(result.hawl.zakatDue)
      : outstanding;
  const changing = result && result.hawl.hawlStartDate?.getTime() !== user.hawlStartDate?.getTime();
  const percent = result ? result.amounts.total.div(result.nisab) : d(0);
  const gauge = Decimal.min(percent, 1).times(100).toNumber();
  const elapsed = result?.hawl.daysElapsed;
  const status = result?.hawl.status;
  const statusLabel =
    status === "DUE"
      ? "Hawl complete"
      : status === "RESET"
        ? "Hawl reset"
        : status === "BELOW_NISAB"
          ? "Below nisab"
          : status === "STARTED"
            ? "Hawl started"
            : "Hawl in progress";

  return (
    <div className="space-y-3 pt-5 sm:px-1 lg:px-2">
      <header className="flex flex-wrap items-end justify-between gap-3 pb-2">
        <div>
          <p className="text-xs text-muted-foreground">{user.currency}</p>
          <h1 className="mt-1 text-4xl leading-tight font-medium tracking-tight">Zakat</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Estimate zakat and keep a record of payments.
          </p>
        </div>
        <Button asChild variant="outline" className="rounded-full">
          <Link href="/wealth">
            <HandCoins /> Open Wealth
          </Link>
        </Button>
      </header>
      {changing && (
        <HawlSync
          transition={`${user.hawlStartDate?.toISOString() ?? "none"}:${result.hawl.hawlStartDate?.toISOString() ?? "none"}:${today}`}
        />
      )}
      {!user.zakatEnabled && (
        <p className="panel p-5 text-sm text-muted-foreground">
          Zakat tracking is paused for your account.
        </p>
      )}
      {annual && !result && (
        <section className="panel p-5">
          <h2 className="text-lg font-medium">
            {evaluation && "incomplete" in evaluation
              ? "Complete your asset details"
              : "Add a metal price to calculate zakat"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {evaluation && "incomplete" in evaluation
              ? `Update the amount or weight for ${evaluation.incomplete?.join(", ")}.`
              : `Save a pure-metal price per gram in Wealth for ${evaluation?.missing.map((metal) => metal.toLowerCase()).join(" and ")}.`}
          </p>
          <Button asChild className="mt-4">
            <Link href="/wealth">Go to Wealth</Link>
          </Button>
        </section>
      )}

      {result && (
        <>
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.6fr)]">
            <section className="panel min-w-0 p-4 sm:p-5" aria-labelledby="hawl-title">
              <header className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="hawl-title" className="text-lg font-medium">
                  Hawl progress
                </h2>
                <span className="rounded-full border bg-panel-raised px-3 py-1 text-xs">
                  {statusLabel}
                </span>
              </header>
              <p className="mt-3 text-3xl font-semibold tracking-tight">
                {elapsed == null
                  ? "No active hawl"
                  : `Day ${Math.min(elapsed, HAWL_DAYS)} of ${HAWL_DAYS}`}
              </p>
              <progress
                className="mt-3 h-2 w-full overflow-hidden rounded-full [&::-moz-progress-bar]:bg-gold [&::-webkit-progress-bar]:bg-panel-raised [&::-webkit-progress-value]:bg-gold"
                aria-label="Hawl days elapsed"
                max={HAWL_DAYS}
                value={Math.max(0, elapsed ?? 0)}
              />
              <dl className="mt-4 grid grid-cols-2 gap-3 border-t pt-4 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">Start date</dt>
                  <dd>{user.hawlStartDate ? dates.format(user.hawlStartDate) : "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Remaining</dt>
                  <dd>
                    {result.hawl.daysRemaining === null ? "—" : `${result.hawl.daysRemaining} days`}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Outstanding zakat estimate</dt>
                  <dd className="font-semibold">{money(totalDue)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Wealth rate</dt>
                  <dd>{formatRate(ZAKAT_RATE)}</dd>
                </div>
              </dl>
            </section>
            <section className="panel min-w-0 p-4 sm:p-5" aria-labelledby="nisab-title">
              <h2 id="nisab-title" className="text-lg font-medium">
                Wealth vs nisab
              </h2>
              <div className="mx-auto mt-3 w-full max-w-48 text-center">
                <svg aria-hidden="true" viewBox="0 0 200 105" className="w-full overflow-visible">
                  <path
                    d="M 12 98 A 88 88 0 0 1 188 98"
                    fill="none"
                    className="stroke-muted"
                    strokeWidth="14"
                    strokeLinecap="round"
                  />
                  {gauge > 0 && (
                    <path
                      d="M 12 98 A 88 88 0 0 1 188 98"
                      fill="none"
                      className="stroke-gold"
                      strokeWidth="14"
                      strokeLinecap="round"
                      pathLength="100"
                      strokeDasharray={`${gauge} 100`}
                    />
                  )}
                  <g transform={`rotate(${gauge * 1.8} 100 98)`}>
                    <path
                      d="M 100 98 L 43 98"
                      className="stroke-foreground"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <circle cx="100" cy="98" r="5" className="fill-foreground" />
                  </g>
                </svg>
                <p className="mt-1 text-3xl font-semibold tracking-tight">{formatRate(percent)}</p>
                <p className="text-xs text-muted-foreground">
                  of {user.nisabStandard.toLowerCase()} nisab
                </p>
              </div>
              <p className="mt-3 border-t pt-3 text-sm">{money(result.nisab)} threshold</p>
              <p className="text-xs text-muted-foreground">
                {NISAB_GRAMS[user.nisabStandard].toString()} g of pure{" "}
                {user.nisabStandard.toLowerCase()} · quote from {date(result.thresholdPrice.date)}
              </p>
            </section>
          </div>

          <section className="panel p-4 sm:p-5" aria-labelledby="zakatable-title">
            <h2 id="zakatable-title" className="text-lg font-medium">
              Zakatable wealth
            </h2>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3 xl:grid-cols-5">
              {[
                ["Money assets", money(result.amounts.money)],
                ["Gold", money(result.amounts.gold)],
                ["Silver", money(result.amounts.silver)],
                ["Eligible debts", money(result.amounts.deductions)],
                ["Net zakatable wealth", money(result.amounts.total)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="font-medium wrap-anywhere">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-muted-foreground">
              {result.prices
                .map(
                  (price) =>
                    `${price.metal === "GOLD" ? "Gold" : "Silver"} ${money(price.pricePerGram)}/g on ${date(price.date)}`,
                )
                .join(" · ")}
            </p>
          </section>
        </>
      )}

      {receipts && (
        <section className="panel min-w-0 overflow-hidden" aria-labelledby="receipt-title">
          <header className="flex flex-wrap justify-between gap-3 p-4 sm:p-5">
            <div>
              <h2 id="receipt-title" className="text-lg font-medium">
                Zakat on receipt
              </h2>
              <p className="text-sm text-muted-foreground">
                {formatRate(ZAKAT_RATE)} of each recorded income entry, shown separately from annual
                wealth.
              </p>
            </div>
            <p className="font-semibold">
              {money(receipts.total)}{" "}
              <span className="text-xs font-normal text-muted-foreground">total estimate</span>
            </p>
          </header>
          {receipts.rows.length ? (
            <ul className="divide-y border-t">
              {receipts.rows.map((row) => (
                <li
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm sm:px-5"
                >
                  <div>
                    <p>{row.category}</p>
                    <p className="text-xs text-muted-foreground">
                      {date(row.date)} · {money(row.amount)} income
                    </p>
                  </div>
                  <p className="font-medium">{money(row.zakat)} estimated zakat</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="border-t p-4 text-sm text-muted-foreground">
              No income entries recorded yet.
            </p>
          )}
        </section>
      )}

      <ZakatPreferences
        key={user.hawlStartDate?.toISOString() ?? "none"}
        today={today}
        settings={{
          hawlStartDate: user.hawlStartDate?.toISOString().slice(0, 10) ?? null,
          hawlRule: user.hawlRule,
          zakatMethod: user.zakatMethod,
          nisabStandard: user.nisabStandard,
        }}
      />
      <ZakatHistory records={records} currency={user.currency} locale={user.locale} />
      <p className="panel p-4 text-sm text-muted-foreground">
        Confirm your calculation with a qualified scholar.
      </p>
    </div>
  );
}
